import { badRequest, ownerSub, requireViewer } from "@/lib/auth";
import { latestRun, loadFindings } from "@/lib/audit/store";
import { text } from "@/lib/db";
import { getClient } from "@/lib/repo";
import { disputeCsv } from "@/lib/reports/csv";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return Response.json({ error: "Client not found." }, { status: 404 });
  const period = new URL(request.url).searchParams.get("period") ?? "";
  if (!/^\d{4}-\d{2}$/.test(period)) return badRequest("Period must be YYYY-MM.");
  const run = await latestRun(id, period);
  if (!run) return badRequest("Run the audit for this month before exporting disputes.");
  const findings = await loadFindings(text(run.id));
  const csv = disputeCsv(client, period, findings);
  const filename = `${client.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${period}-disputes.csv`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}
