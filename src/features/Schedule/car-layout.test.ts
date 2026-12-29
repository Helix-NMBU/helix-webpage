import { expect, it } from "vitest";
import { carChain, layoutCar, linePath, NODE, stageId, type CarLayout } from "./car-layout";
import { STAGES, type ScheduledComponent, type Step } from "./schedule";

const component = (id: string, system: string): ScheduledComponent => ({ id, system, name: id, projectId: "p", owners: [], readyAt: "2027-01-01", due: "2027-02-01", sources: ["make"], concepts: [], choiceStepId: null });
const step = (id: string, componentId: string, type: Step["type"], waitsFor: string[] = []): Step => ({ id, componentId, waitsFor, title: id, type, days: 1, machine: "", assigneeIds: [], revision: 1, status: "todo", startedOn: null });
const car = {
  components: [component("uprights", "Suspension"), component("wing", "Aero"), component("hubs", "Suspension"), component("seat", "Cockpit")],
  steps: [
    step("u1", "uprights", "procurement"), step("u2", "uprights", "manufacturing", ["u1"]), step("u3", "uprights", "general", ["u1"]), step("u5", "uprights", "inspection", ["u2", "u3"]), step("u4", "uprights", "assembly", ["u2", "u3"]),
    step("h1", "hubs", "procurement"), step("h2", "hubs", "manufacturing", ["h1", "u4"]), step("h3", "hubs", "testing", ["h1"]), step("h4", "hubs", "repair", ["h3"]),
    step("w1", "wing", "manufacturing", ["h1"]), step("w2", "wing", "manufacturing", ["w1"]),
  ],
};

const place = (layout: CarLayout, id: string) => layout.nodes.find(node => node.id === id)!;
const everything = new Set(car.components.flatMap(({ id }) => STAGES.map(stage => stageId(id, stage))));
/** Lines run beside the boxes, whichever stages are open. */
function expectClear({ nodes, links }: CarLayout) {
  for (const { from, to, points } of links) for (let index = 1; index < points.length; index++) {
    const [[x1, y1], [x2, y2]] = [points[index - 1], points[index]];
    expect(x1 === x2 || y1 === y2).toBe(true);
    for (const { id, x, y } of nodes) {
      const crosses = Math.max(x1, x2) > x && Math.min(x1, x2) < x + NODE.width && Math.max(y1, y2) > y && Math.min(y1, y2) < y + NODE.height;
      expect(crosses, `${from} to ${to ?? "car"} crosses ${id}`).toBe(false);
    }
  }
  for (const a of nodes) for (const b of nodes) if (a !== b) expect(Math.abs(a.x - b.x) >= NODE.width || Math.abs(a.y - b.y) >= NODE.height).toBe(true);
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
it("opens a stage below its line without moving the other components sideways", () => {
  const closed = layoutCar(car), layout = layoutCar(car, new Set(["uprights:production"]));
  expect(layout.nodes.filter(node => node.kind === "step").map(node => node.id)).toEqual(["u2", "u3", "u5"]);
  const [frame] = layout.frames;
  for (const id of ["uprights:production", "u2", "u3", "u5"]) {
    const { x, y } = place(layout, id);
    expect(x >= frame.x && y >= frame.y && x + NODE.width <= frame.x + frame.width && y + NODE.height <= frame.y + frame.height).toBe(true);
  }
  expect(place(layout, "u5").x).toBeGreaterThan(place(layout, "u2").x);
  expect(place(layout, "hubs:prepare")).toEqual(place(closed, "hubs:prepare"));
  expect(place(layout, "hubs:assembly").x).toBe(place(layout, "uprights:assembly").x);
  expectClear(layout);
});
it("keeps every line clear of the boxes when everything is open, also backwards", () => {
  const layout = layoutCar(car, everything);
  expect(layout.nodes.filter(node => node.kind === "step")).toHaveLength(car.steps.length);
  expect(layout.links.map(link => `${link.from}>${link.to}`)).toEqual(expect.arrayContaining(["h3>h4", "u4>h2", "h1>w1"]));
  expectClear(layout);
});
it("finds what belongs together", () => {
  expect(carChain("u4", car)).toEqual(new Set(["u1", "u2", "u3", "u4", "h2", "uprights", "hubs", "uprights:prepare", "uprights:production", "uprights:assembly", "hubs:production"]));
  const wing = carChain("wing:production", car);
  expect(wing.has("hubs:prepare") && wing.has("h1") && wing.has("wing:design")).toBe(true);
  expect(wing.has("uprights") || wing.has("hubs:assembly")).toBe(false);
});
it("draws straight and rounded lines", () => {
  expect(linePath([[0, 0], [50, 0]])).toBe("M0 0L50 0");
  expect(linePath([[0, 0], [50, 0], [50, 40]])).toBe("M0 0L40 0Q50 0 50 10L50 40");
});
