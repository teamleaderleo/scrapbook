# CI scope

Scrapbook keeps hosted CI boring and short: lint plus unit tests in one job, and the production build in another. The jobs run in parallel.

## Hosted verification

For ordinary code changes, GitHub Actions runs two independent lanes:

- **quality** — ESLint and Python collector tests run together, then Vitest runs with the full runner CPU budget;
- **build** — the production Next.js build, including Next.js' TypeScript validation.

Pure Markdown changes skip the workflow. Pushes to `main` use the same lanes as pull requests.

Do not add a separate hosted `pnpm typecheck` step beside `next build`. Next.js already runs TypeScript during the production build, so serializing another full TypeScript pass adds wall-clock time without adding a second independent gate. `pnpm typecheck` remains available when a focused type-only check is useful during authoring.

The build lane restores `.next/cache` across commits with a key scoped to the pnpm lockfile. Next.js 16.3's `turbopackFileSystemCacheForBuild` then reuses production Turbopack compilation state. A lockfile change intentionally starts a fresh cache lineage; ordinary source edits reuse the latest compatible cache. The flag is experimental, so if a cached build ever produces stale or otherwise suspect output, remove the flag and the `.next/cache` Actions step first and rebuild cold.

The production build wrapper caches public Workbench article markup under `.next/cache/desk`. Each entry depends on the exact article body, renderer script, Node version and lockfile. Clear that directory to force a cold render. Runtime regeneration and development use ReactMarkdown directly. GitHub and Vercel keep independent caches because the GitHub build uses test Supabase settings.

The quality lane restores `.eslintcache` across commits, keyed by the pnpm lockfile and ESLint configuration. ESLint uses its content-hash cache strategy so unchanged files remain reusable after a fresh Git checkout even though filesystem timestamps changed.

Vitest runs a list of stateless suites together on one worker thread alongside isolated worker threads. New files default to isolated workers. Keep tests that mock imports, replace globals, mutate environment variables or need a clean module cache in the isolated group. Compare test counts across both projects when editing the list.

On two-core Vercel builders, Next uses both cores for page generation. Other hosts retain their default worker counts. Compare the page count, generation time and peak memory on the next production build. Remove the conditional cpus override in next.config.mjs if memory or build time regresses.

Hosted CI does not install a browser, start Playwright, upload screenshot artifacts, classify UI surfaces, or replay browser checks after merge.

## Production deployment admission

Scrapbook production deployments are governed centrally by `teamleaderleo/deploy-governor`. Stensibly's signed GitHub webhook path forwards the exact `main` repository and SHA to that governor; participating repository workflows do not carry a Vercel credential.

The governor counts Vercel deployments across the account over a rolling 24-hour window. Fresh `main` pushes deploy immediately while the count is below 50. At 50 or more, routine pushes wait and repeated pushes coalesce to the newest SHA; one global batch slot runs every 30 minutes and can deploy at most one stale project.

Vercel remains the build and hosting provider. The governor only decides when an exact production SHA is submitted. Preview branches remain under the normal Vercel preview policy and are not routed through the production batch queue.

## Browser checks are author-side

Playwright remains available for questions that genuinely require a browser: rendered geometry, CSS behavior, hydration, pointer or keyboard interaction, browser APIs, responsive behavior, and deliberate visual inspection.

Use the narrowest check that answers the question:

```bash
# tiny browser canary
pnpm test:e2e

# one focused spec
pnpm exec playwright test tests/e2e/time-picker.spec.ts --project=chromium

# complete Chromium suite, only when it is actually useful
pnpm test:e2e:full
```

For a visible UI change, run the app and inspect the affected route and relevant viewport directly. A local browser, a deployment preview, or the deployed site can all be useful evidence depending on what changed. Capture a screenshot when the visual result needs to be reviewed or preserved.

Do not run the complete Playwright suite by habit. Do not add a browser test for a property that can be derived from source, covered by a unit test, checked at an API boundary, or proven by the production build.

## What belongs where

Prefer Vitest for data transforms, registries, labels, API behavior, state transitions that do not depend on browser layout, and reusable component logic. Prefer the production build for TypeScript validation, route compilation, server/client boundaries, and Next.js integration failures.

Use Playwright when the assertion depends on actual browser behavior. Good examples include layout overflow, real focus behavior, media-query behavior, pointer interaction, browser storage, computed CSS, canvas interaction, and a small end-to-end hydration canary.

The default browser smoke file is intentionally tiny. The larger specs under `tests/e2e/` are opt-in diagnostic tools and should be run only when their surface is relevant. As those files are touched, move assertions down to Vitest whenever the browser adds no real signal.

## Local verification

`pnpm ci:local` runs install, lint, Vitest, the production build, and `git diff --check`. The build owns TypeScript validation here too, so local verification does not immediately repeat the same project-wide type analysis with a separate command.

Use `pnpm typecheck` directly when a type-only feedback loop is what you want. Browser work is a separate deliberate command.

## Static reading documents

A full production build compiles the writing homepage, /tools, Workbench and Knowledge indexes and articles, public study records, work pages, journal, atelier, sigil lab, activity lab, operator and time converter into HTML with small Preact islands. The build uses the existing React components, CSS, metadata and article markup. Only direct document loads use these bundles. App Router transitions, development, runtime regeneration and all other routes keep Next's rendering path. Links from a reading document use browser navigation.

Only allowlisted static page templates in `scripts/reading-islands.mjs` qualify. Keep server actions, personalized pages and React-specific renderers on Next. When adding a template, inventory client components and test their behavior on direct loads and after reload.

The conversion depends on the Next prerender manifest, streamed shelf placeholders and theme bootstrap. On a Next or theme upgrade, verify the production build, direct loads with and without scripting, keyboard search, Atlas, clipboard, theme, recent visits and Scraplet. The build rejects unknown scripts and enforces the initial compressed script budgets (100 KB each for /tools and time, 50 KB each for other entries). Set `SCRAPBOOK_READING_ISLANDS=0` for a full build with the original renderer.

After `pnpm build`, run `PLAYWRIGHT_PRODUCTION=1 pnpm exec playwright test tests/e2e/reading-islands.spec.ts tests/e2e/homepage-density.spec.ts tests/e2e/time-picker.spec.ts tests/e2e/activity-field-lab.spec.ts tests/e2e/operator-console.spec.ts --project=chromium` with port 3000 free. This starts the production server so the browser checks exercise the generated HTML.
