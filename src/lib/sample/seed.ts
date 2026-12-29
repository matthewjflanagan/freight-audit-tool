import { runAndStoreAudit } from "../audit/store";
import type { Contract } from "../audit/types";
import type { NormalizedShipment } from "../import/normalize";
import {
  createClient,
  deleteSampleClients,
  listClients,
  replaceBenchmarks,
  replaceImport,
  saveContract,
} from "../repo";

type SeedShipment = NormalizedShipment & { carrier: string };

const PIEDMONT_CONTRACTS: Contract[] = [
  {
    carrier: "UPS",
    mode: "parcel",
    dimDivisor: 139,
    fuelBasis: "percent",
    contractedFuelPct: 14.5,
    fuelCapPct: null,
    fakClass: null,
    services: [
      { service: "Ground", discountPct: 42, minimumCharge: 8.5 },
      { service: "Next Day Air", discountPct: 55, minimumCharge: 18 },
      { service: "2nd Day Air", discountPct: 48, minimumCharge: 14 },
    ],
    accessorials: [
      { code: "residential", label: "Residential", contractedPrice: 4.75, allowed: true },
      { code: "address_correction", label: "Address correction", contractedPrice: 17.5, allowed: true },
      { code: "delivery_area", label: "Delivery area surcharge", contractedPrice: 3.8, allowed: true },
    ],
  },
  {
    carrier: "Old Dominion",
    mode: "ltl",
    dimDivisor: null,
    fuelBasis: "cap",
    contractedFuelPct: null,
    fuelCapPct: 26,
    fakClass: 70,
    services: [{ service: "LTL Standard", discountPct: 74, minimumCharge: 110 }],
    accessorials: [
      { code: "liftgate", label: "Liftgate", contractedPrice: 42, allowed: true },
      { code: "residential", label: "Residential delivery", contractedPrice: 55, allowed: true },
      { code: "notify", label: "Notify / appointment", contractedPrice: 18, allowed: true },
    ],
  },
];

const QUEEN_CONTRACTS: Contract[] = [
  {
    carrier: "FedEx",
    mode: "parcel",
    dimDivisor: 139,
    fuelBasis: "percent",
    contractedFuelPct: 15,
    fuelCapPct: null,
    fakClass: null,
    services: [
      { service: "Ground", discountPct: 38, minimumCharge: 8 },
      { service: "Home Delivery", discountPct: 36, minimumCharge: 8 },
      { service: "2Day", discountPct: 48, minimumCharge: 14 },
    ],
    accessorials: [
      { code: "residential", label: "Residential", contractedPrice: 4.95, allowed: true },
      { code: "address_correction", label: "Address correction", contractedPrice: 18, allowed: true },
      { code: "additional_handling", label: "Additional handling", contractedPrice: 14.5, allowed: true },
    ],
  },
  {
    carrier: "Estes",
    mode: "ltl",
    dimDivisor: null,
    fuelBasis: "cap",
    contractedFuelPct: null,
    fuelCapPct: 27,
    fakClass: 85,
    services: [{ service: "LTL Standard", discountPct: 70, minimumCharge: 98 }],
    accessorials: [
      { code: "liftgate", label: "Liftgate", contractedPrice: 48, allowed: true },
      { code: "limited_access", label: "Limited access", contractedPrice: 62, allowed: true },
    ],
  },
];

export async function ensureSampleWorkspace(owner: string): Promise<void> {
  const existing = await listClients(owner);
  if (existing.some((client) => client.isSample)) return;
  await seedSampleWorkspace(owner);
}

export async function resetSampleWorkspace(owner: string): Promise<void> {
  await deleteSampleClients(owner);
  await seedSampleWorkspace(owner);
}

async function seedSampleWorkspace(owner: string): Promise<void> {
  const piedmont = await createClient(owner, {
    name: "Piedmont Precision Components",
    industry: "Manufacturer",
    city: "Charlotte, NC",
    contactName: "Sample Contact",
    contactEmail: "shipping@piedmont-precision.example",
    notes: "SAMPLE DATA. Fictional Charlotte manufacturer used only to demonstrate the audit flow.",
    retainer: true,
    isSample: true,
    sampleKey: "piedmont",
  });
  const queen = await createClient(owner, {
    name: "Queen City Supply Co.",
    industry: "Distributor / e-commerce",
    city: "Charlotte, NC",
    contactName: "Sample Contact",
    contactEmail: "ops@queencity-supply.example",
    notes: "SAMPLE DATA. Fictional Charlotte distributor used only to demonstrate the audit flow.",
    retainer: true,
    isSample: true,
    sampleKey: "queen-city",
  });

  for (const contract of PIEDMONT_CONTRACTS) await saveContract(piedmont.id, contract);
  for (const contract of QUEEN_CONTRACTS) await saveContract(queen.id, contract);

  await replaceBenchmarks(piedmont.id, [
    {
      carrier: "UPS",
      service: "Ground",
      zone: "5",
      originPrefix: "282",
      destPrefix: "",
      weightMin: 1,
      weightMax: 20,
      targetRate: 16.5,
      label: "User target: UPS Ground zone 5, 1–20 lb",
    },
    {
      carrier: "Old Dominion",
      service: "LTL Standard",
      zone: "",
      originPrefix: "282",
      destPrefix: "303",
      weightMin: 200,
      weightMax: 2000,
      targetRate: 185,
      label: "User target: Charlotte to Atlanta LTL",
    },
  ]);
  await replaceBenchmarks(queen.id, [
    {
      carrier: "FedEx",
      service: "Home Delivery",
      zone: "4",
      originPrefix: "282",
      destPrefix: "",
      weightMin: 1,
      weightMax: 15,
      targetRate: 14.25,
      label: "User target: FedEx Home Delivery zone 4",
    },
  ]);

  for (const period of ["2026-10", "2026-11"]) {
    await importGrouped(piedmont.id, period, piedmontShipments(period));
    await importGrouped(queen.id, period, queenShipments(period));
    await runAndStoreAudit(piedmont.id, period);
    await runAndStoreAudit(queen.id, period);
  }
}

async function importGrouped(clientId: string, period: string, shipments: SeedShipment[]) {
  const carriers = [...new Set(shipments.map((shipment) => shipment.carrier))];
  for (const carrier of carriers) {
    await replaceImport({
      clientId,
      carrier,
      period,
      filename: `sample-${carrier.toLowerCase().replace(/\s+/g, "-")}-${period}.csv`,
      shipments: shipments.filter((shipment) => shipment.carrier === carrier),
    });
  }
}

function money(base: number, discountPct: number, fuelPct: number, extras: number) {
  const discount = round2(base * (discountPct / 100));
  const net = round2(base - discount);
  const fuel = round2(net * (fuelPct / 100));
  return { discount, fuel, total: round2(net + fuel + extras) };
}

function parcel(partial: Partial<SeedShipment> & Pick<SeedShipment, "carrier" | "trackingOrPro" | "service">): SeedShipment {
  return {
    shipDate: "2026-11-04",
    deliveryDate: "2026-11-07",
    promisedDate: null,
    originZip: "28202",
    destZip: "30301",
    zone: "4",
    weightActual: 8,
    weightBilled: 8,
    lengthIn: 12,
    widthIn: 10,
    heightIn: 8,
    freightClass: null,
    baseCharge: 32,
    discountAmount: 12,
    fuelCharge: 3,
    totalCharge: 23,
    guaranteed: false,
    residential: false,
    charges: [],
    ...partial,
  };
}

function piedmontShipments(period: string): SeedShipment[] {
  const day = period === "2026-10" ? "10" : "11";
  const scale = period === "2026-10" ? 0.92 : 1;
  const rows: SeedShipment[] = [];
  for (let i = 1; i <= 14; i++) {
    const base = round2((28 + i) * scale);
    const priced = money(base, 42, 14.5, 0);
    const shipDate = `2026-${day}-${String(3 + (i % 20)).padStart(2, "0")}`;
    rows.push(
      parcel({
        carrier: "UPS",
        trackingOrPro: `1ZSAMPLEP${day}${String(i).padStart(4, "0")}`,
        service: "Ground",
        shipDate,
        deliveryDate: addDays(shipDate, 3),
        destZip: i % 2 === 0 ? "10001" : "60601",
        zone: i % 2 === 0 ? "5" : "6",
        weightActual: 6 + (i % 5),
        weightBilled: 6 + (i % 5),
        baseCharge: base,
        discountAmount: priced.discount,
        fuelCharge: priced.fuel,
        totalCharge: priced.total,
      }),
    );
  }

  const dup = money(46, 42, 14.5, 0);
  const dupRow = parcel({
    carrier: "UPS",
    trackingOrPro: `1ZSAMPLDUP${day}`,
    service: "Ground",
    shipDate: `2026-${day}-08`,
    baseCharge: 46,
    discountAmount: dup.discount,
    fuelCharge: dup.fuel,
    totalCharge: dup.total,
  });
  rows.push(dupRow, { ...dupRow, shipDate: `2026-${day}-18` });

  rows.push(
    parcel({
      carrier: "UPS",
      trackingOrPro: `1ZSAMPLRES${day}`,
      service: "Ground",
      shipDate: `2026-${day}-09`,
      residential: true,
      charges: [{ code: "residential", description: "Residential", amount: 6.4 }],
      baseCharge: 34,
      discountAmount: 14.28,
      fuelCharge: 2.86,
      totalCharge: 28.98,
    }),
  );
  rows.push(
    parcel({
      carrier: "UPS",
      trackingOrPro: `1ZSAMPLSAT${day}`,
      service: "Ground",
      shipDate: `2026-${day}-10`,
      charges: [{ code: "saturday_delivery", description: "Saturday delivery", amount: 16 }],
      baseCharge: 36,
      discountAmount: 15.12,
      fuelCharge: 3.03,
      totalCharge: 39.91,
    }),
  );
  rows.push(
    parcel({
      carrier: "UPS",
      trackingOrPro: `1ZSAMPLDIM${day}`,
      service: "Ground",
      shipDate: `2026-${day}-11`,
      weightActual: 11,
      weightBilled: 48,
      lengthIn: 18,
      widthIn: 16,
      heightIn: 14,
      baseCharge: 92,
      discountAmount: 38.64,
      fuelCharge: 7.74,
      totalCharge: 61.1,
    }),
  );
  rows.push(
    parcel({
      carrier: "UPS",
      trackingOrPro: `1ZSAMPLFUL${day}`,
      service: "Ground",
      shipDate: `2026-${day}-12`,
      baseCharge: 50,
      discountAmount: 21,
      fuelCharge: 8.7,
      totalCharge: 37.7,
    }),
  );
  rows.push(
    parcel({
      carrier: "UPS",
      trackingOrPro: `1ZSAMPLDSC${day}`,
      service: "Ground",
      shipDate: `2026-${day}-13`,
      baseCharge: 80,
      discountAmount: 8,
      fuelCharge: 10.44,
      totalCharge: 82.44,
    }),
  );
  rows.push(
    parcel({
      carrier: "UPS",
      trackingOrPro: `1ZSAMPLNDA${day}`,
      service: "Next Day Air",
      guaranteed: true,
      shipDate: `2026-${day}-14`,
      promisedDate: `2026-${day}-15`,
      deliveryDate: `2026-${day}-17`,
      baseCharge: 120,
      discountAmount: 66,
      fuelCharge: 7.83,
      totalCharge: 61.83,
    }),
  );
  rows.push(
    parcel({
      carrier: "UPS",
      trackingOrPro: `1ZSAMPLBNC${day}`,
      service: "Ground",
      shipDate: `2026-${day}-16`,
      zone: "5",
      destZip: "19103",
      weightActual: 12,
      weightBilled: 12,
      baseCharge: 44,
      discountAmount: 18.48,
      fuelCharge: 3.7,
      totalCharge: 29.22,
    }),
  );

  const ltlNet = round2(520 * 0.26);
  rows.push({
    carrier: "Old Dominion",
    trackingOrPro: `ODSAMPLE${day}01`,
    shipDate: `2026-${day}-06`,
    deliveryDate: `2026-${day}-09`,
    promisedDate: null,
    originZip: "28208",
    destZip: "30336",
    zone: null,
    service: "LTL Standard",
    weightActual: 860,
    weightBilled: 860,
    lengthIn: null,
    widthIn: null,
    heightIn: null,
    freightClass: 70,
    baseCharge: 520,
    discountAmount: 384.8,
    fuelCharge: round2(ltlNet * 0.26),
    totalCharge: round2(ltlNet + ltlNet * 0.26 + 42),
    guaranteed: false,
    residential: false,
    charges: [{ code: "liftgate", description: "Liftgate", amount: 42 }],
  });
  rows.push({
    carrier: "Old Dominion",
    trackingOrPro: `ODSAMPLE${day}02`,
    shipDate: `2026-${day}-07`,
    deliveryDate: `2026-${day}-10`,
    promisedDate: null,
    originZip: "28208",
    destZip: "30336",
    zone: null,
    service: "LTL Standard",
    weightActual: 910,
    weightBilled: 910,
    lengthIn: null,
    widthIn: null,
    heightIn: null,
    freightClass: 125,
    baseCharge: 610,
    discountAmount: 451.4,
    fuelCharge: 41.24,
    totalCharge: 257.84,
    guaranteed: false,
    residential: false,
    charges: [{ code: "liftgate", description: "Liftgate", amount: 58 }],
  });
  rows.push({
    carrier: "Old Dominion",
    trackingOrPro: `ODSAMPLE${day}03`,
    shipDate: `2026-${day}-12`,
    deliveryDate: `2026-${day}-15`,
    promisedDate: null,
    originZip: "28208",
    destZip: "27601",
    zone: null,
    service: "LTL Standard",
    weightActual: 640,
    weightBilled: 640,
    lengthIn: null,
    widthIn: null,
    heightIn: null,
    freightClass: 70,
    baseCharge: 410,
    discountAmount: 303.4,
    fuelCharge: 38.38,
    totalCharge: 144.98,
    guaranteed: false,
    residential: false,
    charges: [],
  });
  return withSensibleDates(rows);
}

function queenShipments(period: string): SeedShipment[] {
  const day = period === "2026-10" ? "10" : "11";
  const scale = period === "2026-10" ? 1.08 : 1;
  const rows: SeedShipment[] = [];
  for (let i = 1; i <= 12; i++) {
    const base = round2((24 + i) * scale);
    const priced = money(base, 36, 15, 4.95);
    const shipDate = `2026-${day}-${String(2 + (i % 18)).padStart(2, "0")}`;
    rows.push(
      parcel({
        carrier: "FedEx",
        trackingOrPro: `7489SAMPLE${day}${String(i).padStart(4, "0")}`,
        service: "Home Delivery",
        shipDate,
        deliveryDate: addDays(shipDate, 2),
        destZip: "28210",
        zone: "4",
        residential: true,
        charges: [{ code: "residential", description: "Residential", amount: 4.95 }],
        baseCharge: base,
        discountAmount: priced.discount,
        fuelCharge: priced.fuel,
        totalCharge: priced.total,
      }),
    );
  }
  rows.push(
    parcel({
      carrier: "FedEx",
      trackingOrPro: `7489SAMPDUP${day}`,
      service: "Ground",
      shipDate: `2026-${day}-05`,
      baseCharge: 30,
      discountAmount: 11.4,
      fuelCharge: 2.79,
      totalCharge: 21.39,
    }),
    parcel({
      carrier: "FedEx",
      trackingOrPro: `7489SAMPDUP${day}`,
      service: "Ground",
      shipDate: `2026-${day}-19`,
      baseCharge: 30,
      discountAmount: 11.4,
      fuelCharge: 2.79,
      totalCharge: 21.39,
    }),
  );
  rows.push(
    parcel({
      carrier: "FedEx",
      trackingOrPro: `7489SAMPADR${day}`,
      service: "Home Delivery",
      shipDate: `2026-${day}-08`,
      charges: [{ code: "address_correction", description: "Address correction", amount: 22.5 }],
      baseCharge: 28,
      discountAmount: 10.08,
      fuelCharge: 2.69,
      totalCharge: 43.11,
    }),
  );
  rows.push(
    parcel({
      carrier: "FedEx",
      trackingOrPro: `7489SAMPDIM${day}`,
      service: "Ground",
      shipDate: `2026-${day}-09`,
      weightActual: 9,
      weightBilled: 40,
      lengthIn: 22,
      widthIn: 14,
      heightIn: 12,
      baseCharge: 70,
      discountAmount: 26.6,
      fuelCharge: 6.51,
      totalCharge: 49.91,
    }),
  );
  rows.push(
    parcel({
      carrier: "FedEx",
      trackingOrPro: `7489SAMPFUL${day}`,
      service: "Ground",
      shipDate: `2026-${day}-11`,
      baseCharge: 44,
      discountAmount: 16.72,
      fuelCharge: 7.1,
      totalCharge: 34.38,
    }),
  );
  rows.push(
    parcel({
      carrier: "FedEx",
      trackingOrPro: `7489SAMPDSC${day}`,
      service: "Ground",
      shipDate: `2026-${day}-12`,
      baseCharge: 60,
      discountAmount: 6,
      fuelCharge: 8.1,
      totalCharge: 62.1,
    }),
  );
  rows.push(
    parcel({
      carrier: "FedEx",
      trackingOrPro: `7489SAMP2DY${day}`,
      service: "2Day",
      guaranteed: true,
      shipDate: `2026-${day}-13`,
      promisedDate: `2026-${day}-15`,
      deliveryDate: `2026-${day}-18`,
      baseCharge: 64,
      discountAmount: 30.72,
      fuelCharge: 4.99,
      totalCharge: 38.27,
    }),
  );
  rows.push(
    parcel({
      carrier: "FedEx",
      trackingOrPro: `7489SAMPBNC${day}`,
      service: "Home Delivery",
      shipDate: `2026-${day}-15`,
      zone: "4",
      weightActual: 7,
      weightBilled: 7,
      baseCharge: 36,
      discountAmount: 12.96,
      fuelCharge: 3.46,
      totalCharge: 26.5,
      charges: [{ code: "residential", description: "Residential", amount: 4.95 }],
    }),
  );
  rows.push({
    carrier: "Estes",
    trackingOrPro: `EXSAMPLE${day}01`,
    shipDate: `2026-${day}-04`,
    deliveryDate: `2026-${day}-08`,
    promisedDate: null,
    originZip: "28273",
    destZip: "29401",
    zone: null,
    service: "LTL Standard",
    weightActual: 720,
    weightBilled: 720,
    lengthIn: null,
    widthIn: null,
    heightIn: null,
    freightClass: 85,
    baseCharge: 480,
    discountAmount: 336,
    fuelCharge: 38.88,
    totalCharge: 182.88,
    guaranteed: false,
    residential: false,
    charges: [],
  });
  rows.push({
    carrier: "Estes",
    trackingOrPro: `EXSAMPLE${day}02`,
    shipDate: `2026-${day}-10`,
    deliveryDate: `2026-${day}-14`,
    promisedDate: null,
    originZip: "28273",
    destZip: "23219",
    zone: null,
    service: "LTL Standard",
    weightActual: 540,
    weightBilled: 540,
    lengthIn: null,
    widthIn: null,
    heightIn: null,
    freightClass: 150,
    baseCharge: 505,
    discountAmount: 353.5,
    fuelCharge: 40.91,
    totalCharge: 262.41,
    guaranteed: false,
    residential: false,
    charges: [{ code: "liftgate", description: "Liftgate", amount: 70 }],
  });
  return withSensibleDates(rows);
}

function withSensibleDates(rows: SeedShipment[]): SeedShipment[] {
  return rows.map((shipment) => {
    if (!shipment.shipDate || shipment.guaranteed) return shipment;
    if (shipment.deliveryDate && shipment.deliveryDate >= shipment.shipDate) return shipment;
    return { ...shipment, deliveryDate: addDays(shipment.shipDate, shipment.freightClass ? 4 : 3) };
  });
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function decemberSampleRows(client: "piedmont" | "queen", carrier: string): Record<string, string>[] {
  const source = client === "piedmont" ? piedmontShipments("2026-11") : queenShipments("2026-11");
  return source
    .filter((shipment) => shipment.carrier === carrier)
    .map((shipment, index) => toExportRow(client, carrier, shipment, index));
}

function toExportRow(
  client: "piedmont" | "queen",
  carrier: string,
  shipment: SeedShipment,
  index: number,
): Record<string, string> {
  const tracking = shipment.trackingOrPro.replace("SAMPLE", "DEC").replace(/11(\d*)$/, "12$1");
  if (carrier === "UPS") {
    return {
      "Tracking Number": tracking,
      "Pickup Date": shipment.shipDate?.replace("-11-", "-12-") ?? "2026-12-04",
      "Delivery Date": shipment.deliveryDate?.replace("-11-", "-12-") ?? "",
      "Promised Date": shipment.promisedDate?.replace("-11-", "-12-") ?? "",
      "Shipper Zip": shipment.originZip ?? "",
      "Receiver Zip": shipment.destZip ?? "",
      Zone: shipment.zone ?? "",
      "Service Type": shipment.service ?? "",
      "Actual Weight": String(shipment.weightActual ?? ""),
      "Billed Weight": String(shipment.weightBilled ?? ""),
      Length: String(shipment.lengthIn ?? ""),
      Width: String(shipment.widthIn ?? ""),
      Height: String(shipment.heightIn ?? ""),
      "Published Charge": String(shipment.baseCharge ?? ""),
      "Incentive Credit": String(shipment.discountAmount ?? ""),
      "Fuel Surcharge": String(shipment.fuelCharge ?? ""),
      "Residential Surcharge": chargeAmount(shipment, "residential"),
      "Address Correction": chargeAmount(shipment, "address_correction"),
      "Delivery Area Surcharge": chargeAmount(shipment, "delivery_area"),
      "Saturday Delivery": chargeAmount(shipment, "saturday_delivery"),
      "Net Amount": String(shipment.totalCharge),
    };
  }
  if (carrier === "FedEx") {
    return {
      "Tracking ID": tracking,
      "Ship Date": shipment.shipDate?.replace("-11-", "-12-") ?? "2026-12-04",
      "POD Delivery Date": shipment.deliveryDate?.replace("-11-", "-12-") ?? "",
      "Service Commit Date": shipment.promisedDate?.replace("-11-", "-12-") ?? "",
      "Recipient Zip": shipment.destZip ?? "",
      "Origin Zip": shipment.originZip ?? "",
      Zone: shipment.zone ?? "",
      "Service Description": shipment.service ?? "",
      "Actual Weight": String(shipment.weightActual ?? ""),
      "Rated Weight": String(shipment.weightBilled ?? ""),
      "Dim Length": String(shipment.lengthIn ?? ""),
      "Dim Width": String(shipment.widthIn ?? ""),
      "Dim Height": String(shipment.heightIn ?? ""),
      "Transportation Charge": String(shipment.baseCharge ?? ""),
      Discount: String(shipment.discountAmount ?? ""),
      "Fuel Surcharge": String(shipment.fuelCharge ?? ""),
      Residential: chargeAmount(shipment, "residential"),
      "Address Correction": chargeAmount(shipment, "address_correction"),
      "Net Charge": String(shipment.totalCharge),
    };
  }
  return {
    "PRO Number": tracking,
    "Ship Date": shipment.shipDate?.replace("-11-", "-12-") ?? "2026-12-04",
    "Delivered Date": shipment.deliveryDate?.replace("-11-", "-12-") ?? "",
    "Origin ZIP": shipment.originZip ?? "",
    "Dest ZIP": shipment.destZip ?? "",
    Service: shipment.service ?? "",
    "Billed Weight": String(shipment.weightBilled ?? ""),
    Class: String(shipment.freightClass ?? ""),
    "Freight Charge": String(shipment.baseCharge ?? ""),
    Discount: String(shipment.discountAmount ?? ""),
    Fuel: String(shipment.fuelCharge ?? ""),
    Liftgate: chargeAmount(shipment, "liftgate"),
    "Residential Delivery": chargeAmount(shipment, "residential"),
    Total: String(shipment.totalCharge),
    _row: String(index),
    _client: client,
  };
}

function chargeAmount(shipment: SeedShipment, code: string): string {
  const charge = shipment.charges.find((item) => item.code === code);
  return charge ? String(charge.amount) : "";
}
