import { posix } from "node:path";

/** Zod v4 schema builders. `z.infer` and friends are types, not calls. */
const schemaBuilders = new Set([
  "any",
  "array",
  "bigint",
  "boolean",
  "codec",
  "coerce",
  "custom",
  "date",
  "datetime",
  "discriminatedUnion",
  "duration",
  "email",
  "enum",
  "function",
  "instanceof",
  "intersection",
  "lazy",
  "literal",
  "looseObject",
  "map",
  "nan",
  "nativeEnum",
  "never",
  "null",
  "nullish",
  "number",
  "object",
  "optional",
  "pipe",
  "preprocess",
  "promise",
  "record",
  "set",
  "strictObject",
  "string",
  "symbol",
  "templateLiteral",
  "time",
  "tuple",
  "undefined",
  "union",
  "unknown",
  "url",
  "uuid",
  "void",
]);

const zodModules = new Set(["zod", "zod/mini", "zod/v4"]);

function featureModule(context, source) {
  if (typeof source !== "string") return undefined;
  const filename = context.filename.replaceAll("\\", "/");
  const localFile = filename.match(
    /(?:^|\/)apps\/cost-tracker\/src\/(.+)$/u,
  )?.[1];
  if (!localFile) return undefined;
  const appAlias = source.match(/^(?:@|@greendex\/cost-tracker)\/(.+)$/u);
  const target = appAlias
    ? posix.normalize(appAlias[1])
    : source.startsWith("#repo/")
      ? posix
          .normalize(source.slice("#repo/".length))
          .match(/^apps\/cost-tracker\/src\/(.+)$/u)?.[1]
      : source.startsWith(".")
        ? posix.join(posix.dirname(localFile), source)
        : undefined;
  if (!target) return undefined;
  const match = target.match(/^features\/([^/]+)\/(.+)$/u);
  if (!match) return undefined;
  return { owner: match[1], module: match[2].replace(/\.[cm]?tsx?$/u, "") };
}

/** `id`, `projectId`, `completedByUserId` — but not `valid` or `grid`. */
const identifierKey = /^(?:id|[a-z][A-Za-z0-9]*Id)$/u;

/** `ProjectIdSchema`, `CoordinationIdSchema` — identifier schemas themselves. */
const identifierSchemaName = /^[A-Z][A-Za-z0-9]*IdSchema$/u;

/** Composite builders describe a shape, not one identifier. */
const compositeBuilders = new Set([
  "array",
  "discriminatedUnion",
  "intersection",
  "looseObject",
  "map",
  "object",
  "record",
  "set",
  "strictObject",
  "tuple",
  "union",
]);

function bindingFor(context, identifier) {
  let scope = context.sourceCode.getScope(identifier);
  while (scope) {
    const variable = scope.set.get(identifier.name);
    if (variable) return variable;
    scope = scope.upper;
  }
  return undefined;
}

function importedBinding(context, identifier) {
  return bindingFor(context, identifier)?.defs.find(
    (definition) => definition.type === "ImportBinding",
  );
}

/** Imported name of a binding: `import { object as shape }` -> `object`. */
function importedName(definition) {
  const specifier = definition.node;
  if (specifier?.type === "ImportDefaultSpecifier") return "default";
  if (specifier?.type !== "ImportSpecifier") return undefined;
  return specifier.imported?.type === "Identifier"
    ? specifier.imported.name
    : undefined;
}

function isZodNamespace(context, identifier) {
  const imported = importedBinding(context, identifier);
  if (!imported) return false;
  return zodModules.has(imported.parent?.source?.value);
}

/** Left-most identifier of a member chain, skipping call continuations. */
function chainRoot(node) {
  let current = node;
  while (current.type === "MemberExpression") current = current.object;
  return current.type === "Identifier" ? current : undefined;
}

/** First schema builder in a value expression: `z.string().min(1)` -> `z.string()`. */
function builderInChain(context, node) {
  let current = node;
  for (;;) {
    if (current.type === "CallExpression") {
      if (isSchemaBuilderCall(context, current)) return current;
      current = current.callee;
      continue;
    }
    if (current.type === "MemberExpression") {
      current = current.object;
      continue;
    }
    if (
      current.type === "TSAsExpression" ||
      current.type === "TSNonNullExpression" ||
      current.type === "ParenthesizedExpression"
    ) {
      current = current.expression;
      continue;
    }
    return undefined;
  }
}

function propertyKey(node) {
  if (!("key" in node) || node.computed) return undefined;
  const { key } = node;
  if (key.type === "Identifier") return key.name;
  if (key.type === "Literal" && typeof key.value === "string") return key.value;
  return undefined;
}

function usesImport(context, node, name, source) {
  if (node?.type !== "Identifier" && node?.type !== "JSXIdentifier") return false;
  const binding = importedBinding(context, node);
  if (!binding || importedName(binding) !== name) return false;
  const actual = binding.parent?.source?.value;
  if (!source.startsWith("@/features/")) return actual === source;
  const target = featureModule(context, actual);
  return !!target && source === `@/features/${target.owner}/${target.module}`;
}

function exportedDeclaration(program, name) {
  for (const statement of program.body) {
    if (statement.type !== "ExportNamedDeclaration") continue;
    const declaration = statement.declaration;
    if (declaration?.id?.name === name) return declaration;
    if (
      declaration?.type !== "VariableDeclaration" ||
      declaration.kind !== "const"
    )
      continue;
    const constant = declaration.declarations.find(
      (node) => node.id.name === name,
    );
    if (constant) return constant;
  }
}

function methodCall(node, name) {
  if (
    node?.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.property.name === name &&
    node.arguments.length === 1
  )
    return node;
}

function objectFields(node, ...keys) {
  if (node?.type !== "ObjectExpression" || node.properties.length !== keys.length)
    return undefined;
  const fields = keys.map(
    (key) =>
      node.properties.find(
        (property) =>
          property.type === "Property" &&
          property.kind === "init" &&
          !property.method &&
          propertyKey(property) === key,
      )?.value,
  );
  return fields.every(Boolean) ? fields : undefined;
}

function refinesInput(callback) {
  if (
    (callback?.type !== "ArrowFunctionExpression" &&
      callback?.type !== "FunctionExpression") ||
    callback.params[0]?.type !== "Identifier"
  )
    return false;
  let result = callback.body;
  if (
    result.type === "BlockStatement" &&
    result.body.length === 1 &&
    result.body[0].type === "ReturnStatement"
  ) {
    result = result.body[0].argument;
  }
  while (
    result?.type === "CallExpression" &&
    result.callee.type === "MemberExpression" &&
    !result.callee.computed
  ) {
    result = result.callee.object;
  }
  return result?.type === "Identifier" && result.name === callback.params[0].name;
}

const organizationWriteFields = "OrganizationWriteFieldsSchema";
const organizationSchemas = "@/features/organizations/validation-schemas";

/** Follow a local `const` binding so a hoisted insert schema keeps its source. */
function canonicalInsertSchema(context, node, seen = new Set()) {
  if (node?.type === "CallExpression") return node;
  if (node?.type !== "Identifier" || seen.has(node)) return undefined;
  seen.add(node);
  const binding = bindingFor(context, node);
  const definition = binding?.defs.length === 1 ? binding.defs[0] : undefined;
  const declarator =
    definition?.type === "Variable" ? definition.node : undefined;
  if (
    declarator?.type !== "VariableDeclarator" ||
    declarator.id.type !== "Identifier" ||
    declarator.parent?.type !== "VariableDeclaration" ||
    declarator.parent.kind !== "const"
  )
    return undefined;
  return canonicalInsertSchema(context, declarator.init, seen);
}

function derivesOrganizationWriteFields(context, initializer) {
  const pick = methodCall(initializer, "pick");
  if (
    !objectFields(pick?.arguments[0], "name", "country")?.every(
      (field) => field.type === "Literal" && field.value === true,
    )
  )
    return false;
  const insert = canonicalInsertSchema(context, pick.callee.object);
  return (
    insert?.type === "CallExpression" &&
    insert.arguments.length === 2 &&
    usesImport(context, insert.callee, "createInsertSchema", "drizzle-zod") &&
    usesImport(
      context,
      insert.arguments[0],
      "organization",
      "@greendex/database/schema",
    ) &&
    refinesInput(objectFields(insert.arguments[1], "name")?.[0])
  );
}

const participationTypes = "@/features/participations/types";
const participantsLink = "@/features/participations/components/participants-link";

function* typeParts(context, node, followUnions = false, seen = new Set()) {
  if (!node || seen.has(node)) return;
  seen.add(node);
  if (
    node.type === "TSIntersectionType" ||
    (followUnions && node.type === "TSUnionType")
  ) {
    for (const part of node.types)
      yield* typeParts(context, part, followUnions, seen);
  } else if (node.type === "TSTypeAliasDeclaration") {
    if (!node.typeParameters)
      yield* typeParts(context, node.typeAnnotation, followUnions, seen);
  } else if (node.type === "TSInterfaceDeclaration") {
    yield* node.body.body;
    for (const base of node.extends)
      yield* typeParts(context, base, followUnions, seen);
  } else if (node.type === "TSTypeLiteral") {
    yield* node.members;
  } else if (node.type === "TSNeverKeyword") {
    yield node;
  } else if (!node.typeArguments) {
    const name =
      node.type === "TSTypeReference"
        ? node.typeName
        : node.type === "TSInterfaceHeritage"
          ? node.expression
          : undefined;
    if (name?.type !== "Identifier") return;
    yield name;
    for (const { type, node: declaration } of bindingFor(context, name)?.defs ??
      []) {
      if (type === "Type")
        yield* typeParts(context, declaration, followUnions, seen);
    }
  }
}

function usesParticipantTarget(context, annotation) {
  const parts = [...typeParts(context, annotation)];
  return parts.some((part) =>
    usesImport(context, part, "ParticipantTarget", participationTypes),
  );
}

const participantTargetSources = {
  projectId: ["ProjectId", "@/features/projects/types"],
  partnershipId: ["ProjectPartnershipId", "@/features/partnerships/types"],
};

function derivesParticipantTarget(context, declaration) {
  const parts = [...typeParts(context, declaration, true)];
  return Object.entries(participantTargetSources).every(([key, source]) => {
    const fields = parts.filter(
      (part) => part.type === "TSPropertySignature" && propertyKey(part) === key,
    );
    const sources = fields.map((field) => [
      ...typeParts(context, field.typeAnnotation?.typeAnnotation),
    ]);
    const fromOwner = (part) => usesImport(context, part, ...source);
    return (
      sources.some((parts) => parts.some(fromOwner)) &&
      sources.every((parts) =>
        parts.some((part) => part.type === "TSNeverKeyword" || fromOwner(part)),
      )
    );
  });
}

function constBinding(context, reference) {
  if (reference?.type !== "Identifier" && reference?.type !== "JSXIdentifier")
    return undefined;
  const definition = bindingFor(context, reference)?.defs[0];
  if (
    definition?.type === "Variable" &&
    definition.parent?.kind === "const" &&
    definition.node.id.type === "Identifier"
  )
    return definition.node;
}

function* valueAliases(context, expression) {
  const seen = new Set();
  while (expression && !seen.has(expression)) {
    seen.add(expression);
    yield expression;
    if (expression.type === "TSSatisfiesExpression") {
      expression = expression.expression;
    } else {
      expression = constBinding(context, expression)?.init;
    }
  }
}

function isParticipantTargetValue(context, expression) {
  return [...valueAliases(context, expression)].some((value) =>
    usesParticipantTarget(
      context,
      value.type === "TSSatisfiesExpression"
        ? value.typeAnnotation
        : constBinding(context, value)?.id.typeAnnotation?.typeAnnotation,
    ),
  );
}

function isDisplaySpread(context, expression) {
  const value = [...valueAliases(context, expression)].at(-1);
  const object =
    value?.type === "TSAsExpression" &&
    value.typeAnnotation.typeName?.name === "const"
      ? value.expression
      : value;
  return (
    object?.type === "ObjectExpression" &&
    object.properties.every((property) => {
      const key = propertyKey(property);
      return key !== undefined && !Object.hasOwn(participantTargetSources, key);
    })
  );
}

function spreadsParticipantTarget(context, opening) {
  let targets = 0;
  for (const attribute of opening.attributes) {
    if (attribute.type === "JSXAttribute") {
      if (Object.hasOwn(participantTargetSources, attribute.name.name))
        return false;
    } else if (isParticipantTargetValue(context, attribute.argument)) {
      targets++;
    } else if (!isDisplaySpread(context, attribute.argument)) {
      return false;
    }
  }
  return targets === 1;
}

function exportedComponent(context, program, name) {
  let declaration = exportedDeclaration(program, name);
  if (!declaration) {
    const alias = program.body
      .filter((node) => node.type === "ExportNamedDeclaration" && !node.source)
      .flatMap((node) => node.specifiers)
      .find((specifier) => specifier.exported.name === name);
    declaration = alias && bindingFor(context, alias.local)?.defs[0]?.node;
  }
  return declaration?.type === "VariableDeclarator"
    ? declaration.init
    : declaration;
}

function* componentLinks(context, component) {
  const seen = new Set();
  function* walk(node, rendered) {
    if (!node) return;
    if (rendered) {
      if (seen.has(node)) return;
      seen.add(node);
    }
    if (
      node.type === "FunctionDeclaration" ||
      node.type === "ArrowFunctionExpression" ||
      node.type === "FunctionExpression"
    )
      return;
    if (node.type === "ReturnStatement") {
      yield* walk(node.argument, true);
    } else if (rendered && node.type === "Identifier") {
      yield* walk(constBinding(context, node)?.init, true);
    } else if (rendered && node.type === "JSXOpeningElement") {
      if (
        [...valueAliases(context, node.name)].some((name) =>
          usesImport(context, name, "ParticipantsLink", participantsLink),
        )
      )
        yield node;
    } else {
      for (const key of context.sourceCode.visitorKeys[node.type] ?? []) {
        const children = node[key];
        if (Array.isArray(children)) {
          for (const child of children) yield* walk(child, rendered);
        } else {
          yield* walk(children, rendered);
        }
      }
    }
  }
  yield* walk(component?.body, component?.body?.type !== "BlockStatement");
}

function isSchemaBuilderCall(context, node) {
  if (node.type !== "CallExpression") return false;
  const { callee } = node;
  if (callee.type === "Identifier") {
    const imported = importedBinding(context, callee);
    if (!imported) return false;
    if (!zodModules.has(imported.parent?.source?.value)) return false;
    return schemaBuilders.has(importedName(imported));
  }
  if (callee.type !== "MemberExpression" || callee.computed) return false;
  const { property } = callee;
  if (property.type !== "Identifier") return false;
  if (!schemaBuilders.has(property.name)) return false;
  const root = chainRoot(callee);
  return Boolean(root && isZodNamespace(context, root));
}

/** Outermost node of one schema expression: `z.string().min(1)` -> `min(1)`. */
function expressionTop(node) {
  let current = node;
  for (;;) {
    const parent = current.parent;
    if (!parent) return current;
    const continuesChain =
      (parent.type === "MemberExpression" && parent.object === current) ||
      (parent.type === "CallExpression" && parent.callee === current) ||
      parent.type === "TSAsExpression" ||
      parent.type === "TSNonNullExpression" ||
      parent.type === "ParenthesizedExpression";
    if (!continuesChain) return current;
    current = parent;
  }
}

/** A final `.pipe(...)` delegates validation to the derived schema. */
function endsInPipe(node) {
  const top = expressionTop(node);
  return (
    top.type === "CallExpression" &&
    top.callee.type === "MemberExpression" &&
    top.callee.computed !== true &&
    top.callee.property.type === "Identifier" &&
    top.callee.property.name === "pipe"
  );
}

function isNativeJsx(name) {
  return name.type === "JSXIdentifier" && /^[a-z]/u.test(name.name);
}

function isPageEntry(filename) {
  const path = filename.replaceAll("\\", "/");
  // These feature pages own standalone public shells, not the protected frame.
  const standalone =
    /\/features\/(?:authentication|participant-onboarding)\/|\/setup-link-page\.tsx$/u;
  return /\/(?:page|[^/]+-page)\.tsx$/u.test(path) && !standalone.test(path);
}

export default {
  meta: { name: "greendex-domain" },
  rules: {
    "protected-page-composition": {
      meta: {
        type: "problem",
        messages: {
          owner:
            "Compose protected pages through ProtectedPageLayout, not the header or transition directly.",
          header: "Keep Suspense and header loaders out of the ready header.",
          action:
            "Pass deferred action content and its presentational fallback to ProtectedPageLayout without wrapping them in Suspense or using a header loader.",
          dom: "Place the protected page frame before native DOM ancestors.",
          outer:
            "Put loading boundaries inside the protected page body, not around the page frame.",
        },
      },
      create(context) {
        const matchesModule = (binding, suffix) => {
          const source = binding?.parent?.source?.value;
          return suffix === "react"
            ? source === suffix
            : source?.endsWith(suffix);
        };
        function imported(node, name, moduleSuffix) {
          if (node?.type === "JSXMemberExpression") {
            if (
              node.property.name !== name ||
              node.object.type !== "JSXIdentifier"
            )
              return false;
            const binding = importedBinding(context, node.object);
            return (
              (binding?.node?.type === "ImportNamespaceSpecifier" ||
                (moduleSuffix === "react" &&
                  binding?.node?.type === "ImportDefaultSpecifier")) &&
              matchesModule(binding, moduleSuffix)
            );
          }
          if (node?.type !== "JSXIdentifier") return false;
          const binding = importedBinding(context, node);
          return (
            importedName(binding ?? {}) === name &&
            matchesModule(binding, moduleSuffix)
          );
        }
        const isFrame = (name) =>
          imported(name, "ProtectedPageLayout", "/protected-page-layout") ||
          imported(name, "ProtectedPageFrame", "/protected-page-layout");
        const isSuspense = (name) => imported(name, "Suspense", "react");
        const filename = context.filename ?? context.getFilename?.() ?? "";
        const pageEntry = isPageEntry(filename);
        const loadingFile = /(?:loading|skeleton)[^/]*\.[cm]?[jt]sx?$/iu.test(
          filename,
        );

        function reportDirectPrimitives(node) {
          if (
            imported(
              node.name,
              "ProtectedRouteHeader",
              "/protected-route-header",
            ) ||
            imported(node.name, "RouteTransition", "/view-transition-boundaries")
          )
            context.report({ node, messageId: "owner" });
        }

        function reportOuterFrame(node) {
          const frame = isFrame(node.name);
          const delegate = pageEntry && !isNativeJsx(node.name);
          if (!frame && !delegate) return;

          let violation;
          for (let parent = node.parent?.parent; parent; parent = parent.parent) {
            if (/Function|ArrowFunction/u.test(parent.type)) break;
            if (parent.type !== "JSXElement") continue;
            const parentName = parent.openingElement.name;
            // Native layout is fine below the shared frame, not above it.
            if (!frame && isFrame(parentName)) return;
            if (isSuspense(parentName)) violation ??= "outer";
            if (
              isNativeJsx(parentName) &&
              !(
                loadingFile &&
                imported(
                  node.name,
                  "ProtectedPageFrame",
                  "/protected-page-layout",
                )
              )
            ) {
              violation ??= "dom";
            }
          }
          if (violation) context.report({ node, messageId: violation });
        }

        function reportUnreadyHeader(node) {
          if (
            !isSuspense(node.name) &&
            !imported(
              node.name,
              "ProtectedPageHeaderLoading",
              "/loading-skeletons",
            ) &&
            !imported(node.name, "Skeleton", "/ui/skeleton")
          )
            return;
          for (let parent = node.parent; parent; parent = parent.parent) {
            if (
              parent.type === "JSXAttribute" &&
              parent.name.name === "deferredAction" &&
              imported(
                parent.parent?.name,
                "ProtectedPageLayout",
                "/protected-page-layout",
              )
            ) {
              context.report({ node, messageId: "action" });
              break;
            }
            if (parent.type === "JSXAttribute" && parent.name.name === "header") {
              const frame = parent.parent;
              if (frame?.type !== "JSXOpeningElement" || !isFrame(frame.name))
                continue;
              if (
                !(
                  loadingFile &&
                  !isSuspense(node.name) &&
                  imported(
                    frame.name,
                    "ProtectedPageFrame",
                    "/protected-page-layout",
                  )
                )
              ) {
                context.report({ node, messageId: "header" });
              }
              break;
            }
            if (/Function|ArrowFunction/u.test(parent.type)) break;
          }
        }

        return {
          JSXOpeningElement(node) {
            reportDirectPrimitives(node);
            reportOuterFrame(node);
            reportUnreadyHeader(node);
          },
        };
      },
    },
    "schema-derived-identifier": {
      meta: {
        type: "suggestion",
        messages: {
          local:
            "Derive `{{key}}` from the table schema — reuse an <X>IdSchema or `createSelectSchema(table).shape.<column>` — instead of declaring a new Zod schema.",
          declaration:
            "Derive `{{key}}` from the table column (`createSelectSchema(table).shape.<column>`) instead of declaring a new Zod schema.",
        },
      },
      create(context) {
        return {
          VariableDeclarator(node) {
            if (node.id.type !== "Identifier") return;
            if (!identifierSchemaName.test(node.id.name)) return;
            if (!node.init) return;
            const builder = builderInChain(context, node.init);
            if (!builder || compositeBuilders.has(builder.callee.property.name)) {
              return;
            }
            if (endsInPipe(node.init)) return;
            context.report({
              node: node.init,
              messageId: "declaration",
              data: { key: node.id.name },
            });
          },
          Property(node) {
            const key = propertyKey(node);
            if (!key || !identifierKey.test(key)) return;
            if (!builderInChain(context, node.value)) return;
            if (endsInPipe(node.value)) return;
            context.report({
              node: node.value,
              messageId: "local",
              data: { key },
            });
          },
        };
      },
    },
    "feature-type-import": {
      meta: {
        type: "problem",
        messages: {
          owner: "Import this feature type from @/features/{{owner}}/types.",
        },
      },
      create(context) {
        const current = featureModule(
          context,
          "./" + posix.basename(context.filename.replaceAll("\\", "/")),
        );
        function check(node, source) {
          const target = featureModule(context, source?.value);
          if (!target || target.module === "types") return;
          if (current?.module === "types" && current.owner === target.owner)
            return;
          if (
            /^(?:components|hooks)\/|\.(?:test|spec|unit|integration)(?:\.|$)/u.test(
              target.module,
            )
          )
            return;
          context.report({
            node,
            messageId: "owner",
            data: { owner: target.owner },
          });
        }
        return {
          ImportDeclaration(node) {
            if (node.importKind === "type") check(node, node.source);
            else
              for (const specifier of node.specifiers) {
                if (specifier.importKind === "type")
                  check(specifier, node.source);
              }
          },
          ExportNamedDeclaration(node) {
            if (node.exportKind === "type") check(node, node.source);
            else
              for (const specifier of node.specifiers) {
                if (specifier.exportKind === "type")
                  check(specifier, node.source);
              }
          },
          ExportAllDeclaration(node) {
            if (node.exportKind === "type") check(node, node.source);
          },
          TSImportType(node) {
            if (node.parent?.type !== "TSTypeQuery" && !node.isTypeOf) {
              const source = node.source ?? node.argument;
              check(node, source?.literal ?? source);
            }
          },
        };
      },
    },
    "organization-write-source": {
      meta: {
        type: "problem",
        messages: {
          fields:
            "Derive OrganizationWriteFieldsSchema with createInsertSchema(organization, { name: refinement }).pick({ name: true, country: true }).",
          settings:
            "Export OrganizationSettingsInputSchema as an alias of OrganizationWriteFieldsSchema.",
          create:
            "Derive CreateOrganizationInputSchema from the Organization feature's OrganizationWriteFieldsSchema. Extend it with slug only.",
        },
      },
      create(context) {
        return {
          Program(node) {
            if (
              context.filename
                .replaceAll("\\", "/")
                .endsWith("/organizations/validation-schemas.ts")
            ) {
              const fields = exportedDeclaration(node, organizationWriteFields);
              if (!derivesOrganizationWriteFields(context, fields?.init))
                context.report({ node: fields ?? node, messageId: "fields" });
              const settings = exportedDeclaration(
                node,
                "OrganizationSettingsInputSchema",
              );
              const alias = settings?.init;
              if (
                alias?.type !== "Identifier" ||
                bindingFor(context, alias)?.defs[0]?.node !== fields
              )
                context.report({ node: settings ?? node, messageId: "settings" });
              return;
            }
            const create = exportedDeclaration(
              node,
              "CreateOrganizationInputSchema",
            );
            const extend = methodCall(create?.init, "extend");
            if (
              !extend ||
              !usesImport(
                context,
                extend.callee.object,
                organizationWriteFields,
                organizationSchemas,
              ) ||
              !objectFields(extend.arguments[0], "slug")
            )
              context.report({ node: create ?? node, messageId: "create" });
          },
        };
      },
    },
    "participant-target-source": {
      meta: {
        type: "problem",
        messages: {
          target:
            "Source ParticipantTarget IDs from ProjectId and ProjectPartnershipId in their public feature types.",
          link: "Include ParticipantTarget from the Participations feature in ParticipantsLink props.",
          register:
            "Supply the Participations feature's ParticipantTarget to its ParticipantsLink in ProjectRegisterParticipantsLink without overriding target fields.",
        },
      },
      create(context) {
        const file = posix.basename(context.filename.replaceAll("\\", "/"));
        return {
          Program(node) {
            if (file === "types.ts") {
              const target = exportedDeclaration(node, "ParticipantTarget");
              if (!derivesParticipantTarget(context, target))
                context.report({ node: target ?? node, messageId: "target" });
            } else if (file === "participants-link.tsx") {
              const link = exportedComponent(context, node, "ParticipantsLink");
              const props = link?.params?.[0]?.typeAnnotation?.typeAnnotation;
              if (!usesParticipantTarget(context, props))
                context.report({
                  node: props ?? link ?? node,
                  messageId: "link",
                });
            } else {
              const register = exportedComponent(
                context,
                node,
                "ProjectRegisterParticipantsLink",
              );
              const links = [...componentLinks(context, register)];
              if (
                !links.length ||
                !links.every((opening) =>
                  spreadsParticipantTarget(context, opening),
                )
              )
                context.report({ node: register ?? node, messageId: "register" });
            }
          },
        };
      },
    },
    "procedure-input-schema": {
      meta: {
        type: "suggestion",
        messages: {
          inline:
            "Pass a schema imported from its owning feature's validation-schemas.ts directly to .input().",
        },
      },
      create(context) {
        return {
          CallExpression(node) {
            const { callee } = node;
            if (callee.type !== "MemberExpression" || callee.computed) return;
            if (
              callee.property.type !== "Identifier" ||
              callee.property.name !== "input"
            ) {
              return;
            }
            const argument = node.arguments[0];
            const binding =
              argument?.type === "Identifier"
                ? importedBinding(context, argument)
                : undefined;
            if (
              binding?.node?.type === "ImportSpecifier" &&
              featureModule(context, binding.parent?.source?.value)?.module ===
                "validation-schemas"
            )
              return;
            context.report({ node: argument ?? node, messageId: "inline" });
          },
        };
      },
    },
    /**
     * The Cost Tracker glossary lists terms that must not become identifiers.
     * Keeping the banned vocabulary executable stops a synonym from quietly
     * becoming a second domain model in types, schemas, or helper modules.
     */
    "banned-domain-identifier": {
      meta: {
        type: "problem",
        messages: {
          banned:
            "`{{name}}` is an _Avoid_ term in apps/cost-tracker/GLOSSARY.md; use the canonical domain term for this concept.",
        },
      },
      create(context) {
        const banned = new Set([
          "Beneficiary",
          "ClaimParticipant",
          "Claimant",
          "CoordinationId",
          "CoordinationIdSchema",
          "CostSubmission",
          "HostOrganization",
          "OrganizationPartnership",
        ]);
        const report = (node, name) =>
          context.report({ node, messageId: "banned", data: { name } });
        const check = (node) => {
          if (node.type === "Identifier" && banned.has(node.name)) {
            report(node, node.name);
          }
        };
        return {
          Identifier: check,
          JSXIdentifier(node) {
            if (banned.has(node.name)) report(node, node.name);
          },
        };
      },
    },
    /**
     * The app validates its environment once. Route, feature, and component
     * modules read the validated object from `@/env`; only the schema module
     * and instrumentation may touch `process.env` directly.
     */
    "runtime-env-seam": {
      meta: {
        type: "problem",
        messages: {
          seam: "Read environment values through `@/env`; direct `process.env` access is limited to apps/cost-tracker/src/env.ts and instrumentation.ts.",
        },
      },
      create(context) {
        const filename = (
          context.filename ??
          context.getFilename?.() ??
          ""
        ).replaceAll("\\", "/");
        const marker = "apps/cost-tracker/src/";
        const relative = filename.includes(marker)
          ? filename.split(marker).at(-1)
          : undefined;
        const allowed =
          ["env.ts", "environment-schemas.ts", "instrumentation.ts"].includes(
            relative,
          ) ||
          /(?:^|\/)(?:__tests__|test)\//u.test(filename) ||
          /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(filename);
        if (allowed) return {};
        const isProcessEnv = (node) =>
          node?.type === "MemberExpression" &&
          node.object.type === "Identifier" &&
          node.object.name === "process" &&
          ((!node.computed &&
            node.property.type === "Identifier" &&
            node.property.name === "env") ||
            (node.property.type === "Literal" && node.property.value === "env"));
        return {
          MemberExpression(node) {
            if (isProcessEnv(node)) {
              context.report({ node, messageId: "seam" });
            }
          },
          VariableDeclarator(node) {
            if (node.id.type !== "ObjectPattern") return;
            const fromProcessEnv = isProcessEnv(node.init);
            const extractsEnv =
              node.init?.type === "Identifier" &&
              node.init.name === "process" &&
              node.id.properties.some(
                (property) =>
                  property.type === "Property" && propertyKey(property) === "env",
              );
            if (fromProcessEnv || extractsEnv) {
              context.report({ node, messageId: "seam" });
            }
          },
        };
      },
    },
  },
};
