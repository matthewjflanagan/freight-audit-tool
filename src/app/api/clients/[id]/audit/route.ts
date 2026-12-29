import { badRequest, json, ownerSub, requireViewer } from "@/lib/auth";
import { runAndStoreAudit } from "@/lib/audit/store";
import { getClient } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  const body = (await request.json()) as { period?: string };
  const period = String(body.period ?? "");
  if (!/^\d{4}-\d{2}$/.test(period)) return badRequest("Period must be YYYY-MM.");
  try {
    const result = await runAndStoreAudit(id, period);
    return json(result);
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Audit failed.");
  }
}
