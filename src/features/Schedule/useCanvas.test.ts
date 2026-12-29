import { expect, it } from "vitest";
import { fitView, MAX_SCALE, MIN_SCALE, openingView, revealBox, zoomAt } from "./useCanvas";

const area = { width: 1000, height: 600 };

it("keeps the point under the pointer in place while it zooms", () => {
  const before = { x: 40, y: -20, scale: 0.8 };
  const after = zoomAt(before, 1.25, 300, 200);
  expect(after.scale).toBeCloseTo(1);
  expect((300 - after.x) / after.scale).toBeCloseTo((300 - before.x) / before.scale);
  expect((200 - after.y) / after.scale).toBeCloseTo((200 - before.y) / before.scale);
  expect(zoomAt(before, 100, 0, 0).scale).toBe(MAX_SCALE);
  expect(zoomAt(before, 0.001, 0, 0).scale).toBe(MIN_SCALE);
});
it("shows everything without enlarging a small network", () => {
  expect(fitView({ width: 400, height: 200 }, area)).toEqual({ scale: 1, x: 300, y: 200 });
  const { scale, x, y } = fitView({ width: 4000, height: 1000 }, area);
  expect(x + 4000 * scale).toBeLessThanOrEqual(area.width);
  expect(y + 1000 * scale).toBeLessThanOrEqual(area.height);
});
it("opens a large network at a size that can be read", () => {
  const small = { width: 900, height: 400 };
  expect(openingView(small, area)).toEqual(fitView(small, area));
  const { scale, x, y } = openingView({ width: 1500, height: 3000 }, area);
  expect(1500 * scale).toBeCloseTo(952);
  expect(x).toBe(24);
  expect(y).toBeCloseTo(-652);
  expect(openingView({ width: 4000, height: 3000 }, area).scale).toBe(0.6);
});
it("moves only when a box is out of sight", () => {
  const view = { x: 0, y: 0, scale: 1 };
  expect(revealBox(view, { x: 100, y: 100, width: 200, height: 50 }, area)).toBe(view);
  expect(revealBox(view, { x: 1100, y: 100, width: 200, height: 50 }, area)).toEqual({ x: -324, y: 0, scale: 1 });
  expect(revealBox(view, { x: -50, y: 700, width: 200, height: 50 }, area)).toEqual({ x: 74, y: -174, scale: 1 });
});
