# Agent Instructions

**Greendex Calculator** — Next.js 16 monorepo (calculator + cost-tracker + documentation apps, shared packages) for carbon-footprint calculations. pnpm, Node.js 22+, ESM, Oxc, Vitest + Playwright. Manifests, `.node-version`, and `package.json` scripts are authoritative.

## Critical Rules

- **Cost Tracker is development-only:** There is no live system or live user base. Design, implement, test, and review the UI and API together at the same revision. Backward compatibility, mixed revisions, and rollback to older UI or API contracts are out of scope. Do not report findings or add fallbacks, migrations, or tests solely for those scenarios. Keep authorization, Organization scoping, and data integrity checks for the current revision.
- **Every worktree, every task:** Before installs, edits (including docs), tests or handoff, use the absolute checkout path in `GREENDEX_ENV_SOURCE` or, if unset, the first `worktree` path in `git worktree list --porcelain`. Check the source and destination paths for `.env` in `apps/{calculator,cost-tracker,documentation}` and `packages/database` with `git check-ignore -q`. Symlink only missing files to their matching readable source files. Verify all four with `test -f` and `test -r`; stop and report any missing or unsafe path. Never overwrite existing files or dangling links, edit shared targets, print secrets or stage these files.
- **Worktree ports:** Override ports per process, not in shared files. For example, after checking port 3101 is unused, run `DOCUMENTATION_PORT=3101 pnpm --dir apps/documentation run dev`. Choose a different free port for each worktree; the Documentation predev script stops listeners on the selected port.
- Before writing or editing tests, read [Tests](docs/agents/instructions/code-standards.md#tests). Assert UI behavior without display copy.
- Never run destructive git commands (`push --force`, `reset --hard`, …). Read-only git plus `add` / `commit` / `checkout -b`, file reads, and searches are allowed.
- Builds and deploys are Coolify-managed — see the [Coolify runbook](docs/agents/instructions/coolify.md); never hand-edit generated compose output. Never commit credentials.
- Development data is disposable: update seeds and fixtures with schema or domain-rule changes. Only `greendex_development` at `188.245.144.137:5489` may be reset or reseeded, and only after coordinating with active writers and integration tests. Staging, production, and unknown targets are excluded. Applied migration history remains immutable.

## Contexts

Before changing app code, read the shared [glossary](GLOSSARY.md) and the owning app glossary. [GLOSSARY-MAP.md](GLOSSARY-MAP.md) routes contexts and behavior. Issues and specs live on GitHub under the [issue-tracker rules](docs/agents/issue-tracker.md); read [domain rules](docs/agents/domain.md) for language, relationships, business rules, or persistence.

## Read Only What the Task Touches

- Scoped engineering runbooks live in [`docs/agents/instructions/`](docs/agents/instructions/); open only the file matching the task. Task routes are in [agent-workflows](docs/agents/agent-workflows.md), vendor routes in [integrations](docs/agents/integrations.md).
- Vendor APIs: confirm the installed version, then fetch only the smallest official page. Next.js behavior: version-matched docs in `node_modules/next/dist/docs/`, not model memory.
- UI components: follow the ui-sdk skill first (`node_modules/@ui-sdk/react/docs/llms.txt`), then the `@shadcn/lint` rules in `.oxlintrc.json` and `greendex-domain/protected-page-composition`.
- Documentation kinds: decisions are ADRs, mutable rules are instructions, domain models are glossaries and behavior docs, open work is GitHub issues, and app `docs/archive/` is frozen history.

## Verification

Follow the authoritative [two-loop testing policy](docs/agents/instructions/conventions.md#two-verification-loops). Use focused checks during implementation and centrally owned verification after writers finish. Root commands: `test:unit`, `test:integration`, `test:e2e`, `test:full`. Tests borrow existing environments; the operator owns production build/start.

## Delegation

Follow the [delegation guide](docs/agents/delegation.md) for assignments, handoffs, and acceptance. The main agent retains scope, decisions, and final acceptance. Keep one writer per worktree, including formatting and lint fixes.

At every implementation handoff, follow [audit close-out](docs/agents/delegation.md#audit-close-out) for local planning artifacts and verification evidence.

## Commit Conventions

Conventional Commits 1.0.0: `<type>[optional scope]: <description>`, imperative, no trailing period. One logical change per commit. Run `pnpm run format && pnpm run lint` before every commit; never bypass the pre-commit hook with `HUSKY=0` or `git commit --no-verify`.

## Checklist

- [ ] Only the matching scoped instruction was read; no speculative pre-reading
- [ ] Tests updated; focused selection, rationale, runtime target, evidence, and blockers reported
- [ ] `pnpm run format && pnpm run lint` executed and passing
- [ ] `pnpm run check:agent-instructions` passes after instruction changes
- [ ] Pre-commit hook ran un-bypassed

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
