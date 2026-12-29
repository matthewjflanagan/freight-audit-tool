export const CANONICAL_FIELDS = [
  { key: "trackingOrPro", label: "Tracking / PRO #" },
  { key: "shipDate", label: "Ship date" },
  { key: "deliveryDate", label: "Delivery date" },
  { key: "promisedDate", label: "Promised / guaranteed date" },
  { key: "originZip", label: "Origin ZIP" },
  { key: "destZip", label: "Destination ZIP" },
  { key: "zone", label: "Zone" },
  { key: "service", label: "Service" },
  { key: "weightActual", label: "Actual weight" },
  { key: "weightBilled", label: "Billed weight" },
  { key: "lengthIn", label: "Length (in)" },
  { key: "widthIn", label: "Width (in)" },
  { key: "heightIn", label: "Height (in)" },
  { key: "freightClass", label: "Freight class" },
  { key: "baseCharge", label: "Base / published charge" },
  { key: "discountAmount", label: "Discount amount" },
  { key: "fuelCharge", label: "Fuel surcharge" },
  { key: "totalCharge", label: "Total charge" },
  { key: "guaranteed", label: "Guaranteed service flag" },
  { key: "residential", label: "Residential flag" },
] as const;

export type CanonicalField = (typeof CANONICAL_FIELDS)[number]["key"];

export type ColumnMapping = {
  fields: Partial<Record<CanonicalField, string>>;
  accessorials: { column: string; code: string; label: string }[];
};

export const ACCESSORIAL_SYNONYMS: { code: string; label: string; patterns: string[] }[] = [
  { code: "residential", label: "Residential", patterns: ["residential"] },
  { code: "address_correction", label: "Address correction", patterns: ["address correction", "address corr"] },
  { code: "delivery_area", label: "Delivery area surcharge", patterns: ["delivery area", "das"] },
  { code: "liftgate", label: "Liftgate", patterns: ["liftgate", "lift gate"] },
  { code: "inside_delivery", label: "Inside delivery", patterns: ["inside delivery"] },
  { code: "limited_access", label: "Limited access", patterns: ["limited access"] },
  { code: "notify", label: "Notify / appointment", patterns: ["notify", "appointment", "call before"] },
  { code: "saturday_delivery", label: "Saturday delivery", patterns: ["saturday"] },
  { code: "additional_handling", label: "Additional handling", patterns: ["additional handling", "addl handling"] },
];

const FIELD_SYNONYMS: Record<CanonicalField, string[]> = {
  trackingOrPro: ["tracking", "tracking number", "tracking no", "pro", "pro number", "pro #", "air waybill"],
  shipDate: ["ship date", "pickup date", "shipment date", "transaction date"],
  deliveryDate: ["delivery date", "delivered date", "pod date", "actual delivery"],
  promisedDate: ["promised date", "guaranteed date", "commit date", "scheduled delivery"],
  originZip: ["origin zip", "shipper zip", "from zip", "orig zip", "sender zip"],
  destZip: ["dest zip", "destination zip", "receiver zip", "consignee zip", "to zip", "ship to zip"],
  zone: ["zone"],
  service: ["service", "service type", "service level", "product"],
  weightActual: ["actual weight", "scale weight", "weight actual"],
  weightBilled: ["billed weight", "billable weight", "rated weight", "weight billed", "weight"],
  lengthIn: ["length", "dim length", "package length"],
  widthIn: ["width", "dim width", "package width"],
  heightIn: ["height", "dim height", "package height"],
  freightClass: ["class", "freight class", "nmfc class", "rated class"],
  baseCharge: ["base charge", "published charge", "freight charge", "transportation charge", "gross charge"],
  discountAmount: ["discount", "discount amount", "incentive", "incentive credit"],
  fuelCharge: ["fuel", "fuel surcharge", "fsc"],
  totalCharge: ["total", "total charge", "net amount", "invoice amount", "net charge", "amount due"],
  guaranteed: ["guaranteed", "guarantee"],
  residential: ["residential flag", "resi flag"],
};

function norm(header: string): string {
  return header.trim().toLowerCase().replace(/[_/]+/g, " ").replace(/\s+/g, " ");
}

export function suggestMapping(headers: string[]): ColumnMapping {
  const fields: ColumnMapping["fields"] = {};
  const used = new Set<string>();
  for (const field of CANONICAL_FIELDS) {
    const synonyms = FIELD_SYNONYMS[field.key];
    const match = headers.find((header) => {
      if (used.has(header)) return false;
      const n = norm(header);
      return synonyms.some((syn) => n === syn || n.includes(syn));
    });
    if (match) {
      fields[field.key] = match;
      used.add(match);
    }
  }

  const accessorials: ColumnMapping["accessorials"] = [];
  for (const header of headers) {
    if (used.has(header)) continue;
    const n = norm(header);
    const hit = ACCESSORIAL_SYNONYMS.find((item) => item.patterns.some((pattern) => n.includes(pattern)));
    if (hit) {
      accessorials.push({ column: header, code: hit.code, label: hit.label });
      used.add(header);
    }
  }

  return { fields, accessorials };
}
