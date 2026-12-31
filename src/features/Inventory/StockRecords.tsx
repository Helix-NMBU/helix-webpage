import { Link, useSearchParams } from "react-router-dom";
import { IconArrowLeft, IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import { Inventory } from "../Bom/stock/Inventory";
import { Testing } from "../Bom/testing/Testing";
import { useBomWorkspace } from "../Bom/useBomWorkspace";
import { BomSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";

export const recordTabs = [{ value: "stock", label: "Deliveries and serial numbers" }, { value: "testing", label: "Test history" }] as const;
export type RecordTab = typeof recordTabs[number]["value"];

/** What happened to the parts of this season's car: deliveries, serial numbers and test runs. */
export function StockRecords({ tab, back }: { tab: RecordTab; back: string }) {
  const { t } = useMemberLanguage();
  const { data, loading, refresh, onDenied } = useBomWorkspace();
  const [params, setParams] = useSearchParams();
  if (!data) return loading ? <BomSkeleton /> : <Button variant="outline" onClick={refresh}>{t("Try again")}</Button>;
  const build = data.builds.find(item => item.id === params.get("build")) ?? data.builds[0];
  const Records = tab === "stock" ? Inventory : Testing;
  return <div className="min-w-0 space-y-3">
    <div>
      <Link to={back} className="inline-flex items-center gap-1 rounded text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><IconArrowLeft className="size-4" aria-hidden="true" />{t("Inventory")}</Link>
      <div className="flex min-h-8 items-center gap-1.5">
        <h2 data-systems-heading="" tabIndex={-1} className="mr-auto text-base font-medium outline-none">{t(recordTabs.find(item => item.value === tab)!.label)}</h2>
        {data.builds.length > 1 && <SearchableSelect label={t("Car build · {season}", { season: data.season })} value={build.id} options={data.builds.map(item => ({ value: item.id, label: item.name }))}
          onChange={id => setParams(previous => { previous.set("build", id); return previous; })} placeholder={t("Choose…")} searchPlaceholder={t("Search…")} emptyLabel={t("No results found.")} className="min-h-8 w-auto max-w-80 py-1" />}
        <MemberIconButton label="Refresh parts" icon={IconRefresh} onClick={refresh} disabled={loading} />
      </div>
    </div>
    {build ? <Records key={build.id} bom={data} buildId={build.id} onDenied={onDenied} reloadBom={refresh} />
      : <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("This season has no car yet. Try again.")}</p>
        <Button type="button" size="sm" variant="outline" className="mt-3" onClick={refresh}>{t("Try again")}</Button></div>}
  </div>;
}
