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
  const target = source.startsWith("@/")
    ? posix.normalize(source.slice(2))
    : source.startsWith(".")
      ? posix.join(posix.dirname(localFile), source)
      : "";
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

function importedBinding(context, identifier) {
  let scope = context.sourceCode.getScope(identifier);
  while (scope) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      return variable.defs.find(
        (definition) => definition.type === "ImportBinding",
      );
    }
    scope = scope.upper;
  }
  return undefined;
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
  },
};
