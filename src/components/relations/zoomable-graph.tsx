import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { arrangeNodes, RelationGraph } from '../../utils/graph';
import type { SavedPositions } from '../../hooks/useGraphPositions';
import {
  boundsOf,
  findNodeAt,
  fitBounds,
  minScaleFor,
  Viewport,
  zoomAt,
} from '../../utils/viewport';
import { GraphDrawing, HeldNode, LABEL_HEIGHT, LABEL_WIDTH, radiusFor } from './graph-drawing';
import { NodeDetailsCard } from './node-details-card';
import { usePalette } from '../../hooks/usePalette';
import type { Palette } from '../../constants/palette';

/** Empty space around the outermost nodes, enough for their titles. */
const WORLD_PADDING = 60;
const FIT_DURATION = 250;
/** A finger that moves further than this is dragging, not tapping. */
const TAP_MAX_DISTANCE = 8;
/** Hold this long without moving to pick up a node. */
const HOLD_TO_DRAG_MS = 350;
/** Space kept between the selected node and the top of the details card. */
const CARD_CLEARANCE = 48;
/** Zoom used to show a search result, unless already zoomed in further. */
const FOCUS_SCALE = 1.3;

/** A node to bring to the middle of the screen. Pass a new object each time. */
export interface FocusRequest {
  id: string;
}

interface ZoomableGraphProps {
  /** Every node and link: used for the layout, so filtering doesn't move anything. */
  graph: RelationGraph;
  /** The part of `graph` that is currently shown. */
  visible: RelationGraph;
  /** The user's arrangement. Empty until they first drag a node. */
  saved: SavedPositions;
  onSavePositions: (updates: SavedPositions) => void;
  focus: FocusRequest | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onShowDetails: (id: string) => void;
}

/**
 * The network graph with pinch to zoom, drag to move, hold to drag a node, a
 * button to fit it all on screen, and a details card for the tapped node.
 */
export function ZoomableGraph({
  graph,
  visible,
  saved,
  onSavePositions,
  focus,
  selectedId,
  onSelect,
  onShowDetails,
}: ZoomableGraphProps) {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [cardHeight, setCardHeight] = useState(0);
  // A selected item can disappear (deleted, unlinked or filtered out), which closes the card
  const selected = visible.nodes.find((n) => n.item.id === selectedId) ?? null;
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

  const layoutKey = JSON.stringify([graph.nodes.map((n) => n.item.id), graph.edges]);
  const hasSaved = Object.keys(saved).length > 0;
  // Saved nodes stay put; without any saved, this is the automatic layout
  const positions = useMemo(() => {
    const [ids, edges] = JSON.parse(layoutKey);
    return arrangeNodes(ids, edges, saved, WORLD_PADDING);
  }, [layoutKey, saved]);

  // Once the user has arranged the graph, a node added later is saved where it
  // first appears, so it doesn't move afterwards either
  useEffect(() => {
    if (!hasSaved) return;
    const added = [...positions].filter(([id]) => !(id in saved));
    if (added.length > 0) onSavePositions(Object.fromEntries(added));
  }, [positions, saved, hasSaved, onSavePositions]);

  // The area that "Fit" shows, which grows if a node is dragged outside it
  const bounds = useMemo(() => boundsOf([...positions.values()], WORLD_PADDING), [positions]);
  const fit = useMemo(
    () => (size.width > 0 ? fitBounds(bounds, size.width, size.height) : null),
    [bounds, size]
  );
  const minScale = fit ? minScaleFor(fit.scale) : 1;

  // Where the graph currently is: pan offset and zoom level
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const scale = useSharedValue(1);

  // Start fitted. Fit again if the screen width changes, if the automatic layout
  // rearranges the nodes, or on reset. A saved arrangement stays where you were looking, and
  // height-only changes (the search keyboard) never reset the zoom.
  const fittedFor = useRef({ width: 0, layout: '', hadSaved: false });
  useEffect(() => {
    if (!fit) return;
    const last = fittedFor.current;
    const widthChanged = last.width !== size.width;
    const rearranged = !hasSaved && (last.layout !== layoutKey || last.hadSaved);
    fittedFor.current = { width: size.width, layout: layoutKey, hadSaved: hasSaved };
    if (!widthChanged && !rearranged) return;
    offsetX.set(fit.x);
    offsetY.set(fit.y);
    scale.set(fit.scale);
  }, [fit, hasSaved, layoutKey, size.width, offsetX, offsetY, scale]);

  const fitToScreen = () => {
    if (!fit) return;
    // Fit into the part of the screen the card doesn't cover
    const target = covered ? fitBounds(bounds, size.width, size.height - covered) : fit;
    // Same duration for all three, so they move together
    const timing = { duration: FIT_DURATION };
    offsetX.set(withTiming(target.x, timing));
    offsetY.set(withTiming(target.y, timing));
    scale.set(withTiming(target.scale, timing));
  };

  // Read through a ref below, so that dropping a node doesn't move the graph
  const positionsRef = useRef(positions);
  useEffect(() => {
    positionsRef.current = positions;
  }, [positions]);

  // A search result is centered in the space above the card. A tapped node only
  // moves if the card would hide it.
  useEffect(() => {
    const point = activeId ? positionsRef.current.get(activeId) : undefined;
    if (!point || !covered) return;
    const timing = { duration: FIT_DURATION };
    if (focus?.id === activeId) {
      const zoom = Math.max(scale.get(), FOCUS_SCALE);
      offsetX.set(withTiming(size.width / 2 - point.x * zoom, timing));
      offsetY.set(withTiming((size.height - covered) / 2 - point.y * zoom, timing));
      scale.set(withTiming(zoom, timing));
      return;
    }
    const overlap = offsetY.get() + point.y * scale.get() - (size.height - covered - CARD_CLEARANCE);
    if (overlap > 0) {
      offsetY.set(withTiming(offsetY.get() - overlap, timing));
    }
  }, [activeId, covered, focus, layoutKey, size, offsetX, offsetY, scale]);

  /** What a finger can hit: the shown nodes, where they are now. */
  const targets = visible.nodes.flatMap(({ item, degree }) => {
    const point = positions.get(item.id);
    return point ? [{ id: item.id, x: point.x, y: point.y, radius: radiusFor(degree) }] : [];
  });
  const labelSize = { width: LABEL_WIDTH, height: LABEL_HEIGHT };

  const selectAt = (screenX: number, screenY: number, current: Viewport) => {
    // Tapping empty space gives null, which closes the card
    onSelect(findNodeAt(targets, current, screenX, screenY, labelSize));
  };

  // --- Dragging a node ---
  // `holding` is read on the UI thread; `heldId` redraws the graph around it
  const holding = useSharedValue<string | null>(null);
  const [heldId, setHeldId] = useState<string | null>(null);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);

  const dropNode = (id: string, x: number, y: number) => {
    // The whole arrangement is saved, so no other node shifts later. Saving updates
    // the positions immediately, so the node doesn't flash at its old spot.
    onSavePositions({ ...Object.fromEntries(positions), [id]: { x, y } });
    setHeldId(null);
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
  // Starts only after holding still. Moving sooner, or using two fingers, cancels
  // it and leaves the gesture to pan and pinch.
  const holdAndDrag = usePanGesture({
    activateAfterLongPress: HOLD_TO_DRAG_MS,
    maxPointers: 1,
    onActivate: (e) => {
      'worklet';
      const current = { x: offsetX.get(), y: offsetY.get(), scale: scale.get() };
      const id = findNodeAt(targets, current, e.x, e.y, labelSize);
      const target = targets.find((t) => t.id === id);
      if (!target) return;
      holding.set(target.id);
      dragX.set(target.x);
      dragY.set(target.y);
      scheduleOnRN(setHeldId, target.id);
    },
    onUpdate: (e) => {
      'worklet';
      if (holding.get() === null) {
        // Held on empty space: drag the whole graph as usual
        offsetX.set(offsetX.get() + e.changeX);
        offsetY.set(offsetY.get() + e.changeY);
        return;
      }
      // Finger movement is in screen points; the node lives in graph coordinates
      dragX.set(dragX.get() + e.changeX / scale.get());
      dragY.set(dragY.get() + e.changeY / scale.get());
    },
    // Runs however the gesture ends, including when it is interrupted
    onFinalize: () => {
      'worklet';
      const id = holding.get();
      if (id === null) return;
      holding.set(null);
      scheduleOnRN(dropNode, id, dragX.get(), dragY.get());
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
  const gesture = useCompetingGestures(panAndPinch, holdAndDrag, tap);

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
          accessibilityLabel={`Network graph of ${visible.nodes.length} items and ${visible.edges.length} relationships`}
        >
          {fit && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.world,
                { width: bounds.x + bounds.width, height: bounds.y + bounds.height },
                worldStyle,
              ]}
            >
              <GraphDrawing
                graph={visible}
                positions={positions}
                selectedId={activeId}
                heldId={heldId}
              />
              {heldId !== null && (
                <HeldNode
                  graph={visible}
                  positions={positions}
                  id={heldId}
                  x={dragX}
                  y={dragY}
                />
              )}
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

const createStyles = (c: Palette) =>
  StyleSheet.create({
  fill: { flex: 1 },
  viewport: { flex: 1, overflow: 'hidden' },
  // Scaling from the top left keeps the pan and zoom math simple
  world: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
  fitButton: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.card,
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
