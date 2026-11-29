import React, { useEffect, useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useCompetingGestures,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Scan } from 'lucide-react-native';
import { layoutWorld, RelationGraph, WorldLayout } from '../../utils/graph';
import { findNodeAt, fitViewport, minScaleFor, Viewport, zoomAt } from '../../utils/viewport';
import { CATEGORY_COLORS } from './network-graph';
import { NodeDetailsCard } from './node-details-card';

/** Empty space around the outermost nodes, enough for their titles. */
const WORLD_PADDING = 60;
const LABEL_WIDTH = 96;
const EDGE_THICKNESS = 1.5;
const FIT_DURATION = 250;
const LABEL_HEIGHT = 18;
/** A finger that moves further than this is dragging, not tapping. */
const TAP_MAX_DISTANCE = 8;
/** Space kept between the selected node and the top of the details card. */
const CARD_CLEARANCE = 48;
const FADED = 0.18;

const radiusFor = (degree: number) => Math.min(9 + degree * 1.5, 18);

/**
 * Drawn with plain views, not SVG: on Android an SVG is rendered into a single
 * bitmap, which turns blurry when zoomed and gets very large for big graphs.
 */
const GraphDrawing = React.memo(function GraphDrawing({
  graph,
  layout,
  selectedId,
}: {
  graph: RelationGraph;
  layout: WorldLayout;
  selectedId: string | null;
}) {
  // The selected node and the items linked to it; everything else is faded
  const highlighted = new Set<string>(selectedId ? [selectedId] : []);
  for (const { source, target } of graph.edges) {
    if (source === selectedId) highlighted.add(target);
    if (target === selectedId) highlighted.add(source);
  }

  return (
    <>
      {graph.edges.map(({ source, target }) => {
        const a = layout.positions.get(source);
        const b = layout.positions.get(target);
        if (!a || !b) return null;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const connected = source === selectedId || target === selectedId;
        const thickness = connected ? EDGE_THICKNESS * 2 : EDGE_THICKNESS;
        return (
          <View
            key={`${source}-${target}`}
            style={{
              position: 'absolute',
              // Centered between the two nodes, then rotated to join them
              left: (a.x + b.x) / 2 - length / 2,
              top: (a.y + b.y) / 2 - thickness / 2,
              width: length,
              height: thickness,
              backgroundColor: connected ? '#6366F1' : '#CBD5E1',
              opacity: selectedId && !connected ? FADED : 1,
              transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
            }}
          />
        );
      })}
      {graph.nodes.map(({ item, degree }) => {
        const point = layout.positions.get(item.id);
        if (!point) return null;
        const radius = radiusFor(degree);
        const opacity = selectedId && !highlighted.has(item.id) ? FADED : 1;
        return (
          <React.Fragment key={item.id}>
            <View
              style={[
                styles.node,
                {
                  left: point.x - radius,
                  top: point.y - radius,
                  width: radius * 2,
                  height: radius * 2,
                  borderRadius: radius,
                  backgroundColor: CATEGORY_COLORS[item.category],
                  opacity,
                },
                item.id === selectedId && styles.selectedNode,
              ]}
            />
            <Text
              numberOfLines={1}
              allowFontScaling={false}
              style={[
                styles.label,
                { left: point.x - LABEL_WIDTH / 2, top: point.y + radius + 3, opacity },
              ]}
            >
              {item.title}
            </Text>
          </React.Fragment>
        );
      })}
    </>
  );
});

interface ZoomableGraphProps {
  graph: RelationGraph;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onShowDetails: (id: string) => void;
}

/**
 * The network graph with pinch to zoom, drag to move, a button to fit it all on
 * screen, and a details card for the tapped node.
 */
export function ZoomableGraph({ graph, selectedId, onSelect, onShowDetails }: ZoomableGraphProps) {
  const [cardHeight, setCardHeight] = useState(0);
  // A selected item can disappear (deleted or unlinked), which also closes the card
  const selected = graph.nodes.find((n) => n.item.id === selectedId) ?? null;
  const activeId = selected?.item.id ?? null;
  /** Height at the bottom that the details card covers. */
  const covered = selected ? cardHeight : 0;

  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    // A screen that is hidden can report 0; keep the last real size so the view isn't reset
    if (width > 0 && height > 0 && (width !== size.width || height !== size.height)) {
      setSize({ width, height });
    }
  };

  // Lay out again only when the nodes or links change
  const layoutKey = JSON.stringify([graph.nodes.map((n) => n.item.id), graph.edges]);
  const layout = useMemo(() => {
    const [ids, edges] = JSON.parse(layoutKey);
    return layoutWorld(ids, edges, WORLD_PADDING);
  }, [layoutKey]);

  const fit = useMemo(
    () =>
      size.width > 0 ? fitViewport(layout.width, layout.height, size.width, size.height) : null,
    [layout, size]
  );
  const minScale = fit ? minScaleFor(fit.scale) : 1;

  // Where the graph currently is: pan offset and zoom level
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const scale = useSharedValue(1);

  // Start fitted, and fit again if the layout or the screen size changes
  useEffect(() => {
    if (!fit) return;
    offsetX.set(fit.x);
    offsetY.set(fit.y);
    scale.set(fit.scale);
  }, [fit, offsetX, offsetY, scale]);

  const fitToScreen = () => {
    if (!fit) return;
    // Fit into the part of the screen the card doesn't cover
    const target = covered
      ? fitViewport(layout.width, layout.height, size.width, size.height - covered)
      : fit;
    // Same duration for all three, so they move together
    const timing = { duration: FIT_DURATION };
    offsetX.set(withTiming(target.x, timing));
    offsetY.set(withTiming(target.y, timing));
    scale.set(withTiming(target.scale, timing));
  };

  // If the card would hide the selected node, slide the graph up to keep it visible
  useEffect(() => {
    const point = activeId ? layout.positions.get(activeId) : undefined;
    if (!point || !covered) return;
    const overlap = offsetY.get() + point.y * scale.get() - (size.height - covered - CARD_CLEARANCE);
    if (overlap > 0) {
      offsetY.set(withTiming(offsetY.get() - overlap, { duration: FIT_DURATION }));
    }
  }, [activeId, covered, layout, size, offsetY, scale]);

  const selectAt = (screenX: number, screenY: number, current: Viewport) => {
    const targets = graph.nodes.flatMap(({ item, degree }) => {
      const point = layout.positions.get(item.id);
      return point ? [{ id: item.id, ...point, radius: radiusFor(degree) }] : [];
    });
    const label = { width: LABEL_WIDTH, height: LABEL_HEIGHT };
    // Tapping empty space gives null, which closes the card
    onSelect(findNodeAt(targets, current, screenX, screenY, label));
  };

  const pan = usePanGesture({
    // Follow the middle of the fingers, so dragging works during a pinch (Android)
    averageTouches: true,
    onUpdate: (e) => {
      'worklet';
      offsetX.set(offsetX.get() + e.changeX);
      offsetY.set(offsetY.get() + e.changeY);
    },
  });
  const pinch = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      const current = { x: offsetX.get(), y: offsetY.get(), scale: scale.get() };
      const next = zoomAt(current, e.scaleChange, e.focalX, e.focalY, minScale);
      offsetX.set(next.x);
      offsetY.set(next.y);
      scale.set(next.scale);
    },
  });
  const tap = useTapGesture({
    maxDistance: TAP_MAX_DISTANCE,
    onActivate: (e) => {
      'worklet';
      const current = { x: offsetX.get(), y: offsetY.get(), scale: scale.get() };
      scheduleOnRN(selectAt, e.x, e.y, current);
    },
  });
  const panAndPinch = useSimultaneousGestures(pan, pinch);
  // Whichever starts first wins, so dragging or pinching never selects a node
  const gesture = useCompetingGestures(panAndPinch, tap);

  const worldStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: offsetX.get() },
      { translateY: offsetY.get() },
      { scale: scale.get() },
    ],
  }));

  return (
    <View style={styles.fill}>
      <GestureDetector gesture={gesture}>
        <View
          collapsable={false}
          onLayout={onLayout}
          style={styles.viewport}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Network graph of ${graph.nodes.length} items and ${graph.edges.length} relationships`}
        >
          {fit && (
            <Animated.View
              pointerEvents="none"
              style={[styles.world, { width: layout.width, height: layout.height }, worldStyle]}
            >
              <GraphDrawing graph={graph} layout={layout} selectedId={activeId} />
            </Animated.View>
          )}
        </View>
      </GestureDetector>

      <TouchableOpacity
        onPress={fitToScreen}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Fit graph to screen"
        // Sits above the card while it's open
        style={[styles.fitButton, covered > 0 && { bottom: covered + 16 }]}
      >
        <Scan size={20} color="#4F46E5" />
        <Text style={styles.fitLabel}>Fit</Text>
      </TouchableOpacity>

      {selected && (
        <NodeDetailsCard
          node={selected}
          onClose={() => onSelect(null)}
          onShowDetails={() => onShowDetails(selected.item.id)}
          // 12 is the card's gap from the bottom edge
          onLayout={(e) => setCardHeight(e.nativeEvent.layout.height + 12)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  viewport: { flex: 1, overflow: 'hidden' },
  // Scaling from the top left keeps the pan and zoom math simple
  world: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  node: { position: 'absolute', borderWidth: 2, borderColor: '#FFFFFF' },
  selectedNode: { borderWidth: 3, borderColor: '#1E293B' },
  label: {
    position: 'absolute',
    width: LABEL_WIDTH,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
  },
  fitButton: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 999,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 5,
  },
  fitLabel: { color: '#4F46E5', fontSize: 13, fontWeight: '700' },
});
