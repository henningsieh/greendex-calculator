---
name: "UI Components"
description: "shadcn primitives, feature components, forms, and accessibility"
applyTo: "apps/calculator/src/components/**/*.ts,apps/calculator/src/components/**/*.tsx,apps/calculator/src/features/**/components/**/*.ts,apps/calculator/src/features/**/components/**/*.tsx,apps/cost-tracker/src/components/**/*.ts,apps/cost-tracker/src/components/**/*.tsx,apps/cost-tracker/src/features/**/components/**/*.ts,apps/cost-tracker/src/features/**/components/**/*.tsx"
---

# UI Components

## Official documentation and skill

Use existing local primitives before adding another abstraction. Inspect the owning app's `components.json`, start with the official [shadcn/ui `llms.txt` index](https://ui.shadcn.com/llms.txt), and fetch only the needed [component documentation](https://ui.shadcn.com/docs). Use the official `shadcn` skill as supplementary project-aware workflow guidance.

For the design-system lint that verifies these rules, use the official [`@shadcn/lint` README](https://github.com/shadcn-ui/lint) and fetch only the needed page ([adoption](https://github.com/shadcn-ui/lint/blob/main/docs/adoption.md), [rules](https://github.com/shadcn-ui/lint/blob/main/docs/rules.md)). The installed plugin version in the root manifest is authoritative over upstream examples.

## Locations

Within the owning app:

- Shared shadcn primitives: `src/components/ui/`
- Shared composed components: `src/components/`
- Feature-specific components: `src/features/<feature>/components/`
- Global styles: `src/app/globals.css`
- shadcn configuration: `components.json`

The current design and colors are from the [shadcn template generator preset](https://ui.shadcn.com/create?preset=b3adko9VFA).

Add a missing upstream component with:

```bash
pnpm --dir apps/<owning-app> dlx shadcn@latest add <component>
```

Review generated dependencies and code before retaining them.

## Design-system lint

`@shadcn/lint` runs as a root Oxlint JS plugin; `.oxlintrc.json` is authoritative. `pnpm run lint` includes it, `pnpm run lint:check` is check-only, and staged commits use the same config. Cost Tracker enforces `shadcn/no-restyle` as an error with layout classes allowed; `check-agent-instructions` guards the override shape and the plugin version. Use a variant or a documented contract instead of a caller override, and never edit component internals to silence a caller-side finding.

## Composition

- Import each primitive from its concrete module, such as `@/components/ui/button`.
- Prefer composition over adding domain-specific props to shared primitives.
- Keep feature behavior and translations outside low-level UI primitives.
- Use `cn`, existing variants, and Tailwind tokens before introducing custom styling APIs.
- Controls carry action copy only: a button or menu item is labelled with the verb it performs, never with interpolated domain data (Organization, Project, Participant, email, id). Navigation links name their destination instead, because they move rather than act. Interpolated values are unbounded, so they break narrow layouts and duplicate the context the surrounding screen or the confirmation dialog already shows. Put the object in that context or in the dialog body, where it can wrap.
- Preserve Server Components unless interaction or browser APIs require a Client Component.

## Forms

- Keep Zod schema, React Hook Form values, defaults, and optionality aligned.
- Use the local field/form primitives for labels, descriptions, controls, and errors.
- Disable or show pending state during mutations and surface success/failure accessibly.
- Optional fields must remain optional in both schema and UI.

## Accessibility

- Use native semantic controls whenever possible.
- Every interactive control needs an accessible name and keyboard behavior.
- Dialogs require a title; form controls require labels; icon-only buttons require accessible text.
- Preserve focus management supplied by Radix primitives.
- Verify loading, empty, error, disabled, and narrow-screen states.

## React Compiler lint rules

- `.oxlintrc.json` sets the `react/*` compiler-family rules (including `react/set-state-in-effect`) to `error` for app code.
- The only exception is the vendored `apps/calculator/src/hooks/use-mobile.ts` hook, which keeps `react/set-state-in-effect` at `off` because upstream has not merged a React 19 fix yet. The Cost Tracker hook of the same name was rewritten with `useSyncExternalStore` and needs no override.
- Before touching that calculator hook or its override, check [shadcn-ui/ui#11603](https://github.com/shadcn-ui/ui/pull/11603) (preferred `useSyncExternalStore` rewrite; fallback [#10433](https://github.com/shadcn-ui/ui/pull/10433)). If merged, sync the hook via the `shadcn` CLI diff workflow and drop the override.

Local component source and `components.json` override upstream examples. [Code standards](code-standards.md) remain applicable.
