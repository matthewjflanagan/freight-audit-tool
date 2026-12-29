import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import { decemberSampleRows } from "../src/lib/sample/seed";

const outDir = path.join(process.cwd(), "public", "samples");

async function main() {
  await mkdir(outDir, { recursive: true });
  const files: { name: string; rows: Record<string, string>[] }[] = [
    { name: "piedmont-ups-2026-12.csv", rows: decemberSampleRows("piedmont", "UPS") },
    { name: "piedmont-old-dominion-2026-12.csv", rows: decemberSampleRows("piedmont", "Old Dominion") },
    { name: "queen-city-fedex-2026-12.csv", rows: decemberSampleRows("queen", "FedEx") },
    { name: "queen-city-estes-2026-12.csv", rows: decemberSampleRows("queen", "Estes") },
  ];

  for (const file of files) {
    const headers = Object.keys(file.rows[0] ?? {}).filter((key) => !key.startsWith("_"));
    const csv = [headers.join(","), ...file.rows.map((row) => headers.map((header) => csvCell(row[header] ?? "")).join(","))].join(
      "\n",
    );
    await writeFile(path.join(outDir, file.name), csv + "\n");
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("UPS December");
  const ups = decemberSampleRows("piedmont", "UPS");
  const headers = Object.keys(ups[0] ?? {});
  sheet.addRow(headers);
  for (const row of ups) sheet.addRow(headers.map((header) => row[header] ?? ""));
  await workbook.xlsx.writeFile(path.join(outDir, "piedmont-ups-2026-12.xlsx"));
  console.log(`wrote sample files to ${outDir}`);
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
