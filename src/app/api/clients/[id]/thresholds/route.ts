import { json, ownerSub, requireViewer } from "@/lib/auth";
import { DEFAULT_THRESHOLDS, type Thresholds } from "@/lib/audit/types";
import { getClient, getThresholds, saveThresholds } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  return json({ thresholds: await getThresholds(id) });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  const body = (await request.json()) as Partial<Thresholds>;
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(await getThresholds(id)), ...body };
  await saveThresholds(id, thresholds);
  return json({ thresholds });
}
