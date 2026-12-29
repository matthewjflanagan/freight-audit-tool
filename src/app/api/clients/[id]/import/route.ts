import { badRequest, json, ownerSub, requireViewer } from "@/lib/auth";
import { normalizeRows } from "@/lib/import/normalize";
import { parseUpload } from "@/lib/import/parse";
import type { ColumnMapping } from "@/lib/import/schema";
import { getClient, replaceImport, saveMapping } from "@/lib/repo";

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
  const period = String(form.get("period") ?? "").trim();
  const mappingRaw = String(form.get("mapping") ?? "");
  if (!(file instanceof File)) return badRequest("Choose a CSV or XLSX file.");
  if (!carrier) return badRequest("Carrier is required.");
  if (!/^\d{4}-\d{2}$/.test(period)) return badRequest("Period must be YYYY-MM.");

  let mapping: ColumnMapping;
  try {
    mapping = JSON.parse(mappingRaw) as ColumnMapping;
  } catch {
    return badRequest("Column mapping is missing or invalid.");
  }
  if (!mapping.fields?.trackingOrPro) return badRequest("Map the tracking or PRO number column.");

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const table = await parseUpload(file.name, buffer);
    const normalized = normalizeRows(table.rows, mapping);
    if (normalized.shipments.length === 0) {
      return badRequest(normalized.errors[0] ?? "No shipments could be read from the file.");
    }
    const result = await replaceImport({
      clientId: id,
      carrier,
      period,
      filename: file.name,
      shipments: normalized.shipments,
    });
    await saveMapping(id, carrier, mapping);
    return json({
      ...result,
      skipped: normalized.errors.length,
      errors: normalized.errors.slice(0, 20),
      preview: normalized.shipments.slice(0, 6),
    });
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Import failed.");
  }
}
