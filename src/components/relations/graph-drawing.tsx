/**
 * What the full screen graph looks like. Drawn with plain views, not SVG: on
 * Android an SVG is rendered into a single bitmap, which turns blurry when zoomed
 * and gets very large for big graphs.
 */
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { GraphNode, Point, RelationGraph } from '../../utils/graph';
import { CATEGORY_COLORS } from './network-graph';
import { usePalette } from '../../hooks/usePalette';
import type { Palette } from '../../constants/palette';

export const LABEL_WIDTH = 96;
export const LABEL_HEIGHT = 18;
const EDGE_THICKNESS = 1.5;
const FADED = 0.18;
/** How much a node grows while it is being held, to show it has been picked up. */
const LIFT_SCALE = 1.35;

export const radiusFor = (degree: number) => Math.min(9 + degree * 1.5, 18);

const circleStyle = ({ item }: GraphNode, center: Point, radius: number) => ({
  left: center.x - radius,
  top: center.y - radius,
  width: radius * 2,
  height: radius * 2,
  borderRadius: radius,
  backgroundColor: CATEGORY_COLORS[item.category],
});

const labelPosition = (center: Point, radius: number) => ({
  left: center.x - LABEL_WIDTH / 2,
  top: center.y + radius + 3,
});

/** A line is a thin view centered between its two ends, then rotated to join them. */
function lineBetween(a: Point, b: Point, thickness: number) {
  'worklet';
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return {
    left: (a.x + b.x) / 2 - length / 2,
    top: (a.y + b.y) / 2 - thickness / 2,
    width: length,
    height: thickness,
    transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
  };
}

interface GraphDrawingProps {
  graph: RelationGraph;
  positions: ReadonlyMap<string, Point>;
  selectedId: string | null;
  /** The node being dragged. It and its lines are drawn by `HeldNode` instead. */
  heldId: string | null;
}

/** Everything that stays still. */
export const GraphDrawing = React.memo(function GraphDrawing({
  graph,
  positions,
  selectedId,
  heldId,
}: GraphDrawingProps) {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  // The selected node and the items linked to it; everything else is faded
  const highlighted = new Set<string>(selectedId ? [selectedId] : []);
  for (const { source, target } of graph.edges) {
    if (source === selectedId) highlighted.add(target);
    if (target === selectedId) highlighted.add(source);
  }

  return (
    <>
      {graph.edges.map(({ source, target }) => {
        const a = positions.get(source);
        const b = positions.get(target);
        if (!a || !b || source === heldId || target === heldId) return null;
        const connected = source === selectedId || target === selectedId;
        return (
          <View
            key={`${source}-${target}`}
            style={[
              styles.line,
              lineBetween(a, b, connected ? EDGE_THICKNESS * 2 : EDGE_THICKNESS),
              connected && styles.activeLine,
              selectedId !== null && !connected && styles.faded,
            ]}
          />
        );
      })}
      {graph.nodes.map((node) => {
        const { item, degree } = node;
        const point = positions.get(item.id);
        if (!point || item.id === heldId) return null;
        const radius = radiusFor(degree);
        const faded = selectedId !== null && !highlighted.has(item.id);
        return (
          <React.Fragment key={item.id}>
            <View
              style={[
                styles.node,
                circleStyle(node, point, radius),
                item.id === selectedId && styles.selectedNode,
                faded && styles.faded,
              ]}
            />
            <Text
              numberOfLines={1}
              allowFontScaling={false}
              style={[styles.label, labelPosition(point, radius), faded && styles.faded]}
            >
              {item.title}
            </Text>
          </React.Fragment>
        );
      })}
    </>
  );
});

/** A line from a fixed point to the node being dragged. */
function HeldLine({ from, x, y }: { from: Point; x: SharedValue<number>; y: SharedValue<number> }) {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const style = useAnimatedStyle(() =>
    lineBetween(from, { x: x.get(), y: y.get() }, EDGE_THICKNESS * 2)
  );
  return <Animated.View style={[styles.line, styles.activeLine, style]} />;
}

interface HeldNodeProps {
  graph: RelationGraph;
  positions: ReadonlyMap<string, Point>;
  id: string;
  /** Where the held node is now, in graph coordinates. */
  x: SharedValue<number>;
  y: SharedValue<number>;
}

/**
 * The dragged node and its lines. They follow the shared values on the UI thread,
 * so dragging doesn't re-render the rest of the graph.
 */
export function HeldNode({ graph, positions, id, x, y }: HeldNodeProps) {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const node = graph.nodes.find((n) => n.item.id === id);
  const radius = node ? radiusFor(node.degree) : 0;
  // Drawn around (0, 0) and moved into place
  const moveStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }],
  }));
  if (!node) return null;

  return (
    <>
      {graph.edges.map(({ source, target }) => {
        if (source !== id && target !== id) return null;
        const other = positions.get(source === id ? target : source);
        return other ? <HeldLine key={`${source}-${target}`} from={other} x={x} y={y} /> : null;
      })}
      <Animated.View style={[styles.origin, moveStyle]}>
        <View
          style={[
            styles.node,
            circleStyle(node, { x: 0, y: 0 }, radius),
            styles.selectedNode,
            { transform: [{ scale: LIFT_SCALE }] },
          ]}
        />
        <Text
          numberOfLines={1}
          allowFontScaling={false}
          style={[styles.label, labelPosition({ x: 0, y: 0 }, radius * LIFT_SCALE)]}
        >
          {node.item.title}
        </Text>
      </Animated.View>
    </>
  );
}

const createStyles = (c: Palette) =>
  StyleSheet.create({
  origin: { position: 'absolute', left: 0, top: 0 },
  line: { position: 'absolute', backgroundColor: c.outlineStrong },
  activeLine: { backgroundColor: '#6366F1' },
  node: { position: 'absolute', borderWidth: 2, borderColor: c.card },
  selectedNode: { borderWidth: 3, borderColor: c.text },
  faded: { opacity: FADED },
  label: {
    position: 'absolute',
    width: LABEL_WIDTH,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
    color: c.textMedium,
  },
});
