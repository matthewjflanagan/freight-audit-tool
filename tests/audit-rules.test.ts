import { describe, expect, it } from "vitest";
import { runAudit } from "../src/lib/audit/engine";
import type { Benchmark, Contract, Shipment } from "../src/lib/audit/types";

function shipment(partial: Partial<Shipment> & Pick<Shipment, "id" | "trackingOrPro">): Shipment {
  return {
    carrier: "UPS",
    shipDate: "2026-11-03",
    deliveryDate: "2026-11-05",
    promisedDate: "2026-11-05",
    originZip: "28202",
    destZip: "10001",
    zone: "5",
    service: "Ground",
    weightActual: 10,
    weightBilled: 10,
    lengthIn: 10,
    widthIn: 8,
    heightIn: 6,
    freightClass: null,
    baseCharge: 40,
    discountAmount: 16,
    fuelCharge: 3.6,
    totalCharge: 27.6,
    guaranteed: false,
    residential: false,
    charges: [],
    ...partial,
  };
}

const ups: Contract = {
  carrier: "UPS",
  mode: "parcel",
  dimDivisor: 139,
  fuelBasis: "percent",
  contractedFuelPct: 15,
  fuelCapPct: null,
  fakClass: null,
  services: [{ service: "Ground", discountPct: 40, minimumCharge: 8 }],
  accessorials: [
    { code: "residential", label: "Residential", contractedPrice: 4.5, allowed: true },
    { code: "address_correction", label: "Address correction", contractedPrice: 18, allowed: true },
  ],
};

const odfl: Contract = {
  carrier: "Old Dominion",
  mode: "ltl",
  dimDivisor: null,
  fuelBasis: "cap",
  contractedFuelPct: null,
  fuelCapPct: 28,
  fakClass: 70,
  services: [{ service: "LTL Standard", discountPct: 72, minimumCharge: 95 }],
  accessorials: [{ code: "liftgate", label: "Liftgate", contractedPrice: 45, allowed: true }],
};

function audit(shipments: Shipment[], contracts: Record<string, Contract> = { UPS: ups }, benchmarks: Benchmark[] = []) {
  return runAudit({ shipments, contracts, benchmarks });
}

describe("duplicate billing", () => {
  it("flags a tracking number billed twice", () => {
    const result = audit([
      shipment({ id: "a", trackingOrPro: "1Z999", totalCharge: 30 }),
      shipment({ id: "b", trackingOrPro: "1Z999", shipDate: "2026-11-04", totalCharge: 30 }),
    ]);
    const finding = result.findings.find((item) => item.ruleId === "duplicate_billing");
    expect(finding?.impact).toBe(30);
    expect(finding?.savingsType).toBe("recoverable");
    expect(finding?.evidence.summary).toContain("1Z999");
  });

  it("flags a repeated accessorial on one shipment", () => {
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z100",
        charges: [
          { code: "residential", description: "Residential", amount: 4.5 },
          { code: "residential", description: "Residential", amount: 4.5 },
        ],
        totalCharge: 36.6,
      }),
    ]);
    expect(result.findings.some((item) => item.title.includes("Repeated Residential"))).toBe(true);
  });
});

describe("accessorials", () => {
  it("flags an accessorial that is not on the contract", () => {
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z200",
        charges: [{ code: "saturday_delivery", description: "Saturday delivery", amount: 16 }],
        totalCharge: 43.6,
      }),
    ]);
    const finding = result.findings.find((item) => item.ruleId === "accessorial_contract");
    expect(finding?.impact).toBe(16);
  });

  it("flags an accessorial billed above the contracted price", () => {
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z201",
        charges: [{ code: "residential", description: "Residential", amount: 6.25 }],
        totalCharge: 33.85,
      }),
    ]);
    const finding = result.findings.find((item) => item.ruleId === "accessorial_contract");
    expect(finding?.impact).toBe(1.75);
    expect(finding?.expectedAmount).toBe(4.5);
  });
});

describe("dimensional weight", () => {
  it("flags billed weight above the contracted DIM calculation", () => {
    // 20 x 16 x 16 / 139 = 36.83 -> 37 lb DIM; actual 12; billed 45
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z300",
        weightActual: 12,
        weightBilled: 45,
        lengthIn: 20,
        widthIn: 16,
        heightIn: 16,
        baseCharge: 90,
        discountAmount: 36,
        fuelCharge: 8.1,
        totalCharge: 62.1,
      }),
    ]);
    const finding = result.findings.find((item) => item.ruleId === "dim_weight");
    expect(finding).toBeTruthy();
    expect(finding?.evidence.fields.find((field) => field.label === "Correct billable weight")?.value).toBe("37");
    expect(finding!.impact).toBeGreaterThan(0);
  });

  it("does not flag when billed weight matches billable weight", () => {
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z301",
        weightActual: 12,
        weightBilled: 12,
        lengthIn: 10,
        widthIn: 8,
        heightIn: 6,
      }),
    ]);
    expect(result.findings.some((item) => item.ruleId === "dim_weight")).toBe(false);
  });
});

describe("fuel surcharge", () => {
  it("flags fuel above the contracted percent", () => {
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z400",
        baseCharge: 50,
        discountAmount: 20,
        fuelCharge: 9,
        totalCharge: 39,
      }),
    ]);
    const finding = result.findings.find((item) => item.ruleId === "fuel_surcharge");
    expect(finding).toBeTruthy();
    expect(finding!.impact).toBeCloseTo(4.5, 2);
  });
});

describe("discount", () => {
  it("flags a discount below the contracted percent", () => {
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z500",
        baseCharge: 100,
        discountAmount: 10,
        fuelCharge: 13.5,
        totalCharge: 103.5,
      }),
    ]);
    const finding = result.findings.find((item) => item.ruleId === "discount_shortfall");
    expect(finding?.impact).toBe(30);
  });
});

describe("freight class", () => {
  it("flags an LTL class above the contracted FAK", () => {
    const result = audit(
      [
        shipment({
          id: "a",
          carrier: "Old Dominion",
          trackingOrPro: "7788123",
          service: "LTL Standard",
          freightClass: 125,
          weightActual: 800,
          weightBilled: 800,
          lengthIn: null,
          widthIn: null,
          heightIn: null,
          baseCharge: 640,
          discountAmount: 460.8,
          fuelCharge: 50.18,
          totalCharge: 229.38,
        }),
      ],
      { "Old Dominion": odfl },
    );
    const finding = result.findings.find((item) => item.ruleId === "freight_class");
    expect(finding).toBeTruthy();
    expect(finding!.impact).toBeGreaterThan(0);
    expect(finding?.evidence.summary).toContain("FAK");
  });
});

describe("benchmark and near-list", () => {
  it("flags net transportation above a user-entered target", () => {
    const benchmarks: Benchmark[] = [
      {
        id: "b1",
        carrier: "UPS",
        service: "Ground",
        zone: "5",
        originPrefix: "282",
        destPrefix: "",
        weightMin: 1,
        weightMax: 20,
        targetRate: 18,
        label: "Charlotte Ground zone 5 target",
      },
    ];
    const result = audit(
      [
        shipment({
          id: "a",
          trackingOrPro: "1Z600",
          baseCharge: 40,
          discountAmount: 16,
          fuelCharge: 3.6,
          totalCharge: 27.6,
        }),
      ],
      { UPS: ups },
      benchmarks,
    );
    const finding = result.findings.find((item) => item.title.includes("benchmark"));
    expect(finding?.savingsType).toBe("go_forward");
    expect(finding?.impact).toBe(6);
    expect(finding?.evidence.summary).toContain("user-entered");
  });

  it("flags near-list pricing when no contract discount explains it", () => {
    const bare: Contract = { ...ups, services: [] };
    const result = audit(
      [
        shipment({
          id: "a",
          trackingOrPro: "1Z601",
          baseCharge: 40,
          discountAmount: 2,
          fuelCharge: 5.7,
          totalCharge: 43.7,
        }),
      ],
      { UPS: bare },
    );
    expect(result.findings.some((item) => item.title.includes("Near-list"))).toBe(true);
  });
});

describe("late delivery", () => {
  it("flags a guaranteed service delivered after the promised date", () => {
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z700",
        service: "Next Day Air",
        guaranteed: true,
        promisedDate: "2026-11-04",
        deliveryDate: "2026-11-06",
        baseCharge: 80,
        discountAmount: 32,
        fuelCharge: 7.2,
        totalCharge: 55.2,
      }),
    ]);
    const finding = result.findings.find((item) => item.ruleId === "late_delivery");
    expect(finding?.impact).toBe(48);
    expect(finding?.savingsType).toBe("recoverable");
  });

  it("does not flag an on-time delivery", () => {
    const result = audit([
      shipment({
        id: "a",
        trackingOrPro: "1Z701",
        service: "Next Day Air",
        guaranteed: true,
        promisedDate: "2026-11-04",
        deliveryDate: "2026-11-04",
      }),
    ]);
    expect(result.findings.some((item) => item.ruleId === "late_delivery")).toBe(false);
  });
});
