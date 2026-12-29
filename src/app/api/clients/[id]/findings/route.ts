import { badRequest, json, ownerSub, requireViewer } from "@/lib/auth";
import { latestRun, loadFindings } from "@/lib/audit/store";
import { getClient, listPeriods } from "@/lib/repo";
import { text } from "@/lib/db";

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
  if (!period) return json({ client, period: null, findings: [] });
  if (!/^\d{4}-\d{2}$/.test(period)) return badRequest("Period must be YYYY-MM.");
  const run = await latestRun(id, period);
  const findings = run ? await loadFindings(text(run.id)) : [];
  return json({ client, period, audited: Boolean(run), findings });
}
