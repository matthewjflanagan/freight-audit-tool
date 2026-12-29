import { badRequest, json, ownerSub, requireViewer } from "@/lib/auth";
import { createClient, listClients } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  return json({ clients: await listClients(ownerSub(identity)) });
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const body = (await request.json()) as Record<string, unknown>;
  const name = String(body.name ?? "").trim();
  if (!name) return badRequest("Client name is required.");
  const client = await createClient(ownerSub(identity), {
    name,
    industry: String(body.industry ?? ""),
    city: String(body.city ?? ""),
    contactName: String(body.contactName ?? ""),
    contactEmail: String(body.contactEmail ?? ""),
    notes: String(body.notes ?? ""),
    retainer: Boolean(body.retainer),
  });
  return json({ client }, 201);
}
