import { badRequest, json, ownerSub, requireViewer } from "@/lib/auth";
import type { Contract } from "@/lib/audit/types";
import { getClient, loadContracts, saveContract } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  return json({ contracts: await loadContracts(id) });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  const body = (await request.json()) as { contract?: Contract };
  if (!body.contract?.carrier) return badRequest("Carrier is required.");
  await saveContract(id, body.contract);
  return json({ contracts: await loadContracts(id) });
}
