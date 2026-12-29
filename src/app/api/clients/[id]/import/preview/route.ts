import { badRequest, json, ownerSub, requireViewer } from "@/lib/auth";
import { parseUpload } from "@/lib/import/parse";
import { suggestMapping, type ColumnMapping } from "@/lib/import/schema";
import { getClient, getMapping } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const { id } = await context.params;
  const client = await getClient(ownerSub(identity), id);
  if (!client) return json({ error: "Client not found." }, 404);

  const form = await request.formData();
  const file = form.get("file");
  const carrier = String(form.get("carrier") ?? "").trim();
  if (!(file instanceof File)) return badRequest("Choose a CSV or XLSX file.");
  if (!carrier) return badRequest("Carrier is required.");

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const table = await parseUpload(file.name, buffer);
    const remembered = await getMapping(id, carrier);
    const suggested = suggestMapping(table.headers);
    const mapping: ColumnMapping = remembered ?? suggested;
    return json({
      filename: file.name,
      headers: table.headers,
      rowCount: table.rows.length,
      sampleRows: table.rows.slice(0, 8),
      mapping,
      remembered: Boolean(remembered),
      suggested,
    });
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Could not read the file.");
  }
}
