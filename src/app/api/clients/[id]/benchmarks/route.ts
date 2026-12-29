import { json, ownerSub, requireViewer } from "@/lib/auth";
import type { Benchmark } from "@/lib/audit/types";
import { getClient, loadBenchmarks, replaceBenchmarks } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  return json({ benchmarks: await loadBenchmarks(id) });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);
  const body = (await request.json()) as { benchmarks?: Omit<Benchmark, "id">[] };
  await replaceBenchmarks(id, body.benchmarks ?? []);
  return json({ benchmarks: await loadBenchmarks(id) });
}
