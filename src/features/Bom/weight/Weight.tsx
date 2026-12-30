import { useWeightText } from "./copy";
import { decimal, type Total } from "./rollup";
import type { BuildWeights } from "./useBuildWeights";

const grams = (value: bigint) => decimal(value) + " g";
const signed = (value: bigint) => (value > 0n ? "+" : "") + grams(value);

/** The current weight, whether it is only estimated, and how far it is from the target. */
export function WeightValue({ total }: { total: Total | undefined }) {
  const t = useWeightText();
  if (!total) return null;
  const { current, target, measured, leaves } = total;
  const details = [
    current !== null && measured < leaves && t("Estimated"),
    target !== null && (current === null ? t("Target") + " " + grams(target)
      : current !== target && t("{difference} from target", { difference: signed(current - target) })),
  ].filter(Boolean);
  return <>
    {current === null ? "–" : grams(current)}
    {details.length > 0 && <span className="block text-xs text-muted-foreground">{details.join(" · ")}</span>}
  </>;
}

/** One line for a heading. The parts below it show what is estimated. */
export function SubsystemWeight({ total }: { total: Total | undefined }) {
  return total && total.current !== null ? <span className="mr-3">{grams(total.current)}</span> : null;
}

export function BuildWeight({ weights: { total } }: { weights: BuildWeights }) {
  const t = useWeightText();
  if (!total) return null;
  const { current, target, measured, leaves } = total;
  const show = (value: bigint | null) => value === null ? t("Unknown") : grams(value);
  const values = [
    [current === null ? "Current" : measured < leaves ? "Estimated" : "Measured", show(current)],
    ["Target", show(target)],
    ["Variance", current === null || target === null ? t("Unknown") : signed(current - target)],
  ];
  return <section aria-label={t("Build weight")} className="flex flex-wrap items-baseline gap-x-5 gap-y-1 px-2 pb-1 text-sm tabular-nums">
    <h3 className="font-medium">{t("Build weight")}</h3>
    <dl className="flex flex-wrap gap-x-5 gap-y-1">{values.map(([label, value]) => <div key={label} className="flex gap-1.5">
      <dt className="text-muted-foreground">{t(label)}</dt><dd>{value}</dd>
    </div>)}</dl>
    <span className="text-muted-foreground">{t("{count} unmeasured", { count: leaves - measured })}</span>
  </section>;
}
