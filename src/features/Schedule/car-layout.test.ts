import { expect, it } from "vitest";
import { chainOf, carNetwork, layoutCar, linePath, NODE, type CarLayout } from "./car-layout";
import type { ScheduledComponent, Step } from "./schedule";

const component = (id: string, system: string): ScheduledComponent => ({ id, system, name: id, projectId: "p", owners: [], readyAt: "2027-01-01", due: "2027-02-01", sources: ["make"] });
const step = (id: string, componentId: string, waitsFor: string[] = []): Step => ({ id, componentId, waitsFor, title: id, type: "general", days: 1, machine: "", assigneeIds: [], revision: 1, status: "todo", startedOn: null });
const car = {
  components: [component("uprights", "Suspension"), component("wing", "Aero"), component("hubs", "Suspension"), component("seat", "Cockpit")],
  steps: [
    step("u1", "uprights"), step("u2", "uprights", ["u1"]), step("u3", "uprights", ["u1"]), step("u4", "uprights", ["u2", "u3"]),
    step("h1", "hubs"), step("h2", "hubs", ["h1", "u4"]), step("h3", "hubs", ["h1"]), step("w1", "wing", ["h1"]), step("w2", "wing", ["w1"]),
  ],
};
const place = (layout: CarLayout, id: string) => layout.nodes.find(node => node.id === id)!;

it("groups components by system and puts every activity after what it waits for", () => {
  const layout = layoutCar(car);
  expect(layout.systems.map(({ name, count }) => [name, count])).toEqual([["Aero", 1], ["Cockpit", 1], ["Suspension", 2]]);
  expect(layout.nodes).toHaveLength(13);
  for (const [id, before] of carNetwork(car)) for (const from of before) expect(place(layout, from).x).toBeLessThan(place(layout, id).x);
  for (const node of layout.nodes) expect(node.x + NODE.width).toBeLessThan(layout.car.x);
});
it("leads every activity to the car, also a component without steps", () => {
  const network = carNetwork(car);
  const ends = layoutCar(car).links.filter(link => link.to === null).map(link => link.from).sort();
  expect(ends).toEqual(["h2", "h3", "seat", "w2"]);
  expect(chainOf("u4", network)).toEqual(new Set(["u4", "u2", "u3", "u1", "uprights", "h2"]));
});
it("never draws a link across a box or on top of another box", () => {
  const { nodes, links } = layoutCar(car);
  for (const { from, to, points } of links) for (let index = 1; index < points.length; index++) {
    const [[x1, y1], [x2, y2]] = [points[index - 1], points[index]];
    expect(x1 === x2 || y1 === y2).toBe(true);
    for (const { id, x, y } of nodes) {
      const crosses = Math.max(x1, x2) > x && Math.min(x1, x2) < x + NODE.width && Math.max(y1, y2) > y && Math.min(y1, y2) < y + NODE.height;
      expect(crosses, `${from} to ${to ?? "car"} crosses ${id}`).toBe(false);
    }
  }
  for (const a of nodes) for (const b of nodes) if (a !== b) expect(Math.abs(a.x - b.x) >= NODE.width || Math.abs(a.y - b.y) >= NODE.height).toBe(true);
});
it("draws straight and rounded lines", () => {
  expect(linePath([[0, 0], [50, 0]])).toBe("M0 0L50 0");
  expect(linePath([[0, 0], [50, 0], [50, 40]])).toBe("M0 0L40 0Q50 0 50 10L50 40");
});
