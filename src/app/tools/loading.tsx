import { LoadingScreen } from "@/components/LoadingScreen";

export default function ToolLoading() {
  return (
    <div data-route-pending className="flex flex-1 flex-col">
      <LoadingScreen
      title="Abriendo herramienta"
      description="Comprobando el acceso y preparando el módulo..."
      compact
      />
    </div>
  );
}
