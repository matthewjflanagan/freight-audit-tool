import type { AuditRule } from "../types";
import { accessorialRule } from "./accessorial";
import { benchmarkRule } from "./benchmark";
import { dimRule } from "./dim";
import { discountRule } from "./discount";
import { duplicateRule } from "./duplicate";
import { freightClassRule } from "./freight-class";
import { fuelRule } from "./fuel";
import { lateDeliveryRule } from "./late-delivery";

/** Register a new rule by adding it to this list. Duplicate billing runs first. */
export const RULES: AuditRule[] = [
  duplicateRule,
  accessorialRule,
  dimRule,
  fuelRule,
  discountRule,
  freightClassRule,
  benchmarkRule,
  lateDeliveryRule,
];
