import ExcelJS from "exceljs";

export type ParsedTable = {
  headers: string[];
  rows: Record<string, string>[];
};

const MAX_ROWS = 5000;
const MAX_BYTES = 5 * 1024 * 1024;

export function assertUploadSize(bytes: number): void {
  if (bytes <= 0) throw new Error("The file is empty.");
  if (bytes > MAX_BYTES) throw new Error("File is larger than 5 MB.");
}

export async function parseUpload(filename: string, buffer: Buffer): Promise<ParsedTable> {
  assertUploadSize(buffer.byteLength);
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return parseCsv(buffer.toString("utf8"));
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return parseXlsx(buffer);
  throw new Error("Upload a CSV or XLSX file.");
}

export function parseCsv(text: string): ParsedTable {
  const rows = splitCsv(text.replace(/^\uFEFF/, ""));
  if (rows.length === 0) throw new Error("No rows found in the file.");
  const headers = rows[0].map((header, index) => header.trim() || `Column ${index + 1}`);
  const data = rows.slice(1).filter((row) => row.some((cell) => cell.trim() !== ""));
  if (data.length > MAX_ROWS) throw new Error(`File has more than ${MAX_ROWS} data rows.`);
  return {
    headers,
    rows: data.map((row) => {
      const record: Record<string, string> = {};
      headers.forEach((header, index) => {
        record[header] = (row[index] ?? "").trim();
      });
      return record;
    }),
  };
}

async function parseXlsx(buffer: Buffer): Promise<ParsedTable> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("The workbook has no sheets.");
  const matrix: string[][] = [];
  sheet.eachRow((row) => {
    const values: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      values[col - 1] = cellToString(cell.value);
    });
    matrix.push(values);
  });
  if (matrix.length === 0) throw new Error("No rows found in the workbook.");
  const width = Math.max(...matrix.map((row) => row.length));
  const headers = Array.from({ length: width }, (_, index) => (matrix[0][index] ?? "").trim() || `Column ${index + 1}`);
  const data = matrix.slice(1).filter((row) => row.some((cell) => (cell ?? "").trim() !== ""));
  if (data.length > MAX_ROWS) throw new Error(`File has more than ${MAX_ROWS} data rows.`);
  return {
    headers,
    rows: data.map((row) => {
      const record: Record<string, string> = {};
      headers.forEach((header, index) => {
        record[header] = (row[index] ?? "").trim();
      });
      return record;
    }),
  };
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text;
    if ("result" in value) return cellToString(value.result as ExcelJS.CellValue);
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("");
    }
  }
  return String(value);
}

function splitCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    if (ch === "\r") continue;
    cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
