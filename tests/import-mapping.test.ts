import { describe, expect, it } from "vitest";
import { parseCsv } from "../src/lib/import/parse";
import { normalizeRows } from "../src/lib/import/normalize";
import { suggestMapping } from "../src/lib/import/schema";

describe("column mapping", () => {
  it("suggests canonical fields and accessorials from carrier-style headers", () => {
    const csv = [
      "Tracking Number,Pickup Date,Receiver Zip,Service Type,Billed Weight,Published Charge,Incentive Credit,Fuel Surcharge,Residential Surcharge,Net Amount",
      "1ZTEST,11/03/2026,10001,Ground,12,40.00,16.00,3.60,5.10,32.70",
    ].join("\n");
    const table = parseCsv(csv);
    const mapping = suggestMapping(table.headers);
    expect(mapping.fields.trackingOrPro).toBe("Tracking Number");
    expect(mapping.fields.shipDate).toBe("Pickup Date");
    expect(mapping.fields.destZip).toBe("Receiver Zip");
    expect(mapping.fields.totalCharge).toBe("Net Amount");
    expect(mapping.accessorials.some((item) => item.code === "residential")).toBe(true);

    const normalized = normalizeRows(table.rows, mapping);
    expect(normalized.errors).toEqual([]);
    expect(normalized.shipments[0].trackingOrPro).toBe("1ZTEST");
    expect(normalized.shipments[0].shipDate).toBe("2026-11-03");
    expect(normalized.shipments[0].charges[0].amount).toBe(5.1);
  });
});
