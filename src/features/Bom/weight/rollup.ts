import type { BuildSummary, PlacementNode } from "../build-summary";
import { BomError } from "../model";
import { weightKey, type Weight } from "./model";

export type MassUnit = "g" | "kg";

export function milligrams(value: string, unit: MassUnit): number | null {
  const digits = unit === "kg" ? 6 : 3;
  const input = value.trim();
  if (!input) return null;
  const match = /^(\d{1,16})(?:[.,](\d{1,6}))?$/.exec(input);
  if (match && (match[2]?.length ?? 0) <= digits) {
    const mg = Number(match[1] + (match[2] ?? "").padEnd(digits, "0"));
    if (Number.isSafeInteger(mg)) return mg;
  }
  throw new BomError("Enter a non-negative weight to the nearest milligram or leave the field blank.");
}

export function decimal(mg: number | bigint | null, unit: MassUnit = "g") {
  if (mg === null) return "";
  const digits = unit === "kg" ? 6 : 3;
  const text = mg.toString().replace(/^-/, "").padStart(digits + 1, "0");
  return (mg < 0 ? "-" : "") + text.slice(0, -digits) + ("." + text.slice(-digits)).replace(/0+$/, "").replace(/\.$/, "");
}

export type Total = {
  target: bigint | null;
  current: bigint | null;
  measured: number;
  leaves: number;
};

export function combine(parts: Total[]): Total {
  function sum(field: "current" | "target") {
    if (!parts.length) return null;
    let value = 0n;
    for (const part of parts) {
      const mass = part[field];
      if (mass === null) return null;
      value += mass;
    }
    return value;
  }
  return { current: sum("current"), target: sum("target"),
    measured: parts.reduce((count, item) => count + item.measured, 0),
    leaves: parts.reduce((count, item) => count + item.leaves, 0) };
}

export function rollup(summary: BuildSummary, records: Weight[]) {
  const byReference = new Map(records.map(row => [weightKey(row), row]));
  const rows = new Map<string, Total>();
  function visit(node: PlacementNode): { total: Total; measuredMg: bigint } {
    const mass = byReference.get(weightKey(node.placement));
    // quantity already includes every ancestor multiplier. Use integer mg even for large builds.
    const children = node.children.map(visit);
    const child = combine(children.map(item => item.total));
    const target = mass?.targetMg == null ? child.target : BigInt(mass.targetMg) * BigInt(node.quantity);
    const measured = mass?.measuredMg == null ? null : BigInt(mass.measuredMg) * BigInt(node.quantity);
    // Preserve the measured lower bound even when some descendants have no estimate.
    const measuredMg = measured ?? children.reduce((sum, item) => sum + item.measuredMg, 0n);
    const estimate = target !== null && target >= measuredMg ? target : null;
    const leaves = child.leaves || 1;
    const total = { target, current: measured ?? child.current ?? estimate,
      measured: measured !== null ? leaves : child.measured, leaves };
    rows.set(node.placement.id, total);
    return { total, measuredMg };
  }

  const branches = [...summary.systems.values()].flatMap(system =>
    [...system.branches.values()].map(branch => ({
      ...branch, total: combine(branch.roots.map(root => visit(root).total)),
    })));
  return { total: combine(branches.map(item => item.total)), branches, rows, byReference };
}
