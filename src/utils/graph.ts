import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';
import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import { ItemCategory, ItemLink, RelicItem } from '../types/models';

export interface GraphNode {
  item: RelicItem;
  /** Number of items this one is linked to. */
  degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
}

export interface RelationGraph {
  /** Only items with at least one link, most linked first. */
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Sets of items connected to each other, directly or through other items. */
  groupCount: number;
  largestGroupSize: number;
  unlinkedCount: number;
}

/** Builds the graph of saved links. Links to missing items are ignored. */
export function buildGraph(items: RelicItem[], links: ItemLink[]): RelationGraph {
  const neighbors = new Map<string, Set<string>>(items.map((i) => [i.id, new Set<string>()]));
  const edges: GraphEdge[] = [];

  for (const { fromId, toId } of links) {
    const from = neighbors.get(fromId);
    const to = neighbors.get(toId);
    if (!from || !to || fromId === toId || from.has(toId)) continue;
    from.add(toId);
    to.add(fromId);
    edges.push({ source: fromId, target: toId });
  }

  const nodes = items
    .map((item) => ({ item, degree: neighbors.get(item.id)!.size }))
    .filter((n) => n.degree > 0)
    .sort((a, b) => b.degree - a.degree);

  const visited = new Set<string>();
  let groupCount = 0;
  let largestGroupSize = 0;
  for (const { item } of nodes) {
    if (visited.has(item.id)) continue;
    groupCount += 1;
    visited.add(item.id);
    const queue = [item.id];
    // The queue grows while it is walked, so it ends up holding the whole group
    for (let i = 0; i < queue.length; i++) {
      for (const next of neighbors.get(queue[i])!) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    largestGroupSize = Math.max(largestGroupSize, queue.length);
  }

  return {
    nodes,
    edges,
    groupCount,
    largestGroupSize,
    unlinkedCount: items.length - nodes.length,
  };
}

export interface Point {
  x: number;
  y: number;
}

type LayoutNode = SimulationNodeDatum & { id: string };

const LAYOUT_TICKS = 300;

/** Runs the force layout once and returns the raw node positions plus their bounds. */
function simulate(nodeIds: string[], edges: GraphEdge[], linkDistance: number, nodeSpace: number) {
  const nodes: LayoutNode[] = nodeIds.map((id) => ({ id }));
  const simulationLinks: SimulationLinkDatum<LayoutNode>[] = edges.map((e) => ({ ...e }));

  const simulation = forceSimulation(nodes)
    .force(
      'link',
      forceLink<LayoutNode, SimulationLinkDatum<LayoutNode>>(simulationLinks)
        .id((n) => n.id)
        .distance(linkDistance)
    )
    .force('charge', forceManyBody().strength(-160))
    .force('collide', forceCollide(nodeSpace))
    // Pull toward the middle so separate groups don't drift far apart
    .force('x', forceX(0).strength(0.08))
    .force('y', forceY(0).strength(0.08))
    .stop();
  simulation.tick(LAYOUT_TICKS);

  const xs = nodes.map((n) => n.x ?? 0);
  const ys = nodes.map((n) => n.y ?? 0);
  return {
    nodes,
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

/**
 * Positions every node inside a `width` x `height` box, at least `padding` from
 * the edges. The layout is computed once; d3-force gives the same result for the
 * same input, so the graph doesn't jump around between visits.
 */
export function layoutGraph(
  nodeIds: string[],
  edges: GraphEdge[],
  width: number,
  height: number,
  padding: number
): Map<string, Point> {
  const { nodes, minX, maxX, minY, maxY } = simulate(nodeIds, edges, 60, 18);

  // Scale and center the result to fit the box
  const scale = Math.min(
    (width - padding * 2) / Math.max(maxX - minX, 1),
    (height - padding * 2) / Math.max(maxY - minY, 1),
    1.6 // keep small graphs from being stretched to the edges
  );

  return new Map(
    nodes.map((n) => [
      n.id,
      {
        x: width / 2 + ((n.x ?? 0) - (minX + maxX) / 2) * scale,
        y: height / 2 + ((n.y ?? 0) - (minY + maxY) / 2) * scale,
      },
    ])
  );
}

export interface WorldLayout {
  positions: Map<string, Point>;
  width: number;
  height: number;
}

/**
 * Like `layoutGraph`, but nothing is squeezed into a box: nodes keep roomy
 * spacing and the drawing area grows with the graph. Used where it can be zoomed.
 */
export function layoutWorld(nodeIds: string[], edges: GraphEdge[], padding: number): WorldLayout {
  const { nodes, minX, maxX, minY, maxY } = simulate(nodeIds, edges, 100, 34);
  return {
    positions: new Map(
      nodes.map((n) => [n.id, { x: (n.x ?? 0) - minX + padding, y: (n.y ?? 0) - minY + padding }])
    ),
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

/**
 * Leaves out nodes of the hidden types, along with their links. Each node keeps
 * its `degree`, which counts all of its relationships, shown or not.
 */
export function filterGraph(graph: RelationGraph, hidden: ReadonlySet<ItemCategory>) {
  const nodes = graph.nodes.filter((n) => !hidden.has(n.item.category));
  const shown = new Set(nodes.map((n) => n.item.id));
  const edges = graph.edges.filter((e) => shown.has(e.source) && shown.has(e.target));
  return { ...graph, nodes, edges };
}

/**
 * Nodes whose title or tags contain the query. Titles that start with it come
 * first, then other title matches, then tag matches.
 */
export function searchNodes(nodes: GraphNode[], query: string): GraphNode[] {
  const needle = query.trim().toLowerCase().replace(/^#/, '');
  if (!needle) return [];
  const rank = ({ item }: GraphNode) => {
    const title = item.title.toLowerCase();
    if (title.startsWith(needle)) return 0;
    if (title.includes(needle)) return 1;
    return item.tags?.some((t) => t.toLowerCase().includes(needle)) ? 2 : -1;
  };
  return nodes
    .map((node) => ({ node, rank: rank(node) }))
    .filter((match) => match.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((match) => match.node);
}

/** Distance at which a new node is placed from the item it's linked to. */
const NEW_NODE_DISTANCE = 100;
/** No new node is placed closer than this to another one. */
const MIN_NODE_GAP = 68;
const SPOTS_PER_RING = 12;

/** The first spot on widening rings around `anchor` that isn't crowded. */
function freeSpotAround(anchor: Point, taken: Point[]): Point {
  for (let ring = 1; ; ring++) {
    const radius = NEW_NODE_DISTANCE * ring;
    const spots = SPOTS_PER_RING * ring;
    for (let i = 0; i < spots; i++) {
      // Start below the anchor, then go around it
      const angle = Math.PI / 2 + (i * 2 * Math.PI) / spots;
      const spot = {
        x: anchor.x + radius * Math.cos(angle),
        y: anchor.y + radius * Math.sin(angle),
      };
      if (taken.every((p) => Math.hypot(p.x - spot.x, p.y - spot.y) >= MIN_NODE_GAP)) return spot;
    }
  }
}

/**
 * Where each node goes. With nothing saved, this is the automatic layout.
 * Otherwise saved nodes stay exactly where they are, a new node goes next to an
 * item it's linked to, and a new group with no such link goes to the right.
 */
export function arrangeNodes(
  nodeIds: string[],
  edges: GraphEdge[],
  saved: Readonly<Record<string, Point>>,
  padding: number
): Map<string, Point> {
  const placed = new Map<string, Point>();
  for (const id of nodeIds) {
    if (Object.prototype.hasOwnProperty.call(saved, id)) placed.set(id, saved[id]);
  }
  if (placed.size === 0) return layoutWorld(nodeIds, edges, padding).positions;

  // Repeat, so a chain of new nodes grows outward from the saved ones
  let grew = true;
  while (grew) {
    grew = false;
    for (const id of nodeIds) {
      if (placed.has(id)) continue;
      const edge = edges.find(
        (e) => (e.source === id && placed.has(e.target)) || (e.target === id && placed.has(e.source))
      );
      if (!edge) continue;
      const anchor = placed.get(edge.source === id ? edge.target : edge.source)!;
      placed.set(id, freeSpotAround(anchor, [...placed.values()]));
      grew = true;
    }
  }

  const rest = nodeIds.filter((id) => !placed.has(id));
  if (rest.length > 0) {
    const group = layoutWorld(
      rest,
      edges.filter((e) => rest.includes(e.source) && rest.includes(e.target)),
      0
    );
    const taken = [...placed.values()];
    const left = Math.max(...taken.map((p) => p.x)) + NEW_NODE_DISTANCE;
    const top = Math.min(...taken.map((p) => p.y));
    for (const [id, point] of group.positions) {
      placed.set(id, { x: left + point.x, y: top + point.y });
    }
  }
  return placed;
}
