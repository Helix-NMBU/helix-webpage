import { expect, it } from "vitest";
import { layoutNetwork } from "./network-layout";

it("puts each step after everything it waits for", () => {
  const { nodes, columns, rows } = layoutNetwork([{ id: "assemble", waitsFor: ["make", "buy"] }, { id: "make", waitsFor: ["order"] }, { id: "order", waitsFor: [] }, { id: "buy", waitsFor: [] }]);
  expect(Object.fromEntries(nodes.map(node => [node.id, node.column]))).toEqual({ order: 0, buy: 0, make: 1, assemble: 2 });
  expect(nodes.map(node => node.id)).toEqual(["order", "buy", "make", "assemble"]);
  expect({ columns, rows }).toEqual({ columns: 3, rows: 2 });
});
it("leaves a free place for a link that skips a column", () => {
  const { nodes, links } = layoutNetwork([{ id: "a", waitsFor: [] }, { id: "b", waitsFor: ["a"] }, { id: "c", waitsFor: ["a", "b"] }]);
  const { via } = links.find(link => link.from === "a" && link.to === "c")!;
  expect(via).toHaveLength(1);
  expect(via[0].column).toBe(1);
  expect(nodes.find(node => node.id === "b")!.row).not.toBe(via[0].row);
});
it("ignores steps outside the network and handles an empty one", () => {
  expect(layoutNetwork([{ id: "a", waitsFor: ["elsewhere"] }])).toEqual({ columns: 1, rows: 1, nodes: [{ id: "a", column: 0, row: 0 }], links: [] });
  expect(layoutNetwork([])).toEqual({ columns: 0, rows: 0, nodes: [], links: [] });
});
