import { layoutNetwork } from "./network-layout";
import { STAGES, stageOf, type Schedule, type ScheduledComponent, type Stage, type Step } from "./schedule";

export const NODE = { width: 208, height: 56 } as const;
export const CAR = { width: 216, height: 112 } as const;
const GUTTER = 56, ROW = NODE.height + 12, LANE = 36, PAD = 20, TITLE = 48, SYSTEM = 28, FRAME = 10;
const CORNER = 10;

export type Point = readonly [x: number, y: number];
export interface CarNode { id: string; kind: "component" | "stage" | "step"; componentId: string; x: number; y: number }
export interface CarLink { from: string; /** Null when it leads to the finished car. */ to: string | null; points: Point[] }
export interface CarSystem { name: string; count: number; x: number; y: number; width: number; height: number }
/** Holds a stage and its steps together while it is open. */
export interface CarFrame { stageId: string; x: number; y: number; width: number; height: number }
export interface CarLayout {
  width: number;
  height: number;
  /** In reading order: each component, its stages from the left, and then the steps of the open ones. */
  nodes: CarNode[];
  links: CarLink[];
  frames: CarFrame[];
  systems: CarSystem[];
  car: { x: number; y: number };
}
type Car = Pick<Schedule, "components" | "steps">;

export const stageId = (componentId: string, stage: Stage) => `${componentId}:${stage}`;
/** The stages of a component that have work in them. There is always a design. */
export const stagesOf = (steps: Pick<Step, "type" | "status">[]) => STAGES.filter(stage => stage === "design" || steps.some(step => stageOf(step) === stage && step.status !== "cancelled"));
function stepsByComponent({ components, steps }: Car): Map<string, Step[]> {
  const own = new Map(components.map(({ id }) => [id, [] as Step[]]));
  for (const step of steps) own.get(step.componentId)?.push(step);
  return own;
}

/** Everything that leads to one activity, and everything that follows from it. */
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
/** The components, stages and steps that belong together with the selected one. */
export function carChain(id: string, car: Car): Set<string> {
  const steps = new Map(car.steps.map(step => [step.id, step]));
  const place = (step: Step) => stageId(step.componentId, stageOf(step));
  if (steps.has(id)) {
    const chain = chainOf(id, new Map(car.steps.map(step => [step.id, step.waitsFor])));
    return new Set([...chain].flatMap(item => { const step = steps.get(item); return step ? [item, place(step), step.componentId] : []; }));
  }
  const network = new Map<string, string[]>();
  for (const [componentId, own] of stepsByComponent(car)) {
    network.set(componentId, []);
    stagesOf(own).reduce((before, stage) => { const next = stageId(componentId, stage); network.set(next, [before]); return next; }, componentId);
  }
  for (const step of car.steps) for (const from of step.waitsFor) {
    const before = steps.get(from);
    if (before && before.componentId !== step.componentId) network.get(place(step))?.push(place(before));
  }
  const chain = chainOf(id, network);
  return new Set([...chain, ...car.steps.filter(step => chain.has(place(step))).map(step => step.id)]);
}

const left = (column: number) => PAD + column * (NODE.width + GUTTER);
const right = (column: number) => left(column) + NODE.width;

/**
 * One lane for each component, grouped by vehicle system, with its stages in a line that ends in the car. The steps of an open
 * stage are below it. All lanes share their columns, and links between lanes run through the space that separates them.
 */
export function layoutCar(car: Car, open: ReadonlySet<string> = new Set()): CarLayout {
  const own = stepsByComponent(car);
  const steps = new Map(car.steps.map(step => [step.id, step]));
  const isOpen = (step: Step) => open.has(stageId(step.componentId, stageOf(step)));
  /** How many columns a step is into its stage. */
  const depths = new Map<string, number>();
  const depth = (step: Step): number => {
    const known = depths.get(step.id);
    if (known !== undefined) return known;
    const near = step.waitsFor.flatMap(id => steps.get(id) ?? []).filter(before => before.componentId === step.componentId && stageOf(before) === stageOf(step));
    const result = Math.max(-1, ...near.map(depth)) + 1;
    depths.set(step.id, result);
    return result;
  };
  const first = {} as Record<Stage, number>;
  let columns = 1;
  for (const stage of STAGES) {
    first[stage] = columns;
    columns += Math.max(1, ...car.steps.filter(step => stageOf(step) === stage && isOpen(step)).map(step => depth(step) + 1));
  }

  const systems = new Map<string, ScheduledComponent[]>();
  // By name, so a component stays where people last saw it.
  for (const component of [...car.components].sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)))
    systems.set(component.system, [...systems.get(component.system) ?? [], component]);

  const nodes: CarNode[] = [], groups: CarSystem[] = [], frames: CarFrame[] = [], links: CarLink[] = [];
  const places = new Map<string, { column: number; y: number }>();
  const lanes = new Map<string, { top: number; bottom: number }>();
  const ends: string[] = [];
  const add = (id: string, kind: CarNode["kind"], componentId: string, column: number, middle: number) => {
    places.set(id, { column, y: middle });
    nodes.push({ id, kind, componentId, x: left(column), y: middle - NODE.height / 2 });
  };
  let y = 0;
  for (const [name, components] of systems) {
    const top = y;
    y += TITLE;
    for (const { id: componentId } of components) {
      const mine = own.get(componentId)!, shown = mine.filter(isOpen);
      const line = y + NODE.height / 2;
      add(componentId, "component", componentId, 0, line);
      let last = componentId;
      const stages = stagesOf(mine);
      for (const stage of stages) {
        const id = stageId(componentId, stage);
        add(id, "stage", componentId, first[stage], line);
        links.push({ from: last, to: id, points: [[right(places.get(last)!.column), line], [left(first[stage]), line]] });
        last = id;
      }
      ends.push(last);
      // A link that goes back to an earlier stage takes the way around, like the ones between lanes.
      const ahead = (step: Step) => step.waitsFor.filter(id => {
        const before = steps.get(id);
        return before && before.componentId === componentId && isOpen(before) && STAGES.indexOf(stageOf(before)) <= STAGES.indexOf(stageOf(step));
      });
      const inner = layoutNetwork(shown.map(step => ({ id: step.id, waitsFor: ahead(step) })), new Map(shown.map(step => [step.id, first[stageOf(step)] + depth(step)])));
      const at = (row: number) => line + (row + 1) * ROW;
      for (const node of inner.nodes) add(node.id, "step", componentId, node.column, at(node.row));
      for (const { from, to, via } of inner.links) {
        let level = places.get(from)!.y;
        const points: Point[] = [[right(places.get(from)!.column), level]];
        for (const { column, y: next } of [...via.map(place => ({ column: place.column, y: at(place.row) })), places.get(to)!]) {
          const x = left(column) - GUTTER / 2;
          if (next !== level) points.push([x, level], [x, next]);
          level = next;
        }
        links.push({ from, to, points: [...points, [left(places.get(to)!.column), level]] });
      }
      const bottom = y + inner.rows * ROW + NODE.height;
      for (const stage of stages) if (shown.some(step => stageOf(step) === stage)) {
        const wide = Math.max(...shown.filter(step => stageOf(step) === stage).map(step => depth(step))) + 1;
        frames.push({ stageId: stageId(componentId, stage), x: left(first[stage]) - FRAME, y: y - FRAME, width: wide * (NODE.width + GUTTER) - GUTTER + 2 * FRAME, height: bottom - y + 2 * FRAME });
      }
      lanes.set(componentId, { top: y, bottom });
      y = bottom + LANE;
    }
    y += PAD - LANE;
    groups.push({ name, count: components.length, x: 0, y: top, width: right(columns - 1) + PAD, height: y - top });
    y += SYSTEM;
  }
  const height = Math.max(y - SYSTEM, CAR.height);
  const finish = { x: left(columns) + GUTTER, y: (height - CAR.height) / 2 };
  // Everything that leads to the car joins one line beside it.
  for (const from of ends) {
    const { column, y: level } = places.get(from)!, middle = finish.y + CAR.height / 2, x = finish.x - GUTTER;
    links.push({ from, to: null, points: [[right(column), level], ...level === middle ? [] : [[x, level], [x, middle]] as Point[], [finish.x, middle]] });
  }

  const drawn = new Set<string>();
  for (const step of car.steps) for (const id of step.waitsFor) {
    const before = steps.get(id);
    if (!before) continue;
    const together = before.componentId === step.componentId;
    // Inside a component the line of stages already shows the order, unless both steps can be seen.
    if (together && !(isOpen(before) && isOpen(step) && STAGES.indexOf(stageOf(before)) > STAGES.indexOf(stageOf(step)))) continue;
    const from = isOpen(before) ? before.id : stageId(before.componentId, stageOf(before)), to = isOpen(step) ? step.id : stageId(step.componentId, stageOf(step));
    const source = places.get(from), target = places.get(to);
    if (!source || !target || drawn.has(`${from}>${to}`)) continue;
    drawn.add(`${from}>${to}`);
    const lane = lanes.get(step.componentId)!;
    // Beside the lines inside the lanes, so the two are easy to tell apart.
    const leave = right(source.column) + GUTTER / 2 - 8, arrive = left(target.column) - GUTTER / 2 - 8;
    const between = !together && source.y < target.y ? lane.top - LANE / 2 : lane.bottom + LANE / 2;
    links.push({ from, to, points: [
      [right(source.column), source.y], [leave, source.y],
      ...leave === arrive ? [] : [[leave, between], [arrive, between]] as Point[],
      [arrive, target.y], [left(target.column), target.y],
    ] });
  }
  return { width: finish.x + CAR.width, height, nodes, links, frames, systems: groups, car: finish };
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
