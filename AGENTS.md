# Agent Instructions

**Greendex Calculator** — Next.js 16 monorepo (calculator + cost-tracker + documentation apps, shared packages) for carbon-footprint calculations. pnpm, Node.js 22+, ESM, Oxc, Vitest + Playwright.

## 🚨 Critical Rules

- Before writing or editing tests, read [Tests](docs/agents/instructions/code-standards.md#tests). Assert UI behavior without depending on display copy.
- Always start a dev server when needed (`pnpm run dev`, `npm run dev`, `yarn dev` — one often runs already on the respective app's port). Never run destructive git commands (`push --force`, `reset --hard`, …).
- Also allowed: `pnpm run build` / `start` / `lint` / `format` / `test…`, read-only git plus `add` / `commit` / `checkout -b`, file reads and searches. Builds and deploys are Coolify-managed — see the [Coolify runbook](docs/agents/instructions/coolify.md) and never hand-edit generated compose output. Never commit credentials.

- The project currently has no live system, users, or business data. Development data consists entirely of disposable canonical seeds and test fixtures. When schema or domain rules change, update seeds and fixtures to the target model. Agents may reset or reseed `greendex_development` at `188.245.144.137:5489` without further approval or warnings; coordinate with other writers and tests first. This authorization does not cover production, staging, or unknown targets. Do not build historical-data preservation, backfills, reconciliation, backward compatibility, or legacy-data test matrices unless the operator explicitly requests them. Applied migration history remains immutable.

## Contexts

Before changing app code, read the shared [glossary](GLOSSARY.md) and the owning app glossary. [GLOSSARY-MAP.md](GLOSSARY-MAP.md) identifies contexts, relationships, and behavior routes.

## Agent skills

### Issue tracker

Issues and specs live on GitHub. Follow [issue-tracker rules](docs/agents/issue-tracker.md), including keeping implementation tickets open until merged.

### Triage labels

Use the five default roles mapped in [triage labels](docs/agents/triage-labels.md).

### Domain docs

Multi-context: shared root glossary plus app glossaries, discovered through [GLOSSARY-MAP.md](GLOSSARY-MAP.md). Read [domain rules](docs/agents/domain.md) when changing language, relationships, business rules, or persistence.

### ui-sdk

Before using ui-sdk, follow the ui-sdk skill if it is installed, and read node_modules/@ui-sdk/react/docs/llms.txt. To build a new component, also search node_modules/@ui-sdk/react/docs/core.md by heading, and read rendering.md next to it.

## Where Does a Statement Belong?

Documentation has five kinds with different rules. Placing a statement in the wrong kind is the most common way this repo gets confusing, so pick deliberately before writing.

| Kind            | Rule                                                                                                | Lives in                                                                               | Answers                               |
| --------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------- |
| **Decision**    | Immutable. Reversal means a new ADR that supersedes the old one.                                    | [`docs/adr/`](docs/adr/README.md)                                                      | Why this shape, and what was rejected |
| **Instruction** | Mutable current rules. Rewrite when the practice changes.                                           | [`docs/agents/instructions/`](docs/agents/instructions/)                               | How to work here now                  |
| **Model**       | Mutable domain descriptions: glossaries define names; behavior docs describe rules and persistence. | [Glossaries](GLOSSARY-MAP.md), [shared Projects](docs/projects/README.md), app `docs/` | What the things are                   |
| **Open work**   | Mutable. Needs a decision or an implementation.                                                     | [GitHub issues](docs/agents/issue-tracker.md)                                          | What still needs doing                |
| **Archive**     | Frozen. Never follow as instructions.                                                               | app `docs/archive/`                                                                    | What was true at a past review        |

Rules that follow from this:

- An archived document states what was true at its review. It is not a decision record and never regains authority. When its content describes a codebase that no longer exists, move it to `archive/` and link the live replacement from the index.
- A "Q" numbered entry in an archived review is a closed decision unless the surrounding section says otherwise. Do not read a binding decision log as a work list.
- Deferred work belongs in an issue, never inside an archived file.
- Never link from a live document to a file that does not exist on the current branch. Check directory links too, not only file links.

## Read Conditionally (Default: Read Nothing Up Front)

Do not pre-read documentation. Open only what the task touches, when you need it:

- Code under `apps/<app>/` → read the shared `GLOSSARY.md` and that app's `GLOSSARY.md` first; use [the map](GLOSSARY-MAP.md) for behavior routes.
- Domain language, relationships, or persistence → [domain](docs/agents/domain.md).
- Files match a row of the scoped index below → read only that instruction file.
- Unfamiliar or cross-cutting work → [task routes](docs/agents/agent-workflows.md) or the [documentation index](docs/README.md).
- Vendor APIs → [integrations](docs/agents/integrations.md): confirm the installed version, then fetch only the smallest relevant official page.
- Next.js behavior → version-matched docs in the single catalog-resolved install at `node_modules/next/dist/docs/`, not model memory.
- Touching the SSR/oRPC seam → [oRPC](docs/agents/instructions/orpc.md): preserve both `@/lib/orpc/client.server` imports and their evaluation order.
- UI components → [UI components](docs/agents/instructions/shadcn.md) (`@shadcn/lint` rules in the root `.oxlintrc.json`).
- Issue-tracked work → [issue tracker](docs/agents/issue-tracker.md), [triage labels](docs/agents/triage-labels.md).
- Delegation or child recovery → [delegation policy](docs/agents/delegation.md).

## Verification

Follow the authoritative [two-loop testing policy](docs/agents/instructions/conventions.md#two-verification-loops). Use focused checks during implementation and centrally owned verification after writers finish. The four root commands are `test:unit`, `test:integration`, `test:e2e`, and `test:full`. Tests borrow existing environments; the operator owns production build/start.

## Delegation

Direct work and authorized delegation are both valid. Follow the [delegation guide](docs/agents/delegation.md) for repository constraints on assignments, handoffs, and acceptance. The main agent retains authority over scope, decisions, and final acceptance. Keep one writer per worktree, including formatting and lint fixes.

## Commit Conventions

Conventional Commits 1.0.0: `<type>[optional scope]: <description>`, imperative, no trailing period. One logical change per commit; breaking changes take `!` plus a `BREAKING CHANGE:` footer.

Before every commit, run `pnpm run format && pnpm run lint` from the repository root and ensure both pass. These commands can modify files; review their changes before committing.

Never bypass the pre-commit hook with `HUSKY=0` or `git commit --no-verify`. Always commit normally so the hook runs; if it fails, fix the reported issue and commit again. The manual `format`/`lint` run does not replace the hook — the hook additionally runs the drift guard, the copy-assertion scan, and re-stages formatted files.

## Scoped Instruction Index

The instruction files below live under [`docs/agents/instructions/`](docs/agents/instructions/).

<!-- AGENT-INSTRUCTION-INDEX-START -->

| Instruction            | Read before changing                                              | Scope summary                           |
| ---------------------- | ----------------------------------------------------------------- | --------------------------------------- |
| `architecture.md`      | Module placement, workspace boundaries, SSR/server-client flow    | App and package sources                 |
| `better-auth.md`       | Authentication, organizations, sessions, permissions, auth schema | Auth/organization code and auth schema  |
| `code-standards.md`    | TypeScript, React, persistence, errors, tests                     | App, package, and script sources        |
| `conventions.md`       | Manifests, configuration, environment, quality workflow           | Repo config and lint tooling            |
| `coolify.md`           | Deployment resources, environment values, managed databases       | Deployment config and ops docs          |
| `documentation-app.md` | Fumadocs application ownership and integration                    | Documentation app source                |
| `drizzle.md`           | Schemas, migrations, and Drizzle ORM/Kit usage                    | Database source and auth schema         |
| `email.md`             | Templates, localization, delivery, and SMTP injection             | Email package and calculator adapter    |
| `i18n.md`              | Messages, locale routing/navigation, country presentation         | i18n package and localized routes       |
| `nuqs.md`              | URL search-parameter state, parsers, Next.js adapter              | Provider, pages, and feature components |
| `orpc.md`              | Procedures, middleware, router, OpenAPI, SSR clients              | Procedures, routes, and SSR seam        |
| `shadcn.md`            | Shared/feature components, forms, accessibility                   | Components and design-system lint       |
| `tanstack-query.md`    | Query caching, options, mutations, prefetching, SSR, hydration    | Query integration surfaces              |
| `tanstack-table.md`    | Table v9 features, state, columns, and table tests                | Feature tables and table tests          |
| `workspace.md`         | Dependencies, catalog, workspace packages, Turbo tasks/env        | Manifests and Turbo config              |

<!-- AGENT-INSTRUCTION-INDEX-END -->

## Agent Checklist

Before final delivery (the main agent owns these gates after shared-worktree children finish; children run their assigned focused checks):

- [ ] No forbidden commands were executed
- [ ] Only the matching scoped instruction(s) were read — no speculative pre-reading
- [ ] Tests updated for changed functionality; focused selection, rationale, runtime target, evidence, and blockers reported
- [ ] Coordinator-owned final existing-environment suites and independent Standards/Spec review completed under the two-loop policy; planned tooling is not a passed gate
- [ ] `pnpm run format && pnpm run lint` executed and passing
- [ ] Pre-commit hook ran un-bypassed (no `HUSKY=0`, no `--no-verify`)
- [ ] `pnpm run check:agent-instructions` passes after instruction changes

**The developer is always in control. Agents are assistants, not controllers.**

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
