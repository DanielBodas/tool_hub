export async function GET() {
  return Response.json({ error: "Integración en revisión para espacios individuales." }, { status: 403, headers: { "Cache-Control":"no-store" } });
}
