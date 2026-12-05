# Integration Reference Routes

For every integration change:

1. Read the linked Greendex map.
2. Confirm the installed version in the owning manifest and `pnpm-lock.yaml`.
3. Fetch only the smallest relevant official page.
4. Resolve conflicts in this order: Greendex source, installed declarations, version-matched official documentation, model memory.

| Integration | Direct official route | Greendex map | Lookup strategy |
| --- | --- | --- | --- |
| Next.js | Bundled with the single catalog-resolved install at `node_modules/next/dist/docs/` (entry `index.md`), version-matched to the installed package | [Architecture](instructions/architecture.md) | Bundled version-matched docs; no download needed |
| <a id="nuqs"></a>nuqs | [`llms.txt`](https://nuqs.dev/llms.txt) · [Next.js App Router adapter](https://nuqs.dev/docs/adapters#nextjs-app-router) | [nuqs](instructions/nuqs.md) | Official online documentation and installed declarations |
| <a id="coolify-deployment-and-api"></a>Coolify | [`llms.txt`](https://coolify.io/docs/llms.txt) · [`llms-full.txt`](https://coolify.io/docs/llms-full.txt) | [Coolify](instructions/coolify.md) | Online documentation |
| <a id="drizzle-orm-and-kit"></a>Drizzle ORM and Kit | [`llms.txt`](https://orm.drizzle.team/llms.txt) · [`llms-full.txt`](https://orm.drizzle.team/llms-full.txt) | [Drizzle](instructions/drizzle.md) | Online documentation and installed declarations |
| <a id="tanstack-query"></a>TanStack Query | [`latest`](https://tanstack.com/query/latest/llms.txt) · [`v5`](https://tanstack.com/query/v5/llms.txt) | [TanStack Query](instructions/tanstack-query.md) | Versioned online documentation |
| <a id="tanstack-table"></a>TanStack Table | [`latest`](https://tanstack.com/table/latest/llms.txt) | [TanStack Table](instructions/tanstack-table.md) | Versioned online documentation |
| <a id="orpc"></a>oRPC | [getting started](https://orpc.dev/docs/getting-started.md) · [v2 index](https://orpc.dev/llms.txt) | [oRPC](instructions/orpc.md) | Versioned online documentation |
| <a id="better-auth"></a>Better Auth | [`llms.txt`](https://better-auth.com/llms.txt) · [documentation index](https://better-auth.com/docs/llms.txt) | [Better Auth](instructions/better-auth.md) | Official online documentation |
| Oxc | [`llms.txt`](https://oxc.rs/llms.txt) | [Conventions](instructions/conventions.md) | Online documentation |
| <a id="react-email"></a>React Email | [`llms.txt`](https://react.email/docs/llms.txt) | [Email](instructions/email.md) | Online documentation |
| Nodemailer | [documentation](https://nodemailer.com/) | [Email](instructions/email.md) | Online documentation and installed declarations |
| <a id="fumadocs"></a>Fumadocs | [`llms.txt`](https://fumadocs.vercel.app/llms.txt) | [Documentation application](instructions/documentation-app.md) | Online documentation |
| <a id="shadcnui"></a>shadcn/ui | [`llms.txt`](https://ui.shadcn.com/llms.txt) | [UI components](instructions/shadcn.md) | Official online documentation |
| <a id="shadcn-lint"></a>@shadcn/lint | [README](https://github.com/shadcn-ui/lint) · [adoption](https://github.com/shadcn-ui/lint/blob/main/docs/adoption.md) · [rules](https://github.com/shadcn-ui/lint/blob/main/docs/rules.md) | [UI components](instructions/shadcn.md) | Oxlint JS plugin configured in the root `.oxlintrc.json` |
| <a id="next-intl-and-country-data"></a>next-intl | [documentation](https://next-intl.dev/docs) | [Internationalization](instructions/i18n.md) | Official pages because no working `llms.txt` route is available |
| Country data and flags | [`i18n-iso-countries`](https://github.com/michaelwittig/node-i18n-iso-countries) · [`country-flag-icons`](https://gitlab.com/catamphetamine/country-flag-icons) | [Internationalization](instructions/i18n.md) | Installed declarations and official repositories |
