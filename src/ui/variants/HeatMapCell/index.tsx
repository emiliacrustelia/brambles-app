import { useTheme } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { HeatMapCellProps, HeatMapCellRegistry } from '../types';
import { HeatMapCellPlaceholder } from './HeatMapCellPlaceholder';

// All four shapes are placeholders until /inc2-02-fact-maps (rounded is Sunny Squares').
export const HEAT_MAP_CELLS: HeatMapCellRegistry = {
  rounded: HeatMapCellPlaceholder,
  square: HeatMapCellPlaceholder,
  pebble: HeatMapCellPlaceholder,
  circle: HeatMapCellPlaceholder,
};
export const HEAT_MAP_CELL_PLACEHOLDERS = placeholders('HeatMapCell', ['rounded', 'square', 'pebble', 'circle']);

export function HeatMapCell(props: HeatMapCellProps) {
  const Impl = HEAT_MAP_CELLS[useTheme().variants.heatCellShape];
  return <Impl {...props} />;
}
