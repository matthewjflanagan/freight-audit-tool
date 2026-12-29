import { json, ownerSub, requireViewer } from "@/lib/auth";
import { portfolioSnapshot } from "@/lib/dashboard";
import { ensureSampleWorkspace } from "@/lib/sample/seed";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const owner = ownerSub(identity);
  await ensureSampleWorkspace(owner);
  const clients = await portfolioSnapshot(owner);
  return json({
    viewerName: identity.name || "Consultant",
    simulated: identity.simulated,
    clients,
  });
}
