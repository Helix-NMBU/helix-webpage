import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from "react";

export interface CanvasView { x: number; y: number; scale: number }
export interface Box { x: number; y: number; width: number; height: number }
export const MIN_SCALE = 0.2, MAX_SCALE = 1.5;
/** Below this only large text can be read. */
export const READABLE_SCALE = 0.6;
/** Large enough to edit text. */
export const EDITING_SCALE = 0.9;
const MARGIN = 24;

/** Zooms while the content under the point stays where it is. */
export function zoomAt(view: CanvasView, factor: number, x: number, y: number): CanvasView {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
  const change = scale / view.scale;
  return { scale, x: x - (x - view.x) * change, y: y - (y - view.y) * change };
}
/** Shows everything, never larger than its normal size. */
export function fitView(content: { width: number; height: number }, area: { width: number; height: number }): CanvasView {
  const scale = Math.max(MIN_SCALE, Math.min(1, (area.width - 2 * MARGIN) / content.width, (area.height - 2 * MARGIN) / content.height));
  return { scale, x: Math.max(MARGIN, (area.width - content.width * scale) / 2), y: Math.max(MARGIN, (area.height - content.height * scale) / 2) };
}
/** The first view: everything when it can be read, or else the full width around the middle. */
export function openingView(content: { width: number; height: number }, area: { width: number; height: number }): CanvasView {
  const fitted = fitView(content, area);
  const scale = Math.max(fitted.scale, Math.min(0.75, Math.max(READABLE_SCALE, (area.width - 2 * MARGIN) / content.width)));
  return scale === fitted.scale ? fitted : { scale, x: Math.max(MARGIN, (area.width - content.width * scale) / 2), y: (area.height - content.height * scale) / 2 };
}
/** Moves as little as possible to show a box. */
export function revealBox(view: CanvasView, box: Box, area: { width: number; height: number }): CanvasView {
  const shift = (start: number, size: number, available: number) => start < MARGIN ? MARGIN - start : Math.min(0, Math.max(available - MARGIN - start - size, MARGIN - start));
  const dx = shift(view.x + box.x * view.scale, box.width * view.scale, area.width);
  const dy = shift(view.y + box.y * view.scale, box.height * view.scale, area.height);
  return dx || dy ? { ...view, x: view.x + dx, y: view.y + dy } : view;
}
/** Keeps a part of the content in sight. */
function keepNear(view: CanvasView, content: { width: number; height: number }, area: { width: number; height: number }): CanvasView {
  const clamp = (start: number, size: number, available: number) => Math.min(available - 80, Math.max(80 - size, start));
  return { ...view, x: clamp(view.x, content.width * view.scale, area.width), y: clamp(view.y, content.height * view.scale, area.height) };
}

/** Moves and zooms a surface with a mouse, trackpad or touch. `saved` keeps the place while the canvas is closed. */
export function useCanvas(area: RefObject<HTMLDivElement | null>, content: { width: number; height: number }, saved: RefObject<CanvasView | null>) {
  const [view, setView] = useState<CanvasView>(() => saved.current ?? { x: 0, y: 0, scale: 1 });
  const [gliding, setGliding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const travelled = useRef(0);
  const { width, height } = content;
  const size = useCallback(() => ({ width: area.current?.clientWidth ?? 0, height: area.current?.clientHeight ?? 0 }), [area]);
  const move = useCallback((change: (view: CanvasView) => CanvasView, glide = false) => {
    setGliding(glide);
    setView(current => {
      const next = change(current);
      return next === current ? current : keepNear(next, { width, height }, size());
    });
  }, [size, width, height]);

  const placed = useRef(saved.current !== null);
  useLayoutEffect(() => {
    if (placed.current) return;
    placed.current = true;
    setView(openingView({ width, height }, size()));
  }, [size, width, height]);
  useEffect(() => { saved.current = view; }, [saved, view]);

  useEffect(() => {
    const element = area.current;
    if (!element) return;
    // React listens passively, which would let the browser zoom the page or go back.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1;
      const dx = event.deltaX * unit, dy = event.deltaY * unit;
      const { left, top } = element.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) move(current => zoomAt(current, Math.exp(-Math.max(-50, Math.min(50, dy)) * 0.01), event.clientX - left, event.clientY - top));
      else if (event.shiftKey && !dx) move(current => ({ ...current, x: current.x - dy }));
      else move(current => ({ ...current, x: current.x - dx, y: current.y - dy }));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [area, move]);

  /** Moves to a box, and zooms in when it would be shown smaller than `scale`. */
  const reveal = useCallback((box: Box, scale = 0) => move(current => {
    const near = current.scale < scale ? zoomAt(current, scale / current.scale, current.x + box.x * current.scale, current.y + box.y * current.scale) : current;
    return revealBox(near, box, size());
  }, true), [move, size]);
  const release = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId);
    if (!pointers.current.size) setDragging(false);
  };
  const handlers = {
    onPointerDown(event: PointerEvent) {
      const target = event.target as Element;
      // Menus inside the canvas open elsewhere on the page, and dragging in a field selects its text.
      if (!event.currentTarget.contains(target) || target.closest("input, textarea")) { travelled.current = 0; return; }
      if (event.pointerType === "mouse" && event.button > 1) return;
      // The middle button would start automatic scrolling.
      if (event.button === 1) event.preventDefault();
      if (!pointers.current.size) travelled.current = 0;
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    },
    onPointerMove(event: PointerEvent) {
      const before = pointers.current.get(event.pointerId);
      if (!before) return;
      // The button was released outside the canvas.
      if (event.pointerType === "mouse" && !event.buttons) { release(event); return; }
      const now = { x: event.clientX, y: event.clientY };
      const dx = now.x - before.x, dy = now.y - before.y;
      travelled.current += Math.hypot(dx, dy);
      // A click may tremble. Capturing later than this also leaves clicks on the boxes alone.
      if (travelled.current < 4) return;
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
      pointers.current.set(event.pointerId, now);
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
      if (!other) { move(current => ({ ...current, x: current.x + dx, y: current.y + dy })); return; }
      const { left, top } = event.currentTarget.getBoundingClientRect();
      const spread = Math.hypot(before.x - other.x, before.y - other.y);
      const factor = spread ? Math.hypot(now.x - other.x, now.y - other.y) / spread : 1;
      move(current => zoomAt({ ...current, x: current.x + dx / 2, y: current.y + dy / 2 }, factor, (now.x + other.x) / 2 - left, (now.y + other.y) / 2 - top));
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
    onClickCapture(event: MouseEvent) {
      // Letting go after a drag is not a click.
      if (travelled.current >= 4 && event.detail) event.stopPropagation();
    },
  };
  return {
    view, gliding, dragging, handlers,
    zoom: (factor: number) => { const { width: w, height: h } = size(); move(current => zoomAt(current, factor, w / 2, h / 2), true); },
    fit: () => move(() => fitView(content, size()), true),
    reveal,
  };
}
