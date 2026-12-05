import React, { useMemo, useState } from 'react';
import { View, LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { ItemCategory } from '../../types/models';
import { arrangeNodes, RelationGraph } from '../../utils/graph';
import { fitPoints } from '../../utils/viewport';
import type { SavedPositions } from '../../hooks/useGraphPositions';
import { usePalette } from '../../hooks/usePalette';

export const CATEGORY_COLORS: Record<ItemCategory, string> = {
  link: '#6366F1',
  note: '#F59E0B',
  file: '#10B981',
};

const PADDING = 36;
/** With more nodes than this, only the most linked ones are labelled. */
const LABEL_ALL_LIMIT = 12;
const LABELS_WHEN_CROWDED = 5;
const MAX_LABEL_LENGTH = 14;

const shorten = (title: string) =>
  title.length > MAX_LABEL_LENGTH ? `${title.slice(0, MAX_LABEL_LENGTH - 1).trimEnd()}…` : title;

const radiusFor = (degree: number) => Math.min(7 + degree * 1.5, 14);

interface NetworkGraphProps {
  graph: RelationGraph;
  height: number;
  /** The user's arrangement from the full screen graph, if they have made one. */
  saved: SavedPositions;
}

/**
 * Still (non-interactive) drawing of the saved links between items, arranged like
 * the full screen graph and shrunk to fit.
 */
export function NetworkGraph({ graph, height, saved }: NetworkGraphProps) {
  const colors = usePalette();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  // Lay out again only when the nodes, links or size change, not on every render
  const layoutKey = JSON.stringify([graph.nodes.map((n) => n.item.id), graph.edges]);
  const positions = useMemo(() => {
    const [ids, edges] = JSON.parse(layoutKey);
    if (width === 0 || ids.length === 0) return null;
    // The padding only affects where an automatic layout starts; fitting recenters it
    return fitPoints(arrangeNodes(ids, edges, saved, PADDING), width, height, PADDING);
  }, [layoutKey, saved, width, height]);

  // `nodes` is sorted by link count, so the first ones are the most linked
  const labelCount = graph.nodes.length > LABEL_ALL_LIMIT ? LABELS_WHEN_CROWDED : graph.nodes.length;

  return (
    <View
      onLayout={onLayout}
      style={{ height }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Network graph of ${graph.nodes.length} items and ${graph.edges.length} relationships`}
    >
      {positions && (
        <Svg width={width} height={height}>
          {graph.edges.map(({ source, target }) => {
            const a = positions.get(source)!;
            const b = positions.get(target)!;
            return (
              <Line
                key={`${source}-${target}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={colors.outlineStrong}
                strokeWidth={1.5}
              />
            );
          })}
          {graph.nodes.map(({ item, degree }) => {
            const { x, y } = positions.get(item.id)!;
            return (
              <Circle
                key={item.id}
                cx={x}
                cy={y}
                r={radiusFor(degree)}
                fill={CATEGORY_COLORS[item.category]}
                stroke={colors.card}
                strokeWidth={2}
              />
            );
          })}
          {/* Labels are drawn last so no circle covers them */}
          {graph.nodes.slice(0, labelCount).map(({ item, degree }) => {
            const { x, y } = positions.get(item.id)!;
            return (
              <SvgText
                key={item.id}
                x={x}
                y={y + radiusFor(degree) + 12}
                fontSize={10}
                fontWeight="600"
                fill={colors.textMedium}
                // Anchor inward near the sides so long titles aren't cut off
                textAnchor={x < width * 0.22 ? 'start' : x > width * 0.78 ? 'end' : 'middle'}
              >
                {shorten(item.title)}
              </SvgText>
            );
          })}
        </Svg>
      )}
    </View>
  );
}
