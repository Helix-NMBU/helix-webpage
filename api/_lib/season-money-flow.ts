import { presentSeasonMoneyFlow, type MoneyFlowRow } from "../../src/features/ProjectManagement/season-money-flow.js";
import type { CvDatabase } from "./member-cv-service.js";
import type { SeasonMoneyFlow } from "../../src/features/ProjectManagement/season-financials-types.js";

export { presentSeasonMoneyFlow, type MoneyFlowRow };
export const seasonMoneyFlowSql = `
      with season as (select id, end_date from finance.seasons where code=$1),
      agreed as (
        select coalesce(sum(c.amount_ore), 0)::text as amount_ore
        from partner_deals.contributions c
        join season s on s.id=c.season_id
        join partner_deals.deals d on d.id=c.deal_id
        where d.stage='won' and d.cancelled_at is null and c.kind='cash'
          and c.retired_at is null and c.pending_change_id is null
      ),
      events as (
        select to_char(f.received_date, 'YYYY-MM') as month, 'in' as direction, f.amount_ore
        from finance.funding f join season s on s.id=f.season_id
        where f.status='received'
        union all
        select to_char(r.received_on, 'YYYY-MM'), 'in', r.amount_ore
        from finance.income_receipts r join season s on s.id=r.season_id
        where r.voided_at is null
        union all
        select to_char(p.purchase_date, 'YYYY-MM'), 'out', l.amount_ore
        from finance.purchases p join season s on s.id=p.season_id
        join finance.purchase_lines l on l.purchase_id=p.id
        where p.status='registered'
      )
      select extract(year from s.end_date)::integer as end_year, a.amount_ore as agreed_ore,
        e.month, e.direction, sum(e.amount_ore)::text as amount_ore
      from season s cross join agreed a left join events e on true
      group by s.end_date, a.amount_ore, e.month, e.direction`;

/** Aggregate only, never returns funding sources or individual purchase details. */
export async function loadSeasonMoneyFlow(db: CvDatabase, seasonCode: string | null): Promise<SeasonMoneyFlow> {
  if (!seasonCode) return { status: "no-season" };
  try {
    const { rows } = await db.query<MoneyFlowRow>(seasonMoneyFlowSql, [seasonCode]);
    return presentSeasonMoneyFlow(rows);
  } catch {
    return { status: "unavailable" };
  }
}
