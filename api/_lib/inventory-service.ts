import { currentItem, InventoryInputError, parseInventoryChange, type Inventory, type InventoryChange, type ItemFields } from "../../src/features/Inventory/inventory.js";
import type { BomDependencies } from "./bom-service.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";

async function read(db: CvDatabase, actor: WorkspaceIdentity): Promise<Inventory> {
  const { rows: [inventory] } = await db.query<Inventory>(`
    select project_management.current_season() as season,a.level='edit' as "canEdit",coalesce((
      select jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'name',i.name,'details',i.details,'quantity',i.quantity,'unit',i.unit,'location',i.location,
        'season',i.season_code,'revision',i.revision,'fitted',i.fitted,'updatedBy',m.full_name,'updatedAt',i.updated_at) order by lower(i.name),lower(i.details),i.id)
      from (
        select id,kind,name,details,trim_scale(quantity) as quantity,unit,location,season_code,revision,0 as fitted,updated_by,updated_at from project_management.inventory_items where not removed
        union all
        select s.id,'part',s.name,s.details,s.quantity,s.unit,s.location,s.season_code,0,s.fitted,null,null from project_management.inventory_stock s
          where s.quantity>0 and not exists(select 1 from project_management.inventory_items i where i.id=s.id)
      ) i left join identity.members m on m.id=i.updated_by),'[]') as items
    from (select project_management.inventory_access($1::uuid,$2,$3) as level) a where a.level is not null`, [actor.userId, actor.googleSub, actor.email]);
  if (!inventory) throw new MemberCvError(403, "Current season membership is required.");
  return inventory;
}

async function save(db: CvDatabase, actor: WorkspaceIdentity, change: InventoryChange) {
  // One change at a time, together with changes to memberships and the stock it reads.
  await db.query("select pg_advisory_xact_lock(72704,12)");
  const inventory = await read(db, actor);
  if (!inventory.canEdit) throw new MemberCvError(403, "You can only read the inventory.");
  const write = (items: (ItemFields & { id: string })[], removed = false) => db.query(`insert into project_management.inventory_items(id,kind,name,details,quantity,unit,location,season_code,removed,updated_by)
    select r.id,r.kind,r.name,r.details,r.quantity,r.unit,r.location,r.season,$2,$3 from jsonb_to_recordset($1::jsonb) as r(id uuid,kind text,name text,details text,quantity numeric,unit text,location text,season text)
    on conflict(id) do update set kind=excluded.kind,name=excluded.name,details=excluded.details,quantity=excluded.quantity,unit=excluded.unit,location=excluded.location,season_code=excluded.season_code,
      removed=excluded.removed,updated_by=excluded.updated_by,updated_at=clock_timestamp(),revision=inventory_items.revision+1`, [JSON.stringify(items), removed, actor.userId]);
  if (change.action === "addItems") {
    // A repeated request adds nothing.
    const { rows } = await db.query<{ id: string }>(`select id from project_management.inventory_items where id=any($1::uuid[])
      union select id from project_management.bom_stock_movements where id=any($1::uuid[])`, [change.items.map(item => item.id)]);
    const known = new Set(rows.map(row => row.id));
    const added = change.items.filter(item => !known.has(item.id));
    if (added.length) await write(added);
    return;
  }
  const item = currentItem(inventory, change);
  if (typeof item === "string") throw new MemberCvError(409, item);
  await write([{ ...change.action === "saveItem" ? change.fields : item, id: item.id }], change.action === "removeItem");
}

/** Reads everything Helix owns, after saving one change when a body is given. */
export function createInventoryService(deps: BomDependencies) {
  return async (token: string, body?: unknown): Promise<Inventory> => {
    const actor = await deps.authenticate(token);
    try {
      const change = body === undefined ? undefined : parseInventoryChange(body);
      return await deps.transaction(async db => {
        if (change) await save(db, actor, change);
        return read(db, actor);
      });
    } catch (error) {
      if (error instanceof InventoryInputError) throw new MemberCvError(400, error.message);
      throw error;
    }
  };
}
