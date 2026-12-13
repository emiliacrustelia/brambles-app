// Fact map (PLAN §3.4, §6.8, §9.5): a 13 x 13 View grid of memoised <HeatMapCell> Pressables with
// axis titles per operation, one muted band for ÷ row 0 (no cells, no touch targets, hidden from
// screen readers) and a legend drawn with the same cells. Nothing animates; nothing is timed.
import { memo, useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { AXIS_MAX } from '@/engine/facts';
import type { MapCell } from '@/engine/familiarity';
import type { CellStatus, Op } from '@/engine/game/types';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/primitives/Text';
import { HeatMapCell } from '@/ui/variants';
import { Legend, SWATCH, type LegendItem } from './Legend';
import { cellLabel } from './heatMapText';

const f = en.factMap;
const AXIS = Array.from({ length: AXIS_MAX + 1 }, (_, i) => i);
const MAX_CELL = 40;
const HEADER = 20;

export interface HeatMapProps {
  op: Op;
  cells: readonly MapCell[];
  selected: { row: number; col: number } | null;
  onSelect: (cell: MapCell) => void;
}

function Row({
  op,
  row,
  cells,
  size,
  gap,
  selectedCol,
  handlers,
}: {
  op: Op;
  row: number;
  cells: readonly MapCell[];
  size: number;
  gap: number;
  selectedCol: number | null;
  handlers: ReadonlyMap<MapCell, () => void>;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap, alignItems: 'center' }}>
      <View style={{ width: HEADER }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text variant="caption" tone="textMuted" style={{ textAlign: 'right' }}>
          {row}
        </Text>
      </View>
      {op === 'div' && row === 0 ? (
        <View
          testID="div-zero-band"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: size * (AXIS_MAX + 1) + gap * AXIS_MAX,
            height: size,
            borderRadius: t.radii.heatCell,
            backgroundColor: t.colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="caption" tone="textMuted">
            {f.divZeroBand}
          </Text>
        </View>
      ) : (
        cells.map((c) => (
          <HeatMapCell
            key={c.col}
            status={c.status}
            op={op}
            row={c.row}
            col={c.col}
            size={size}
            selected={selectedCol === c.col}
            onPress={handlers.get(c)}
            accessibilityLabel={cellLabel(c)}
          />
        ))
      )}
    </View>
  );
}
const MemoRow = memo(Row);

export function HeatMapLegend({ op }: { op: Op }) {
  // A fixed size: `layout.gridSize` is the background grid spacing, 0 in Cairn and Lantern Hour, which drew 2 pt dots.
  const swatch = (status: CellStatus, key: string) => (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`legend-swatch-${key}`}>
      <HeatMapCell status={status} op="mul" row={1} col={1} size={SWATCH} accessibilityLabel={key} />
    </View>
  );
  const known = (level: 1 | 2 | 3 | 4 | 5): CellStatus => ({ kind: 'known', level, medianMs: 1, n: 3 });
  const items: LegendItem[] = [
    { key: 'l1', label: f.levelWords[0], icon: '', node: swatch(known(1), 'l1') },
    { key: 'l2', label: f.levelWords[1], icon: '', node: swatch(known(2), 'l2') },
    { key: 'l3', label: f.levelWords[2], icon: '', node: swatch(known(3), 'l3') },
    { key: 'l4', label: f.levelWords[3], icon: '', node: swatch(known(4), 'l4') },
    { key: 'l5', label: f.levelWords[4], icon: '', node: swatch(known(5), 'l5') },
    { key: 'often', label: f.legendOften, icon: '', node: swatch({ kind: 'unreliable', n: 3, misses: 1 }, 'often') },
    { key: 'none', label: f.legendNotTried, icon: '', node: swatch({ kind: 'notTried', n: 0 }, 'none') },
  ];
  if (op === 'div') items.push({ key: 'na', label: f.legendDivZero, icon: '', node: swatch({ kind: 'na' }, 'na') });
  return <Legend items={items} label={`${f.legendLabel}, ${f.legendSlower} to ${f.legendFaster}`} />;
}

export function HeatMap({ op, cells, selected, onSelect }: HeatMapProps) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const gap = 2;
  const avail = width - t.layout.screenPaddingX * 2 - HEADER - gap * (AXIS_MAX + 1);
  const size = Math.max(16, Math.min(MAX_CELL, Math.floor(avail / (AXIS_MAX + 1))));
  const handlers = useMemo(() => new Map(cells.map((c) => [c, () => onSelect(c)] as const)), [cells, onSelect]);
  const rows = useMemo(() => AXIS.map((r) => cells.filter((c) => c.row === r)), [cells]);

  return (
    <View style={{ gap: t.spacing.xs }}>
      <Text variant="caption" tone="textMuted">
        {f.rowAxis[op]}
      </Text>
      <Text variant="caption" tone="textMuted">
        {f.colAxis[op]}
      </Text>
      <View
        style={{ flexDirection: 'row', gap, marginLeft: HEADER + gap }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {AXIS.map((c) => (
          <View key={c} style={{ width: size, alignItems: 'center' }}>
            <Text variant="caption" tone="textMuted">
              {c}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ gap }} testID="fact-map-grid">
        {AXIS.map((r) => (
          <MemoRow
            key={r}
            op={op}
            row={r}
            cells={rows[r]}
            size={size}
            gap={gap}
            selectedCol={selected && selected.row === r ? selected.col : null}
            handlers={handlers}
          />
        ))}
      </View>
    </View>
  );
}
