/** Pan and zoom math. A point on screen is `offset + scale * pointInGraph`. */
export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

export const MAX_SCALE = 4;
/** Small graphs are not enlarged past this when fitted. */
const MAX_FIT_SCALE = 1.5;

/** Centers the whole drawing area inside the screen area. */
export function fitViewport(
  worldWidth: number,
  worldHeight: number,
  width: number,
  height: number
): Viewport {
  const scale = Math.min(width / worldWidth, height / worldHeight, MAX_FIT_SCALE);
  return {
    scale,
    x: (width - worldWidth * scale) / 2,
    y: (height - worldHeight * scale) / 2,
  };
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The smallest area holding every point, plus `padding` on each side. */
export function boundsOf(points: { x: number; y: number }[], padding: number): Bounds {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs) - padding;
  const y = Math.min(...ys) - padding;
  return {
    x,
    y,
    width: Math.max(...xs) + padding - x,
    height: Math.max(...ys) + padding - y,
  };
}

/** Like `fitViewport`, for an area that doesn't have to start at (0, 0). */
export function fitBounds(bounds: Bounds, width: number, height: number): Viewport {
  const view = fitViewport(bounds.width, bounds.height, width, height);
  return { ...view, x: view.x - bounds.x * view.scale, y: view.y - bounds.y * view.scale };
}

/**
 * Moves and shrinks (or slightly enlarges) positions to sit centered in a box,
 * at least `padding` from its edges. Their arrangement stays the same.
 */
export function fitPoints(
  points: ReadonlyMap<string, { x: number; y: number }>,
  width: number,
  height: number,
  padding: number
): Map<string, { x: number; y: number }> {
  const area = boundsOf([...points.values()], 0);
  const scale = Math.min(
    (width - padding * 2) / Math.max(area.width, 1),
    (height - padding * 2) / Math.max(area.height, 1),
    1.2 // keep small graphs from being stretched to the edges
  );
  return new Map(
    [...points].map(([id, p]) => [
      id,
      {
        x: width / 2 + (p.x - area.x - area.width / 2) * scale,
        y: height / 2 + (p.y - area.y - area.height / 2) * scale,
      },
    ])
  );
}

/** Zooming out stops a little past the point where everything is visible. */
export const minScaleFor = (fitScale: number) => Math.min(fitScale, 1) * 0.6;

/** Zooms by `factor` while the screen point (focalX, focalY) stays over the same spot. */
export function zoomAt(
  view: Viewport,
  factor: number,
  focalX: number,
  focalY: number,
  minScale: number
): Viewport {
  'worklet';
  const scale = Math.min(Math.max(view.scale * factor, minScale), MAX_SCALE);
  const applied = scale / view.scale;
  return {
    scale,
    x: focalX - (focalX - view.x) * applied,
    y: focalY - (focalY - view.y) * applied,
  };
}

/** A node as it sits in the graph, before pan and zoom. */
export interface HitTarget {
  id: string;
  x: number;
  y: number;
  radius: number;
}

/** Smallest touch area around a node, in screen points, so it's easy to hit when zoomed out. */
const MIN_TOUCH_RADIUS = 24;

/**
 * Which node is at a screen point? Circles win over titles; among several, the
 * nearest one wins. `label` is the size of the title area under each circle.
 */
export function findNodeAt(
  targets: HitTarget[],
  view: Viewport,
  screenX: number,
  screenY: number,
  label: { width: number; height: number }
): string | null {
  // Also called on the UI thread, when a hold starts
  'worklet';
  let nearest: string | null = null;
  let nearestDistance = Infinity;
  for (const t of targets) {
    const distance = Math.hypot(
      view.x + t.x * view.scale - screenX,
      view.y + t.y * view.scale - screenY
    );
    if (distance <= Math.max(t.radius * view.scale, MIN_TOUCH_RADIUS) && distance < nearestDistance) {
      nearest = t.id;
      nearestDistance = distance;
    }
  }
  if (nearest) return nearest;

  const graphX = (screenX - view.x) / view.scale;
  const graphY = (screenY - view.y) / view.scale;
  const titled = targets.find(
    (t) =>
      Math.abs(graphX - t.x) <= label.width / 2 &&
      graphY >= t.y + t.radius &&
      graphY <= t.y + t.radius + label.height
  );
  return titled?.id ?? null;
}
