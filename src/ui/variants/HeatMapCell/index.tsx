import { useTheme } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { HeatMapCellProps, HeatMapCellRegistry } from '../types';
import { HeatMapCellPlaceholder } from './HeatMapCellPlaceholder';
import { RoundedHeatMapCell } from './RoundedHeatMapCell';

// 'rounded' is Sunny Squares' (built in i2-02); the other shapes are placeholders until Increment 3.
export const HEAT_MAP_CELLS: HeatMapCellRegistry = {
  rounded: RoundedHeatMapCell,
  square: HeatMapCellPlaceholder,
  pebble: HeatMapCellPlaceholder,
  circle: HeatMapCellPlaceholder,
};
export const HEAT_MAP_CELL_PLACEHOLDERS = placeholders('HeatMapCell', ['square', 'pebble', 'circle']);

export function HeatMapCell(props: HeatMapCellProps) {
  const Impl = HEAT_MAP_CELLS[useTheme().variants.heatCellShape];
  return <Impl {...props} />;
}
