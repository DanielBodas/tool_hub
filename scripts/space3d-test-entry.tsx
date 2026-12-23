import { createRoot } from "react-dom/client";
import { Space3DModule } from "../src/modules/space-3d/Space3DModule";
import { ToolBaseLayout } from "../src/components/ToolBaseLayout";
createRoot(document.getElementById("root")!).render(
  <><header className="fixture-header">ToolHub · Espacio 3D</header>
    <main id="app-workspace" className="flex flex-1 min-w-0 flex-col">
      <div className="tool-opening-content flex flex-1 min-w-0 flex-col">
        <ToolBaseLayout toolName="Espacio 3D" fullViewport><Space3DModule/></ToolBaseLayout>
      </div>
    </main>
  </>
);
