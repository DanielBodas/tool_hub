# ToolHub Agentic Architecture & Framework Guide

> **Context Document for AI Agents (Jules, Claude Code, Antigravity, etc.)**  
> Read this document to understand the architecture, conventions, authentication flow, and step-by-step workflow for adding new mini-tools to this repository.

---

## 1. Project Overview

**ToolHub** is a modular, scalable framework built with Next.js (App Router), React, TailwindCSS, NextAuth, and MongoDB. It allows rapid creation and deployment of independent mini-applications ("tools"), each isolated within its own module directory, under a unified master dashboard and security model.

---

## 2. Core Architectural Principles

### 📁 2.1 Module Isolation (`src/modules/<tool-id>/`)
Every mini-tool is an isolated entity residing in `src/modules/<tool-id>/`.  
A mini-tool directory **must** contain:
- `metadata.ts`: Exports tool display details and routing metadata.
- `.env` / `example.env`: Tool-specific environment variables (e.g. MongoDB database/collection names).
- `<ToolName>Module.tsx`: The core React component representing the tool UI and business logic.
- Utility functions or helper files needed by the tool.

### Carga de una herramienta
- El layout raíz muestra una sola pantalla de carga, por debajo de la cabecera común. `WorkspaceLoadingShell` mantiene el indicador estable al pasar de la carga de ruta a los datos del cliente; solo se mantiene unos milisegundos para evitar parpadeos y nunca añade un segundo splash.
- Si el módulo también espera datos en el cliente, usa `<ToolOpening />` mientras termina esa primera carga. No es otra pantalla, solo una señal para mantener visible la carga común. No añadas un splash, temporizador ni un indicador a pantalla completa en el módulo.
- Una actualización parcial o un guardado usa feedback junto al control. Los errores y el acceso denegado se muestran como contenido normal cuando la carga termina.

### 🔍 2.2 Dynamic Tool Discovery
Tools are automatically discovered by scanning `src/modules/` at server runtime via `src/config/tools.ts`.  
- **No manual tool registry edits are required.**
- Adding a valid module folder with a `metadata.ts` automatically generates a card on the `/dashboard` and routes to `/tools/<tool-id>`.

### 🔐 2.3 Configuration and isolated validation

- Production: `MONGODB_URI`, `TOOLHUB_PRODUCTION_AUTH_SECRET`, Google OAuth credentials and `TOOLHUB_ADMIN_EMAILS`. Existing per-tool database names remain unchanged.
- Preview: `TOOLHUB_PREVIEW_MONGODB_URI` (a database user restricted to `toolhub_validation`), `TOOLHUB_PREVIEW_AUTH_SECRET`, `TOOLHUB_PREVIEW_CODE` (at least 24 characters, or a four-digit PIN exclusively in hosted Preview behind Vercel Deployment Protection), and Vercel Deployment Protection. Short PINs must never be the sole protection or be enabled in Production. No production secret or external side effect in Preview.
- Each branch gets its own namespace within the Preview database, stable across commits, with no production data.
- Never commit secrets; deployment environment always overrides module .env defaults.

### 2.4 Central access and data modes

Production uses verified Google email identities. The admin email is set once; all existing and future tools are accessible to the admin. /admin controls grants by email and data mode by tool. Existing allowlists supply initial permissions until the first admin save, after which MongoDB is authoritative. Unknown users are denied. No tool PINs or unsigned access cookies.
Data modes: shared retains the original collections; individual derives a distinct collection namespace per tool and authenticated owner. Changing mode does not delete or copy existing data; switching back restores the original namespace. Admin can inspect permitted individual spaces through a read-only link. API authorization checks the current policy and workspace token on every request.
Use `ToolWorkspace`, `useWorkspace().scopedFetch`, `authorizeTool(request)` and `toolDatabase(workspace, dbName)` as the only supported workflow. Keep scope tokens on every tool mutation; reject stale tokens and cross-user writes. Do not use global or unscoped browser storage for user records.

### 🎨 2.5 Maximized Full-Viewport UX (`ToolBaseLayout`)
- The root `AppHeader` remains mounted on every route, changing its compact content to Panel, Tool Title, and Logout inside tools. It owns the iOS top safe area; `AppFooter` remains hidden inside tools.
- In Preview, use the subtle environment subtitle and header underline in `AppHeader`, not a separate TEST badge or extra navigation row. Production has neither.
- Keep /admin as a directory and detail view (one pane at a time on mobile). Both user and tool views edit the same draft; indicate pending changes in both directions, and never write until explicitly saved. The persistent header must warn before leaving an unsaved draft. The mobile list/detail navigation uses one 650 ms shared-title/cross-dissolve timeline: an inert opaque snapshot of the outgoing workspace fades over the destination while the title moves on the same clock. Do not separately animate the background or detail entrance. Preserve scroll and focus, honor reduced motion, and never trigger the global loading overlay for this local navigation.
- `ToolBaseLayout` wraps module content only. Use `--app-header-height` for sticky sub-navigation and fixed workspace panels. Keep route and data loading below the shared header; The native iOS launch image is only for cold starts; `WorkspaceLoadingShell` handles actual document/route/data loading. Never add a timed splash to individual pages.

---

## 3. Step-by-Step Guide: How to Add a New Mini-Tool

Follow these exact steps when asked to create a new tool `<tool-id>` (e.g., `invoice-generator`):

### Step 1: Create the Module Folder
Create `src/modules/<tool-id>/`.

### Step 2: Create `metadata.ts`
Create `src/modules/<tool-id>/metadata.ts`:
```typescript
import { FileText } from "lucide-react"; // Choose a suitable Lucide icon
import type { ToolMeta } from "@/config/tools";

export const metadata: ToolMeta = {
  id: "invoice-generator",
  name: "Generador de Facturas",
  description: "Crea y exporta facturas profesionales rápidamente.",
  icon: FileText,
  category: "Finanzas",
};
```

### Step 3: Create `example.env` and `.env`
Create `src/modules/<tool-id>/example.env`:
```env
# Configuración de base de datos específica (opcional)
INVOICE_GENERATOR_DB_NAME=invoices
```
Use the admin panel to grant access; no user permissions in module .env.

### Step 4: Create the Module Component
Create `src/modules/<tool-id>/InvoiceGeneratorModule.tsx`:
```tsx
"use client";

import React from "react";

export function InvoiceGeneratorModule() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-foreground">Generador de Facturas</h1>
      <p className="text-muted-foreground">Tu espacio de trabajo para facturación.</p>
    </div>
  );
}
```

### Step 5: Create the App Router Page

```tsx
import { ToolWorkspace, type ToolPageProps } from "@/components/ToolWorkspace";
import { ToolBaseLayout } from "@/components/ToolBaseLayout";
import { InvoiceGeneratorModule } from "@/modules/invoice-generator/InvoiceGeneratorModule";
export default async function Page({ searchParams }: ToolPageProps) {
  return <ToolWorkspace toolId="invoice-generator" toolName="Generador de Facturas" searchParams={searchParams}>
    <ToolBaseLayout toolName="Generador de Facturas"><InvoiceGeneratorModule /></ToolBaseLayout>
  </ToolWorkspace>;
}
```

### Step 6: Authorize every API request

```ts
import { authorizeTool, toolDatabase } from "@/lib/toolAccess";
export async function GET(request: Request) {
  const scope = await authorizeTool("invoice-generator", request);
  if (!scope) return Response.json({error:"Unauthorized"}, {status:403});
  const db = await toolDatabase(scope, process.env.INVOICE_GENERATOR_DB_NAME || "invoices");
  return Response.json(await db.collection("invoices").find({}).toArray(), {headers:{"Cache-Control":"private, no-store"}});
}
```

Use the same check for every POST/PUT/PATCH/DELETE; it verifies a signed workspace token and prohibits admin inspection writes. Client components call `const { scopedFetch } = useWorkspace()` and use scopedFetch instead of raw fetch. A signed-in agent can acquire its own workspace token from `GET /api/access/workspace?tool=invoice-generator`. Never accept a raw user id or a database name from the client.

## 4. Key Directory Map

```txt
tool_hub/
├── example.env                       # Global template environment variables
├── FRAMEWORK.md                      # This architectural guide for AI agents
├── src/
│   ├── app/                          # Next.js App Router (pages & API routes)
│   │   ├── api/                      # Backend endpoints (auth, logout, tools)
│   │   ├── dashboard/                # Main tool switcher card grid
│   │   ├── login/                    # Unified authentication portal
│   │   └── tools/[toolId]/           # Dynamic tool container pages
│   ├── components/                   # Shared UI components
│   │   ├── AppHeader.tsx             # Persistent global / tool header
│   │   ├── AppFooter.tsx             # Global footer (hides on /tools/*)
│   │   ├── HeaderNav.tsx             # Unified header status & logout control
│   │   ├── SecurityProvider.tsx      # Security context & localStorage manager
│   │   ├── ToolBaseLayout.tsx        # Shared content-only workspace for tools
│   │   └── ToolSecurityGate.tsx      # Access-denied screen
│   ├── config/
│   │   └── tools.ts                  # Auto-discovery scanner for src/modules/
│   ├── lib/
│   │   ├── auth.ts                   # NextAuth configuration
│   │   ├── env.ts                    # Dynamic .env loader for submodules
│   │   ├── mongodb.ts                # Shared MongoDB MongoClient promise
│   │   └── toolAccess.ts             # Centralized permission and workspace checks
│   └── modules/                      # Isolated mini-tool packages
│       ├── baby-leave-planner/
│       └── finance-tracker/
```

---

## Shared route title motion

The catalog's normal tool links and persistent header's Panel link use the root
`hub-route-motion` controller. It measures the visible name, freezes the outgoing
scene, and cross-dissolves that scene while moving the title on the same 650 ms
document timeline, including the compact mobile header label when necessary.
On opening, the root header renders the selected title optimistically, solely
for visual continuity; the actual pathname and access checks are unchanged.
If the content is ready quickly, both layers dissolve together. Otherwise,
the title and header start moving independently after 220 ms (360 ms if the route has already committed, to allow a fast combined reveal) while the opaque
outgoing workspace remains below them. When data is ready, dissolve the retained
workspace; after 300 ms of waiting a thin progress line indicates actual loading.
An exceptional load releases to the compact non-branded status after 6.5 seconds
once the route has committed. A route that never commits or never supplies a
destination has a 10-second safety deadline. The branded workspace loader is
reserved for the initial document. Unsupported and reduced motion, redirects and
interrupted navigation fall back to the ordinary router. Tool modules need no
motion logic; the visual header does not change access or data scopes.

## 5. Verification Checklist for Agents

When making updates to the framework:
1. Run `npm run lint` to ensure zero TypeScript and ESLint warnings.
2. Run `npm run build` to confirm static page generation and route compilation pass cleanly.


