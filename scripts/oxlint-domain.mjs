/**
 * Greendex domain-structure rules.
 *
 * Encodes the single-source-of-truth standard from
 * `docs/agents/instructions/code-standards.md`: validation schemas live in the
 * owning feature's `validation-schemas.ts`, derived from the database tables,
 * and are imported everywhere else.
 */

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

/** Modules allowed to export types: a feature's `types.ts`, its
 * `validation-schemas.ts`, and ambient declaration files. */
const typeModulePattern =
  /(^|\/)(types|validation-schemas)\.ts$|(^|\/)[^/]+\.d\.ts$/;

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
    "validation-schema-location": {
      meta: {
        type: "suggestion",
        messages: {
          local:
            "Declare this schema in the feature's validation-schemas module and import it here; use a create…Schema(t) factory when messages are translated.",
        },
      },
      create(context) {
        return {
          CallExpression(node) {
            if (!isSchemaBuilderCall(context, node)) return;
            const top = expressionTop(node);
            // One report per schema expression: nested builders such as
            // `z.object({ email: z.email() })` belong to their parent schema.
            for (
              let ancestor = top.parent;
              ancestor;
              ancestor = ancestor.parent
            ) {
              if (isSchemaBuilderCall(context, ancestor)) return;
            }
            context.report({ node: top, messageId: "local" });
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
    "no-handcrafted-component-type": {
      meta: {
        type: "problem",
        messages: {
          local:
            "Import this entity type from the feature's validation-schemas module (z.infer<typeof ...Schema>) instead of hand-writing it in a component.",
        },
      },
      create(context) {
        return {
          // Types only — never interfaces. Every hand-written object
          // type in a component must come from validation schemas.
          TSTypeAliasDeclaration(node) {
            if (node.typeAnnotation?.type !== "TSTypeLiteral") return;
            context.report({ node, messageId: "local" });
          },
        };
      },
    },
    "procedure-input-schema": {
      meta: {
        type: "suggestion",
        messages: {
          inline:
            "Declare this input schema in the feature's validation-schemas module and pass it to .input().",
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
            if (!argument || argument.type === "SpreadElement") return;
            if (!builderInChain(context, argument)) return;
            context.report({ node: argument, messageId: "inline" });
          },
        };
      },
    },
    /**
     * Types have exactly one home per feature: `types.ts` (or the schema
     * module). Anywhere else an exported type alias or interface is a second
     * source of truth for the same shape, which is what this rule forbids.
     */
    "exported-type-location": {
      meta: {
        type: "problem",
        messages: {
          local:
            "Export this type from the feature's types module (`types.ts`) or its `validation-schemas.ts` and import it here; implementation modules must not export their own types.",
        },
      },
      create(context) {
        const filename = context.filename ?? context.getFilename?.() ?? "";
        if (typeModulePattern.test(filename)) return {};
        return {
          ExportNamedDeclaration(node) {
            const declaration = node.declaration;
            if (!declaration) return;
            if (
              declaration.type !== "TSTypeAliasDeclaration" &&
              declaration.type !== "TSInterfaceDeclaration"
            ) {
              return;
            }
            context.report({ node: declaration, messageId: "local" });
          },
        };
      },
    },
  },
};
