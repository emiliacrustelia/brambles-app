import { useTheme } from '@/theme/useTheme';
import type { HeatMapCellProps, HeatMapCellRegistry } from '../types';
import { RoundedHeatMapCell } from './RoundedHeatMapCell';
import { CircleHeatMapCell, PebbleHeatMapCell, SquareHeatMapCell } from './ShapedHeatMapCell';

export const HEAT_MAP_CELLS: HeatMapCellRegistry = {
  rounded: RoundedHeatMapCell,
  square: SquareHeatMapCell,
  pebble: PebbleHeatMapCell,
  circle: CircleHeatMapCell,
};

export function HeatMapCell(props: HeatMapCellProps) {
  const Impl = HEAT_MAP_CELLS[useTheme().variants.heatCellShape];
  return <Impl {...props} />;
}
