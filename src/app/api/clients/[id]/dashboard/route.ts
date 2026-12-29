import { badRequest, json, ownerSub, requireViewer } from "@/lib/auth";
import { buildDashboard } from "@/lib/dashboard";
import { getClient, listPeriods } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  const url = new URL(request.url);
  const periods = await listPeriods(id);
  const period = url.searchParams.get("period") || periods[0];
  if (!period) return json({ client, dashboard: null, periods });
  if (!/^\d{4}-\d{2}$/.test(period)) return badRequest("Period must be YYYY-MM.");
  return json({ client, periods, dashboard: await buildDashboard(id, period) });
}
