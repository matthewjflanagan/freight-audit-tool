import { sql, num, num0, text } from "./db";
import { newId } from "./ids";
import { DEFAULT_THRESHOLDS, type Benchmark, type Contract, type Shipment, type Thresholds } from "./audit/types";
import type { ColumnMapping } from "./import/schema";
import type { NormalizedShipment } from "./import/normalize";

export type ClientRow = {
  id: string;
  name: string;
  industry: string;
  city: string;
  contactName: string;
  contactEmail: string;
  notes: string;
  retainer: boolean;
  isSample: boolean;
};

export async function listClients(owner: string): Promise<ClientRow[]> {
  const rows = await sql<Record<string, unknown>>(
    `select id, name, industry, city, contact_name, contact_email, notes, retainer, is_sample
     from clients where owner_sub = $1 order by name`,
    [owner],
  );
  return rows.map(mapClient);
}

export async function getClient(owner: string, clientId: string): Promise<ClientRow | null> {
  const rows = await sql<Record<string, unknown>>(
    `select id, name, industry, city, contact_name, contact_email, notes, retainer, is_sample
     from clients where owner_sub = $1 and id = $2`,
    [owner, clientId],
  );
  return rows[0] ? mapClient(rows[0]) : null;
}

export async function createClient(
  owner: string,
  input: Omit<ClientRow, "id" | "isSample"> & { isSample?: boolean; sampleKey?: string | null },
): Promise<ClientRow> {
  const id = newId();
  await sql(
    `insert into clients (id, owner_sub, name, industry, city, contact_name, contact_email, notes, retainer, is_sample, sample_key)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      id,
      owner,
      input.name,
      input.industry,
      input.city,
      input.contactName,
      input.contactEmail,
      input.notes,
      input.retainer,
      input.isSample ?? false,
      input.sampleKey ?? null,
    ],
  );
  await sql(`insert into audit_settings (client_id, thresholds) values ($1, $2::jsonb)`, [
    id,
    JSON.stringify(DEFAULT_THRESHOLDS),
  ]);
  return (await getClient(owner, id))!;
}

export async function updateClient(owner: string, clientId: string, input: Partial<ClientRow>): Promise<ClientRow | null> {
  const current = await getClient(owner, clientId);
  if (!current) return null;
  await sql(
    `update clients set name=$3, industry=$4, city=$5, contact_name=$6, contact_email=$7, notes=$8, retainer=$9
     where owner_sub=$1 and id=$2`,
    [
      owner,
      clientId,
      input.name ?? current.name,
      input.industry ?? current.industry,
      input.city ?? current.city,
      input.contactName ?? current.contactName,
      input.contactEmail ?? current.contactEmail,
      input.notes ?? current.notes,
      input.retainer ?? current.retainer,
    ],
  );
  return getClient(owner, clientId);
}

export async function deleteSampleClients(owner: string): Promise<void> {
  await sql(`delete from clients where owner_sub = $1 and is_sample = true`, [owner]);
}

export async function getThresholds(clientId: string): Promise<Thresholds> {
  const rows = await sql<{ thresholds: Thresholds | string }>(
    `select thresholds from audit_settings where client_id = $1`,
    [clientId],
  );
  if (!rows[0]) return DEFAULT_THRESHOLDS;
  const raw = rows[0].thresholds;
  const parsed = typeof raw === "string" ? (JSON.parse(raw) as Thresholds) : raw;
  return { ...DEFAULT_THRESHOLDS, ...parsed };
}

export async function saveThresholds(clientId: string, thresholds: Thresholds): Promise<void> {
  await sql(
    `insert into audit_settings (client_id, thresholds) values ($1, $2::jsonb)
     on conflict (client_id) do update set thresholds = excluded.thresholds`,
    [clientId, JSON.stringify(thresholds)],
  );
}

export async function loadContracts(clientId: string): Promise<Record<string, Contract>> {
  const contracts = await sql<Record<string, unknown>>(`select * from contracts where client_id = $1`, [clientId]);
  const result: Record<string, Contract> = {};
  for (const row of contracts) {
    const id = text(row.id);
    const services = await sql<Record<string, unknown>>(`select * from service_terms where contract_id = $1 order by service`, [
      id,
    ]);
    const accessorials = await sql<Record<string, unknown>>(
      `select * from accessorial_terms where contract_id = $1 order by label`,
      [id],
    );
    result[text(row.carrier)] = {
      carrier: text(row.carrier),
      mode: text(row.mode) === "ltl" ? "ltl" : "parcel",
      dimDivisor: num(row.dim_divisor),
      fuelBasis: text(row.fuel_basis) === "cap" ? "cap" : "percent",
      contractedFuelPct: num(row.contracted_fuel_pct),
      fuelCapPct: num(row.fuel_cap_pct),
      fakClass: num(row.fak_class),
      services: services.map((service) => ({
        service: text(service.service),
        discountPct: num0(service.discount_pct),
        minimumCharge: num(service.minimum_charge),
      })),
      accessorials: accessorials.map((item) => ({
        code: text(item.code),
        label: text(item.label),
        contractedPrice: num(item.contracted_price),
        allowed: Boolean(item.allowed),
      })),
    };
  }
  return result;
}

export async function saveContract(
  clientId: string,
  contract: Contract & { notes?: string },
): Promise<void> {
  const existing = await sql<{ id: string }>(`select id from contracts where client_id = $1 and carrier = $2`, [
    clientId,
    contract.carrier,
  ]);
  const id = existing[0]?.id ?? newId();
  if (existing[0]) {
    await sql(
      `update contracts set mode=$2, dim_divisor=$3, fuel_basis=$4, contracted_fuel_pct=$5, fuel_cap_pct=$6, fak_class=$7, notes=$8
       where id=$1`,
      [
        id,
        contract.mode,
        contract.dimDivisor,
        contract.fuelBasis,
        contract.contractedFuelPct,
        contract.fuelCapPct,
        contract.fakClass,
        contract.notes ?? "",
      ],
    );
    await sql(`delete from service_terms where contract_id = $1`, [id]);
    await sql(`delete from accessorial_terms where contract_id = $1`, [id]);
  } else {
    await sql(
      `insert into contracts (id, client_id, carrier, mode, dim_divisor, fuel_basis, contracted_fuel_pct, fuel_cap_pct, fak_class, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        id,
        clientId,
        contract.carrier,
        contract.mode,
        contract.dimDivisor,
        contract.fuelBasis,
        contract.contractedFuelPct,
        contract.fuelCapPct,
        contract.fakClass,
        contract.notes ?? "",
      ],
    );
  }
  for (const service of contract.services) {
    await sql(
      `insert into service_terms (id, contract_id, service, discount_pct, minimum_charge) values ($1,$2,$3,$4,$5)`,
      [newId(), id, service.service, service.discountPct, service.minimumCharge],
    );
  }
  for (const item of contract.accessorials) {
    await sql(
      `insert into accessorial_terms (id, contract_id, code, label, contracted_price, allowed) values ($1,$2,$3,$4,$5,$6)`,
      [newId(), id, item.code, item.label, item.contractedPrice, item.allowed],
    );
  }
}

export async function loadBenchmarks(clientId: string): Promise<Benchmark[]> {
  const rows = await sql<Record<string, unknown>>(`select * from benchmarks where client_id = $1 order by carrier, label`, [
    clientId,
  ]);
  return rows.map((row) => ({
    id: text(row.id),
    carrier: text(row.carrier),
    service: text(row.service),
    zone: text(row.zone),
    originPrefix: text(row.origin_prefix),
    destPrefix: text(row.dest_prefix),
    weightMin: num0(row.weight_min),
    weightMax: num0(row.weight_max),
    targetRate: num0(row.target_rate),
    label: text(row.label),
  }));
}

export async function replaceBenchmarks(clientId: string, benchmarks: Omit<Benchmark, "id">[]): Promise<void> {
  await sql(`delete from benchmarks where client_id = $1`, [clientId]);
  for (const benchmark of benchmarks) {
    await sql(
      `insert into benchmarks (id, client_id, carrier, service, zone, origin_prefix, dest_prefix, weight_min, weight_max, target_rate, label)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        newId(),
        clientId,
        benchmark.carrier,
        benchmark.service,
        benchmark.zone,
        benchmark.originPrefix,
        benchmark.destPrefix,
        benchmark.weightMin,
        benchmark.weightMax,
        benchmark.targetRate,
        benchmark.label,
      ],
    );
  }
}

export async function getMapping(clientId: string, carrier: string): Promise<ColumnMapping | null> {
  const rows = await sql<{ mapping: ColumnMapping | string }>(
    `select mapping from column_mappings where client_id = $1 and carrier = $2`,
    [clientId, carrier],
  );
  if (!rows[0]) return null;
  return typeof rows[0].mapping === "string" ? (JSON.parse(rows[0].mapping) as ColumnMapping) : rows[0].mapping;
}

export async function saveMapping(clientId: string, carrier: string, mapping: ColumnMapping): Promise<void> {
  await sql(
    `insert into column_mappings (id, client_id, carrier, mapping)
     values ($1,$2,$3,$4::jsonb)
     on conflict (client_id, carrier) do update set mapping = excluded.mapping, updated_at = now()`,
    [newId(), clientId, carrier, JSON.stringify(mapping)],
  );
}

export async function replaceImport(input: {
  clientId: string;
  carrier: string;
  period: string;
  filename: string;
  shipments: NormalizedShipment[];
}): Promise<{ importId: string; rowCount: number }> {
  const prior = await sql<{ id: string }>(
    `select id from imports where client_id = $1 and carrier = $2 and period = $3`,
    [input.clientId, input.carrier, input.period],
  );
  for (const row of prior) {
    await sql(`delete from imports where id = $1`, [row.id]);
  }
  const importId = newId();
  await sql(
    `insert into imports (id, client_id, carrier, period, filename, row_count) values ($1,$2,$3,$4,$5,$6)`,
    [importId, input.clientId, input.carrier, input.period, input.filename, input.shipments.length],
  );
  for (const shipment of input.shipments) {
    const shipmentId = newId();
    await sql(
      `insert into shipments (
        id, import_id, client_id, carrier, period, tracking_or_pro, ship_date, delivery_date, promised_date,
        origin_zip, dest_zip, zone, service, weight_actual, weight_billed, length_in, width_in, height_in,
        freight_class, base_charge, discount_amount, fuel_charge, total_charge, guaranteed, residential
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)`,
      [
        shipmentId,
        importId,
        input.clientId,
        input.carrier,
        input.period,
        shipment.trackingOrPro,
        shipment.shipDate,
        shipment.deliveryDate,
        shipment.promisedDate,
        shipment.originZip,
        shipment.destZip,
        shipment.zone,
        shipment.service,
        shipment.weightActual,
        shipment.weightBilled,
        shipment.lengthIn,
        shipment.widthIn,
        shipment.heightIn,
        shipment.freightClass,
        shipment.baseCharge,
        shipment.discountAmount,
        shipment.fuelCharge,
        shipment.totalCharge,
        shipment.guaranteed,
        shipment.residential,
      ],
    );
    for (const charge of shipment.charges) {
      await sql(
        `insert into shipment_charges (id, shipment_id, kind, code, description, amount) values ($1,$2,'accessorial',$3,$4,$5)`,
        [newId(), shipmentId, charge.code, charge.description, charge.amount],
      );
    }
  }
  return { importId, rowCount: input.shipments.length };
}

export async function loadShipments(clientId: string, period: string): Promise<Shipment[]> {
  const rows = await sql<Record<string, unknown>>(
    `select * from shipments where client_id = $1 and period = $2 order by ship_date, tracking_or_pro`,
    [clientId, period],
  );
  const shipments: Shipment[] = [];
  for (const row of rows) {
    const charges = await sql<Record<string, unknown>>(
      `select code, description, amount from shipment_charges where shipment_id = $1`,
      [text(row.id)],
    );
    shipments.push({
      id: text(row.id),
      carrier: text(row.carrier),
      trackingOrPro: text(row.tracking_or_pro),
      shipDate: empty(row.ship_date),
      deliveryDate: empty(row.delivery_date),
      promisedDate: empty(row.promised_date),
      originZip: empty(row.origin_zip),
      destZip: empty(row.dest_zip),
      zone: empty(row.zone),
      service: empty(row.service),
      weightActual: num(row.weight_actual),
      weightBilled: num(row.weight_billed),
      lengthIn: num(row.length_in),
      widthIn: num(row.width_in),
      heightIn: num(row.height_in),
      freightClass: num(row.freight_class),
      baseCharge: num(row.base_charge),
      discountAmount: num(row.discount_amount),
      fuelCharge: num(row.fuel_charge),
      totalCharge: num0(row.total_charge),
      guaranteed: Boolean(row.guaranteed),
      residential: Boolean(row.residential),
      charges: charges.map((charge) => ({
        code: text(charge.code),
        description: text(charge.description),
        amount: num0(charge.amount),
      })),
    });
  }
  return shipments;
}

export async function listPeriods(clientId: string): Promise<string[]> {
  const rows = await sql<{ period: string }>(
    `select distinct period from shipments where client_id = $1 order by period desc`,
    [clientId],
  );
  return rows.map((row) => row.period);
}

export async function listImports(clientId: string) {
  return sql<Record<string, unknown>>(
    `select id, carrier, period, filename, row_count, created_at from imports where client_id = $1 order by created_at desc`,
    [clientId],
  );
}

function mapClient(row: Record<string, unknown>): ClientRow {
  return {
    id: text(row.id),
    name: text(row.name),
    industry: text(row.industry),
    city: text(row.city),
    contactName: text(row.contact_name),
    contactEmail: text(row.contact_email),
    notes: text(row.notes),
    retainer: Boolean(row.retainer),
    isSample: Boolean(row.is_sample),
  };
}

function empty(value: unknown): string | null {
  const s = text(value);
  return s === "" ? null : s;
}
