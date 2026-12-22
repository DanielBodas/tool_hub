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

## Before publishing a ToolHub change

- For application or build changes, use a complete checkout with the committed lockfile and Preview-safe configuration. Run `npm ci`, then `npm run preflight` before pushing or updating a remote branch. This generates Next route types, checks the project and runs the production build. Fix failures and repeat before publishing.
- If the environment only provides individual files, type-check the changed entry points with their actual transitive project imports, including `toolAccess.ts` and `mongodb.ts` for tool APIs. A simulated database can hide TypeScript errors such as TS7031 in MongoDB projections. Keep test doubles in runtime tests. State explicitly when a full local build was unavailable.
- Check the Vercel result for the latest commit on the branch. If it fails, inspect the build log, fix the cause and verify the replacement deployment. Report remaining blockers and never mark a pending deployment as ready.
