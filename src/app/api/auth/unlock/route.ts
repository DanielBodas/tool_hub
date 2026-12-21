export async function POST() {
  return Response.json({ success: false, error: "Inicia sesión en ToolHub. Los PIN individuales ya no están disponibles." }, { status: 410 });
}
