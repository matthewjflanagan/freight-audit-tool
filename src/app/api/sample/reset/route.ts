import { json, ownerSub, requireViewer } from "@/lib/auth";
import { resetSampleWorkspace } from "@/lib/sample/seed";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await resetSampleWorkspace(ownerSub(identity));
  return json({ ok: true });
}
