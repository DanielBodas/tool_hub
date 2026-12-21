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
