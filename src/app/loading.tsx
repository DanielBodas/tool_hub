import { LoadingScreen } from "@/components/LoadingScreen";

export default function Loading() {
  return (
    <div data-route-pending className="flex flex-1 flex-col">
      <LoadingScreen
      title="Iniciando ToolHub"
      description="Conectando con tu espacio de trabajo..."
      />
    </div>
  );
}
