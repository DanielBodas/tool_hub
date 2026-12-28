<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# ToolHub Architectural Context for AI Agents & Jules

Before creating new tools, modifying authentication, or editing submodules, read **[FRAMEWORK.md](file:///c:/Users/dani/Documents/projects/tool_hub/FRAMEWORK.md)**.

Key principles to preserve:
1. **Module Isolation**: Every new mini-tool MUST live inside `src/modules/<tool-id>/` with its own `metadata.ts`, `.env`, and `<ToolName>Module.tsx`.
2. **Dynamic Discovery**: Never manually register tools in a hardcoded list; `src/config/tools.ts` automatically discovers them from `src/modules/`.
3. **Environment Loading**: `loadAllToolEnvs()` in `src/lib/env.ts` loads tool-specific `.env` files into `process.env`.
4. **Maximized UI Space**: Wrap tool pages in `ToolBaseLayout` for content only. The persistent root `AppHeader` owns the compact tool navigation and iOS safe areas, including during loading and access gates; `AppFooter` stays hidden on `/tools/*`. Do not add a second global header or full-screen module loading overlay.
5. **Centralized access and data scope**: Production uses verified Google identities; the owner is configured in `TOOLHUB_ADMIN_EMAILS`. Preview uses a single `TOOLHUB_PREVIEW_CODE` (a strong code or a four-digit convenience PIN only in hosted Preview behind Vercel Deployment Protection) and an isolated MongoDB account. Use `ToolWorkspace` on every page, `useWorkspace().scopedFetch` for tool API calls and `authorizeTool` + `toolDatabase` in every API handler. Do not introduce module PINs, trust unsigned cookies, or access raw MongoDB from tools. The admin manages permissions and shared/individual modes at /admin. Existing storage is preserved; no automatic copying between scopes. Admin user inspection is read-only.
6. **Environment isolation**: Use only framework-managed Preview data; never use production secrets or databases for validation. See FRAMEWORK.md.

## Validation: fast iterations, complete integration

Use a complete checkout with the committed lockfile and Preview-safe configuration. Never use production secrets or databases for validation.

- **Feature branch / intermediate Preview:** run `npm ci` only on a fresh checkout, when dependencies are absent, or after a lockfile change. Reuse the installed dependencies and TypeScript incremental cache while iterating. Before publishing application changes, run `npm run check:quick` (route types, incremental TypeScript, unit tests affected since `origin/main`; use `-- --base <ref>` for another verified base). Only the changed tool(s) are tested: module source, tool page, tool API and that tool’s tests/fixtures belong to the same scope. A shared/unknown change or missing comparison base falls back to every unit test. If a known tool has no unit tests, explicitly report that gap and validate the changed behavior in Preview; never run unrelated modules as a substitute. The `iteration-scoped` CI job automatically applies this selection to every feature-branch push. Documentation-only changes do not require a build. For a meaningful visual/interaction change, run only the relevant browser fixture (`npm run test:browser -- --scope <tool>`) or validate the Preview at the affected viewport; run cross-tool browser regressions only for shared changes or final integration. Never repeat the entire production build just to push an intermediate Preview; Vercel already builds it.
- **Ready for integration to main:** open the PR as a draft while iterating, then mark it ready when the user approves final integration. The `ToolHub integration / integration-final` GitHub workflow runs against the PR merge result: all discovered unit tests, full preflight (route generation, non-incremental type check, production build) and all isolated browser regressions. Use `npm run check:final` for equivalent local validation (Chromium must be installed). Require successful final validation on the latest merge candidate before merging; if the head/base changes, repeat it. Do not merge a failed/pending check, or omit tests to make it pass. For the legacy browser scripts that still need a modern disposable auth/database harness, see `tests/browser/README.md`. Do not bypass authentication or use production data for those tests.
- If the environment only provides individual files, type-check the changed entry points with their actual transitive project imports, including `toolAccess.ts` and `mongodb.ts` for tool APIs. A simulated database can hide TypeScript errors such as TS7031 in MongoDB projections. Keep test doubles in runtime tests. State explicitly if the appropriate check could not run.
- Check the Vercel result for the latest commit on the branch after each deployment. If it fails, inspect the build log, fix the cause and verify the replacement deployment. Report remaining blockers and never mark a pending deployment as ready.
