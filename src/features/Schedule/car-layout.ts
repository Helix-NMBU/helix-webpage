import { layoutNetwork } from "./network-layout";
import type { Schedule, ScheduledComponent } from "./schedule";

export const NODE = { width: 208, height: 56 } as const;
export const CAR = { width: 216, height: 112 } as const;
const GUTTER = 56, ROW = NODE.height + 12, LANE = 24, PAD = 20, TITLE = 44, SYSTEM = 28;
const CORNER = 10;

export type Point = readonly [x: number, y: number];
export interface CarNode { id: string; componentId: string; x: number; y: number }
export interface CarLink { from: string; /** Null when it leads to the finished car. */ to: string | null; points: Point[] }
export interface CarSystem { name: string; count: number; x: number; y: number; width: number; height: number }
export interface CarLayout {
  width: number;
  height: number;
  /** In reading order: components from the top, each with its steps from the left. A component has the id of its design. */
  nodes: CarNode[];
  links: CarLink[];
  systems: CarSystem[];
  car: { x: number; y: number };
}

/** What each step waits for on the canvas. The first steps of a component follow its design. */
export function carNetwork({ components, steps }: Pick<Schedule, "components" | "steps">): Map<string, string[]> {
  const componentOf = new Map(steps.map(step => [step.id, step.componentId]));
  return new Map([
    ...components.map(({ id }) => [id, []] as [string, string[]]),
    ...steps.map(({ id, componentId, waitsFor }) => {
      const before = waitsFor.filter(item => componentOf.has(item));
      return [id, before.some(item => componentOf.get(item) === componentId) ? before : [componentId, ...before]] as [string, string[]];
    }),
  ]);
}

/** Every activity that leads to one, and every activity that follows from it. */
export function chainOf(id: string, network: ReadonlyMap<string, string[]>): Set<string> {
  const after = new Map<string, string[]>();
  for (const [item, before] of network) for (const from of before) after.set(from, [...after.get(from) ?? [], item]);
  const found = new Set([id]);
  for (const next of [network, after]) {
    const seen = new Set([id]);
    for (const item of seen) for (const near of next.get(item) ?? []) seen.add(near);
    for (const item of seen) found.add(item);
  }
  return found;
}

const left = (column: number) => PAD + column * (NODE.width + GUTTER);
const right = (column: number) => left(column) + NODE.width;

/**
 * One lane for each component, grouped by vehicle system. All lanes share their columns and end in the car.
 * Links run between the boxes: inside a lane through its free places, and between lanes through the space that separates them.
 */
export function layoutCar(schedule: Pick<Schedule, "components" | "steps">): CarLayout {
  const network = carNetwork(schedule);
  const componentOf = new Map([...schedule.components.map(({ id }) => [id, id] as const), ...schedule.steps.map(step => [step.id, step.componentId] as const)]);
  const columns = new Map<string, number>();
  const column = (id: string): number => {
    const known = columns.get(id);
    if (known !== undefined) return known;
    const result = Math.max(-1, ...network.get(id)!.map(column)) + 1;
    columns.set(id, result);
    return result;
  };
  for (const id of network.keys()) column(id);
  const last = Math.max(0, ...columns.values());
  const awaited = new Set([...network.values()].flat());

  const systems = new Map<string, ScheduledComponent[]>();
  // By name, so a component stays where people last saw it.
  for (const component of [...schedule.components].sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)))
    systems.set(component.system, [...systems.get(component.system) ?? [], component]);

  const nodes: CarNode[] = [], groups: CarSystem[] = [];
  const middle = new Map<string, number>();
  const lanes = new Map<string, { top: number; bottom: number }>();
  const inside: { from: string; to: string | null; via: { column: number; y: number }[] }[] = [];
  let y = 0;
  for (const [name, components] of systems) {
    const top = y;
    y += TITLE;
    for (const component of components) {
      const ids = [component.id, ...schedule.steps.filter(step => step.componentId === component.id).map(step => step.id)];
      const own = new Set(ids);
      const ends = ids.filter(id => !awaited.has(id));
      const end = `${component.id}>car`;
      const { nodes: places, links, rows } = layoutNetwork([
        ...ids.map(id => ({ id, waitsFor: network.get(id)!.filter(before => own.has(before)) })),
        ...ends.length ? [{ id: end, waitsFor: ends }] : [],
      ], new Map([...ids.map(id => [id, columns.get(id)!] as const), [end, last + 1]]));
      const at = (row: number) => y + row * ROW + NODE.height / 2;
      for (const { id, column: place, row } of places) if (id !== end) {
        middle.set(id, at(row));
        nodes.push({ id, componentId: component.id, x: left(place), y: at(row) - NODE.height / 2 });
      }
      for (const { from, to, via } of links) inside.push({ from, to: to === end ? null : to, via: via.map(place => ({ column: place.column, y: at(place.row) })) });
      const bottom = y + rows * ROW - (ROW - NODE.height);
      lanes.set(component.id, { top: y, bottom });
      y = bottom + LANE;
    }
    y += PAD - LANE;
    groups.push({ name, count: components.length, x: 0, y: top, width: right(last) + PAD, height: y - top });
    y += SYSTEM;
  }
  const height = Math.max(y - SYSTEM, CAR.height);
  const car = { x: left(last + 1) + GUTTER, y: (height - CAR.height) / 2 };

  const links = inside.map(({ from, to, via }): CarLink => {
    const start = columns.get(from)!;
    let level = middle.get(from)!;
    const points: Point[] = [[right(start), level]];
    const turn = (x: number, next: number) => {
      if (next !== level) points.push([x, level], [x, next]);
      level = next;
    };
    for (const place of via) turn(left(place.column) - GUTTER / 2, place.y);
    // Everything that leads to the car joins one line beside it.
    if (to === null) turn(car.x - GUTTER, car.y + CAR.height / 2);
    else turn(left(columns.get(to)!) - GUTTER / 2, middle.get(to)!);
    points.push([to === null ? car.x : left(columns.get(to)!), level]);
    return { from, to, points };
  });
  for (const [to, before] of network) for (const from of before) {
    const source = componentOf.get(from)!, target = componentOf.get(to)!;
    if (source === target) continue;
    const start = middle.get(from)!, finish = middle.get(to)!, lane = lanes.get(target)!;
    // Beside the lines inside the lanes, so the two are easy to tell apart.
    const leave = right(columns.get(from)!) + GUTTER / 2 - 8, arrive = left(columns.get(to)!) - GUTTER / 2 - 8;
    const between = start < finish ? lane.top - LANE / 2 : lane.bottom + LANE / 2;
    links.push({ from, to, points: [
      [right(columns.get(from)!), start], [leave, start],
      ...leave === arrive ? [] : [[leave, between], [arrive, between]] as Point[],
      [arrive, finish], [left(columns.get(to)!), finish],
    ] });
  }
  return { width: car.x + CAR.width, height, nodes, links, systems: groups, car };
}

/** A line through the points with rounded corners. */
export function linePath(points: Point[]): string {
  let line = `M${points[0][0]} ${points[0][1]}`;
  for (let index = 1; index < points.length - 1; index++) {
    const [x, y] = points[index];
    const towards = ([otherX, otherY]: Point) => {
      const length = Math.hypot(otherX - x, otherY - y);
      const part = length ? Math.min(CORNER, length / 2) / length : 0;
      return `${x + (otherX - x) * part} ${y + (otherY - y) * part}`;
    };
    line += `L${towards(points[index - 1])}Q${x} ${y} ${towards(points[index + 1])}`;
  }
  const [x, y] = points[points.length - 1];
  return `${line}L${x} ${y}`;
}
