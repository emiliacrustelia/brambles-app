// Fact maps (PLAN §3.4, §8.2): tabs for + − × ÷, the 13 × 13 map with axis titles and legend, a
// cell detail sheet, and a "Show as list" alternative. Reads Q8 (cells) and Q9 (last tries) once per
// focus for all four operations; nothing animates and no timer runs while it is idle.
import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { OPS_ORDER } from '@/engine/facts';
import { isEmptyMap, listOrder, type MapCell } from '@/engine/familiarity';
import type { Op } from '@/engine/game/types';
import { useServices } from '@/features/services';
import { useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { HeatMap, HeatMapLegend } from '@/ui/charts/HeatMap';
import { statusWord, spokenFact, writtenFact } from '@/ui/charts/heatMapText';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Segmented } from '@/ui/primitives/Segmented';
import { Sheet } from '@/ui/primitives/Sheet';
import { Text } from '@/ui/primitives/Text';
import { cellDetail, loadFactMaps, type FactMapData } from './factMapModel';

const f = en.factMap;

export interface FactMapsScreenProps {
  profileId: number;
  initialOp?: Op;
  onBack: () => void;
}

export function FactMapsScreen({ profileId, initialOp = 'add', onBack }: FactMapsScreenProps) {
  const { repos } = useServices();
  const t = useTheme();
  const [op, setOp] = useState<Op>(initialOp);
  const [asList, setAsList] = useState(false);
  const [selected, setSelected] = useState<MapCell | null>(null);
  const { data, loading } = useLoad<FactMapData>(() => loadFactMaps(repos.queries, profileId));

  const cells = data?.[op].cells ?? null;
  const ordered = useMemo(() => (cells && asList ? listOrder(cells) : []), [cells, asList]);
  const onSelect = useCallback((c: MapCell) => setSelected(c), []);
  const detail = selected && data ? cellDetail(selected, data[selected.op].attempts) : null;

  return (
    <Screen scroll>
      <Text variant="title" accessibilityRole="header">
        {f.title}
      </Text>
      <Segmented
        label={f.tabsLabel}
        options={OPS_ORDER.map((o) => ({ value: o, label: f.ops[o] }))}
        value={op}
        onChange={(o) => {
          setOp(o);
          setSelected(null);
        }}
      />
      {loading || !cells ? (
        <Text accessibilityRole="progressbar">{f.loading}</Text>
      ) : (
        <>
          {isEmptyMap(cells) ? <Text testID="fact-map-empty">{f.empty}</Text> : null}
          <Text tone="textMuted" testID="fact-map-summary">
            {f.mapSummary(
              f.opNames[op],
              cells.filter((c) => c.n > 0).length,
              cells.filter((c) => c.status.kind === 'unreliable').length,
            )}
          </Text>
          {/* Before the grid, so screen-reader and switch users reach the 48 pt list without passing 169 cells (§10.1). */}
          <Button label={asList ? f.showMap : f.showList} variant="secondary" onPress={() => setAsList((v) => !v)} />
          {asList ? (
            <View testID="fact-map-list" accessibilityRole="list" style={{ gap: t.spacing.xs }}>
              {ordered.map((c) => (
                <Pressable
                  key={`${c.row}:${c.col}`}
                  accessibilityRole="button"
                  accessibilityLabel={f.listRow(spokenFact(c), statusWord(c.status))}
                  onPress={() => onSelect(c)}
                  style={{
                    minHeight: t.layout.minTapTarget,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingHorizontal: t.spacing.md,
                    borderBottomWidth: t.borderWidths.hairline,
                    borderBottomColor: t.colors.gridLine,
                  }}
                >
                  <Text>{writtenFact(c)}</Text>
                  <Text tone="textMuted">{statusWord(c.status)}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <HeatMap op={op} cells={cells} selected={selected && selected.op === op ? selected : null} onSelect={onSelect} />
          )}
          <HeatMapLegend op={op} />
        </>
      )}
      <Button label={f.back} variant="quiet" onPress={onBack} />
      <Sheet visible={detail !== null} title={detail?.title ?? ''} onClose={() => setSelected(null)}>
        {detail ? (
          <View testID="cell-detail" style={{ gap: t.spacing.sm }}>
            <Text variant="strong">{detail.status}</Text>
            <Text>{detail.rightOf}</Text>
            {detail.usually ? <Text>{detail.usually}</Text> : null}
            {detail.strip.length > 0 ? (
              <View
                accessible
                accessibilityLabel={`${f.lastTries}: ${detail.strip.map((s) => s.word).join(', ')}`}
                testID="cell-strip"
                style={{ flexDirection: 'row', gap: t.spacing.sm }}
              >
                {detail.strip.map((s, i) => (
                  <Text key={i} variant="strong">
                    {s.icon}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
