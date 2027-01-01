import { expect, it } from "vitest";
import { CARD, cardHeight, carChain, layoutCar, linePath, NODE, stageId, stagesOf, type CarLayout } from "./car-layout";
import { STAGES, type ScheduledComponent, type Step } from "./schedule";

const component = (id: string, system: string): ScheduledComponent => ({ id, subsystemId: id, system, name: id, projectId: "p", owners: [], readyAt: "2027-01-01", due: "2027-02-01", sources: ["make"], supplies: [], concepts: [], choiceStepId: null, confirmations: [], openFeedback: 0 });
const step = (id: string, componentId: string, type: Step["type"], waitsFor: string[] = []): Step => ({ id, componentId, waitsFor, title: id, type, days: 1, machine: "", assigneeIds: [], revision: 1, status: "todo", startedOn: null, suggested: false });
const car = {
  components: [component("uprights", "Suspension"), component("wing", "Aero"), component("hubs", "Suspension"), component("seat", "Cockpit")],
  steps: [
    step("u1", "uprights", "procurement"), step("u2", "uprights", "manufacturing", ["u1"]), step("u3", "uprights", "general", ["u1"]), step("u5", "uprights", "inspection", ["u2", "u3"]), step("u4", "uprights", "assembly", ["u2", "u3"]),
    step("h1", "hubs", "procurement"), step("h2", "hubs", "manufacturing", ["h1", "u4"]), step("h3", "hubs", "testing", ["h1"]), step("h4", "hubs", "repair", ["h3"]),
    step("w1", "wing", "manufacturing", ["h1"]), step("w2", "wing", "manufacturing", ["w1"]),
  ],
};

const place = (layout: CarLayout, id: string) => layout.nodes.find(node => node.id === id)!;
const everything = new Map(car.components.flatMap(({ id }) => STAGES.map(stage => [stageId(id, stage), cardHeight(car.steps.filter(step => step.componentId === id).length)])));
/** Lines run beside the boxes, whichever stages are open. */
function expectClear({ nodes, links }: CarLayout) {
  for (const { from, to, points } of links) for (let index = 1; index < points.length; index++) {
    const [[x1, y1], [x2, y2]] = [points[index - 1], points[index]];
    expect(x1 === x2 || y1 === y2).toBe(true);
    for (const { id, x, y, width, height } of nodes) {
      const crosses = Math.max(x1, x2) > x && Math.min(x1, x2) < x + width && Math.max(y1, y2) > y && Math.min(y1, y2) < y + height;
      expect(crosses, `${from} to ${to ?? "car"} crosses ${id}`).toBe(false);
    }
  }
  for (const a of nodes) for (const b of nodes) if (a !== b) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
}

it("shows each component as a line of stages that ends in the car", () => {
  const layout = layoutCar(car);
  expect(layout.systems.map(({ name, count }) => [name, count])).toEqual([["Aero", 1], ["Cockpit", 1], ["Suspension", 2]]);
  expect(layout.nodes.filter(node => node.componentId === "uprights").map(node => node.id)).toEqual(["uprights", "uprights:design", "uprights:prepare", "uprights:production", "uprights:assembly"]);
  // A component without steps has only its design.
  expect(layout.nodes.filter(node => node.componentId === "seat").map(node => node.id)).toEqual(["seat", "seat:design"]);
  expect(layout.links.filter(link => link.to === null).map(link => link.from).sort()).toEqual(["hubs:assembly", "seat:design", "uprights:assembly", "wing:production"]);
  // Links between steps in different components join their stages, once each.
  expect(layout.links.filter(link => link.to && link.from.split(":")[0] !== link.to.split(":")[0]).map(link => `${link.from}>${link.to}`)).toEqual(["uprights:assembly>hubs:production", "hubs:prepare>wing:production"]);
  for (const node of layout.nodes) expect(node.x + NODE.width).toBeLessThan(layout.car.x);
  expectClear(layout);
});
it("opens a stage where it is, and moves only what is below or after it", () => {
  const closed = layoutCar(car), layout = layoutCar(car, new Map([["uprights:production", cardHeight(3)]]));
  expect(layout.nodes.map(node => node.id)).toEqual(closed.nodes.map(node => node.id));
  const { x, y } = place(closed, "uprights:production");
  expect(place(layout, "uprights:production")).toMatchObject({ x, y, width: CARD.width, height: cardHeight(3) });
  for (const id of ["hubs:prepare", "hubs:production", "uprights:prepare"]) expect(place(layout, id)).toEqual(place(closed, id));
  expect(place(layout, "uprights:assembly").x - place(closed, "uprights:assembly").x).toBe(CARD.width - NODE.width);
  expect(place(layout, "hubs:assembly").x).toBe(place(layout, "uprights:assembly").x);
  expectClear(layout);
});
it("keeps every line clear of the cards when everything is open", () => {
  const layout = layoutCar(car, everything);
  expect(layout.nodes.filter(node => node.kind === "stage").every(node => node.width === CARD.width)).toBe(true);
  expect(layout.nodes.filter(node => node.componentId === "wing")).toHaveLength(1 + stagesOf(car.components[1], car.steps.filter(step => step.componentId === "wing")).length);
  expectClear(layout);
});
it("starts with the concept where there are several, and keeps the other phases in line", () => {
  const concepts = ["steel", "wood"].map(id => ({ id, name: id, chosen: false, stepId: `explore-${id}` }));
  const explored = {
    components: car.components.map(item => item.id === "hubs" ? { ...item, concepts, choiceStepId: "choose" } : item),
    steps: [...car.steps, step("explore-steel", "hubs", "design"), step("explore-wood", "hubs", "design"), step("choose", "hubs", "design", ["explore-steel", "explore-wood"]), step("draw", "hubs", "design", ["choose", "u1"])],
  };
  const layout = layoutCar(explored);
  expect(layout.nodes.filter(node => node.componentId === "hubs").map(node => node.id).slice(0, 3)).toEqual(["hubs", "hubs:concept", "hubs:design"]);
  expect(place(layout, "uprights:concept")).toBeUndefined();
  expect(place(layout, "uprights:design").x).toBe(place(layout, "hubs:design").x);
  expect(layout.links.some(link => link.from === "uprights:prepare" && link.to === "hubs:design")).toBe(true);
  expect(carChain("hubs:concept", explored).has("hubs:assembly")).toBe(true);
  expectClear(layout);
  // Without a choice there is no empty column.
  expect(place(layoutCar(car), "uprights:design").x).toBeLessThan(place(layout, "uprights:design").x);
});
it("finds what belongs together", () => {
  const wing = carChain("wing:production", car);
  expect(wing.has("hubs:prepare") && wing.has("wing:design")).toBe(true);
  expect(wing.has("uprights") || wing.has("hubs:assembly")).toBe(false);
});
it("draws straight and rounded lines", () => {
  expect(linePath([[0, 0], [50, 0]])).toBe("M0 0L50 0");
  expect(linePath([[0, 0], [50, 0], [50, 40]])).toBe("M0 0L40 0Q50 0 50 10L50 40");
});
