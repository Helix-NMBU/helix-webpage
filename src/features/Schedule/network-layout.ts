export interface Place { column: number; row: number }
export interface NetworkLayout {
  columns: number;
  rows: number;
  /** In reading order: by column, then from the top. */
  nodes: ({ id: string } & Place)[];
  /** `via` holds the free places a longer link passes, so it never crosses a box. */
  links: { from: string; to: string; via: Place[] }[];
}

/**
 * Places steps from left to right, each one after everything it waits for. The steps must not form a circle.
 * `first` moves a step further right, for a network that shares its columns with others.
 */
export function layoutNetwork(steps: { id: string; waitsFor: string[] }[], first?: ReadonlyMap<string, number>): NetworkLayout {
  const byId = new Map(steps.map(step => [step.id, step]));
  const depth = new Map<string, number>();
  const column = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    const result = Math.max((first?.get(id) ?? 0) - 1, ...byId.get(id)!.waitsFor.filter(before => byId.has(before)).map(column)) + 1;
    depth.set(id, result);
    return result;
  };
  // A link that skips columns gets a place in each of them.
  const slots: { id: string; before: string[] }[][] = [];
  const add = (index: number, slot: { id: string; before: string[] }) => { (slots[index] ??= []).push(slot); };
  const links: { from: string; to: string; passes: string[] }[] = [];
  for (const { id, waitsFor } of steps) {
    const before = waitsFor.filter(from => byId.has(from)).map(from => {
      const passes: string[] = [];
      let last = from;
      for (let index = column(from) + 1; index < column(id); index++) {
        const pass = `${from}>${id}@${index}`;
        add(index, { id: pass, before: [last] });
        passes.push(pass);
        last = pass;
      }
      links.push({ from, to: id, passes });
      return last;
    });
    add(column(id), { id, before });
  }
  const rows = Math.max(0, ...Array.from(slots, slot => slot?.length ?? 0));
  const places = new Map<string, Place>();
  slots.forEach((slot, index) => {
    // Next to what it waits for, which keeps links short and mostly uncrossed.
    const level = ({ before }: { before: string[] }) => before.length ? before.reduce((sum, id) => sum + places.get(id)!.row, 0) / before.length : 0;
    const top = (rows - slot.length) / 2;
    [...slot].sort((a, b) => level(a) - level(b)).forEach(({ id }, row) => places.set(id, { column: index, row: top + row }));
  });
  return {
    columns: slots.length, rows,
    nodes: steps.map(({ id }) => ({ id, ...places.get(id)! })).sort((a, b) => a.column - b.column || a.row - b.row),
    links: links.map(({ from, to, passes }) => ({ from, to, via: passes.map(id => places.get(id)!) })),
  };
}
