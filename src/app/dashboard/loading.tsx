import { LoadingScreen } from "@/components/LoadingScreen";

export default function DashboardLoading() {
  return (
    <div data-route-pending className="flex flex-1 flex-col">
      <LoadingScreen
      title="Cargando tus herramientas"
      description="Organizando el panel y tus accesos..."
      compact
      />
    </div>
  );
}
