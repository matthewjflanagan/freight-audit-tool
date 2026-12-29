import { badRequest, ownerSub, requireViewer } from "@/lib/auth";
import { latestRun, loadFindings } from "@/lib/audit/store";
import { text } from "@/lib/db";
import { buildDashboard } from "@/lib/dashboard";
import { getClient } from "@/lib/repo";
import { buildSavingsPdf } from "@/lib/reports/pdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return Response.json({ error: "Client not found." }, { status: 404 });
  const period = new URL(request.url).searchParams.get("period") ?? "";
  if (!/^\d{4}-\d{2}$/.test(period)) return badRequest("Period must be YYYY-MM.");
  const run = await latestRun(id, period);
  if (!run) return badRequest("Run the audit for this month before exporting the report.");
  const dashboard = await buildDashboard(id, period);
  const findings = await loadFindings(text(run.id));
  const pdf = await buildSavingsPdf({ client, dashboard, findings });
  const filename = `${client.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${period}-savings.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}
