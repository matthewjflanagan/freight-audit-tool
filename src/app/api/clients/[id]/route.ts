import { badRequest, json, ownerSub, requireViewer } from "@/lib/auth";
import { getClient, listImports, listPeriods, updateClient } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  return json({
    client,
    periods: await listPeriods(id),
    imports: await listImports(id),
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const body = (await request.json()) as Record<string, unknown>;
  if (body.name != null && String(body.name).trim() === "") return badRequest("Client name is required.");
  const client = await updateClient(ownerSub(identity), id, {
    name: body.name != null ? String(body.name) : undefined,
    industry: body.industry != null ? String(body.industry) : undefined,
    city: body.city != null ? String(body.city) : undefined,
    contactName: body.contactName != null ? String(body.contactName) : undefined,
    contactEmail: body.contactEmail != null ? String(body.contactEmail) : undefined,
    notes: body.notes != null ? String(body.notes) : undefined,
    retainer: body.retainer != null ? Boolean(body.retainer) : undefined,
  });
  if (!client) return json({ error: "Client not found." }, 404);
  return json({ client });
}
