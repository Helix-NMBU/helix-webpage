import { hasConceptPhase, phaseOf, PHASES, type Phase, type Schedule, type ScheduledComponent, type Step } from "./schedule";

export const NODE = { width: 208, height: 56 } as const;
export const CAR = { width: 216, height: 112 } as const;
/** An open stage, which has its steps below the same heading. */
export const CARD = { width: 400, row: 36, foot: 48 } as const;
export const cardHeight = (rows: number) => NODE.height + rows * CARD.row + CARD.foot;
const GUTTER = 56, LANE = 36, PAD = 20, TITLE = 48, SYSTEM = 28;
const CORNER = 10;

export type Point = readonly [x: number, y: number];
export interface CarNode { id: string; kind: "component" | "stage"; componentId: string; x: number; y: number; width: number; height: number }
export interface CarLink { from: string; /** Null when it leads to the finished car. */ to: string | null; points: Point[] }
export interface CarSystem { name: string; count: number; x: number; y: number; width: number; height: number }
export interface CarLayout {
  width: number;
  height: number;
  /** In reading order: each component, and then its stages from the left. */
  nodes: CarNode[];
  links: CarLink[];
  systems: CarSystem[];
  car: { x: number; y: number };
}
type Car = Pick<Schedule, "components" | "steps">;

export const stageId = (componentId: string, stage: Phase) => `${componentId}:${stage}`;
/** The phases of a component that have work in them. There is always a design, and a concept while there are several. */
export const stagesOf = (component: ScheduledComponent, steps: Pick<Step, "id" | "type" | "status">[]) => PHASES.filter(phase => phase === "design" || phase === "concept" && hasConceptPhase(component)
  || steps.some(step => phaseOf(step, component) === phase && step.status !== "cancelled"));
/** Finds the box that a step belongs to. */
function placing({ components }: Car): (step: Step) => string {
  const byId = new Map(components.map(component => [component.id, component]));
  return step => stageId(step.componentId, phaseOf(step, byId.get(step.componentId)));
}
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
/** The components and stages that belong together with the selected one. */
export function carChain(id: string, car: Car): Set<string> {
  const steps = new Map(car.steps.map(step => [step.id, step]));
  const place = placing(car);
  const network = new Map<string, string[]>();
  const own = stepsByComponent(car);
  for (const component of car.components) {
    const componentId = component.id;
    network.set(componentId, []);
    stagesOf(component, own.get(componentId)!).reduce((before, stage) => { const next = stageId(componentId, stage); network.set(next, [before]); return next; }, componentId);
  }
  for (const step of car.steps) for (const from of step.waitsFor) {
    const before = steps.get(from);
    if (before && before.componentId !== step.componentId) network.get(place(step))?.push(place(before));
  }
  return chainOf(id, network);
}

/**
 * One lane for each component, grouped by vehicle system, with its stages in a line that ends in the car. An open stage grows
 * where it is, to the height that `open` has for it. All lanes share their columns, and links between lanes run through the
 * space that separates them.
 */
export function layoutCar(car: Car, open: ReadonlyMap<string, number> = new Map()): CarLayout {
  const own = stepsByComponent(car);
  const steps = new Map(car.steps.map(step => [step.id, step]));
  const place = placing(car);
  // Nobody has to choose a concept in most cars, and then there is no empty column for it.
  const phases = PHASES.filter(phase => phase !== "concept" || car.components.some(hasConceptPhase));
  const left: number[] = [], right: number[] = [];
  for (const stage of [null, ...phases]) {
    const wide = stage && car.components.some(({ id }) => open.has(stageId(id, stage)));
    left.push(right.length ? right[right.length - 1] + GUTTER : PAD);
    right.push(left[left.length - 1] + (wide ? CARD.width : NODE.width));
  }

  const systems = new Map<string, ScheduledComponent[]>();
  // By name, so a component stays where people last saw it.
  for (const component of [...car.components].sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)))
    systems.set(component.system, [...systems.get(component.system) ?? [], component]);

  const nodes: CarNode[] = [], groups: CarSystem[] = [], links: CarLink[] = [];
  /** Lines meet a box at the middle of its heading, whether it is open or not. */
  const places = new Map<string, { column: number; y: number; end: number }>();
  const lanes = new Map<string, { top: number; bottom: number }>();
  const ends: string[] = [];
  let y = 0;
  for (const [name, components] of systems) {
    const top = y;
    y += TITLE;
    for (const component of components) {
      const componentId = component.id;
      const line = y + NODE.height / 2;
      let bottom = y + NODE.height;
      const add = (id: string, kind: CarNode["kind"], column: number) => {
        const height = open.get(id), size = height ? { width: CARD.width, height } : NODE;
        places.set(id, { column, y: line, end: left[column] + size.width });
        nodes.push({ id, kind, componentId, x: left[column], y, width: size.width, height: size.height });
        bottom = Math.max(bottom, y + size.height);
      };
      add(componentId, "component", 0);
      let last = componentId;
      for (const stage of stagesOf(component, own.get(componentId)!)) {
        const id = stageId(componentId, stage), column = phases.indexOf(stage) + 1;
        add(id, "stage", column);
        links.push({ from: last, to: id, points: [[places.get(last)!.end, line], [left[column], line]] });
        last = id;
      }
      ends.push(last);
      lanes.set(componentId, { top: y, bottom });
      y = bottom + LANE;
    }
    y += PAD - LANE;
    groups.push({ name, count: components.length, x: 0, y: top, width: right[right.length - 1] + PAD, height: y - top });
    y += SYSTEM;
  }
  const height = Math.max(y - SYSTEM, CAR.height);
  const finish = { x: right[right.length - 1] + 2 * GUTTER, y: (height - CAR.height) / 2 };
  // Everything that leads to the car joins one line beside it.
  for (const from of ends) {
    const { end, y: level } = places.get(from)!, middle = finish.y + CAR.height / 2, x = finish.x - GUTTER;
    links.push({ from, to: null, points: [[end, level], ...level === middle ? [] : [[x, level], [x, middle]] as Point[], [finish.x, middle]] });
  }

  // Inside a component the line of stages already shows the order.
  const drawn = new Set<string>();
  for (const step of car.steps) for (const id of step.waitsFor) {
    const before = steps.get(id);
    if (!before || before.componentId === step.componentId) continue;
    const from = place(before), to = place(step);
    const source = places.get(from), target = places.get(to);
    if (!source || !target || drawn.has(`${from}>${to}`)) continue;
    drawn.add(`${from}>${to}`);
    const lane = lanes.get(step.componentId)!;
    // Beside the lines inside the lanes, so the two are easy to tell apart.
    const leave = right[source.column] + GUTTER / 2 - 8, arrive = left[target.column] - GUTTER / 2 - 8;
    const between = source.y < target.y ? lane.top - LANE / 2 : lane.bottom + LANE / 2;
    links.push({ from, to, points: [
      [source.end, source.y], [leave, source.y],
      ...leave === arrive ? [] : [[leave, between], [arrive, between]] as Point[],
      [arrive, target.y], [left[target.column], target.y],
    ] });
  }
  return { width: finish.x + CAR.width, height, nodes, links, systems: groups, car: finish };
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
