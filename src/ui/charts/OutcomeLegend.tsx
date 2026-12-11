import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Legend, type LegendItem } from './Legend';
import { outcomeFill } from './outcomeStyle';

/** The outcome legend: ✓ Right, ✕ Wrong, ↷ Skipped and, when `ranOut`, ⏱ Ran out. */
export function OutcomeLegend({ ranOut = false }: { ranOut?: boolean }) {
  const t = useTheme();
  const c = en.charts;
  const items: LegendItem[] = [
    { key: 'right', label: c.right, icon: c.iconRight, swatch: outcomeFill(t, 'right') },
    { key: 'wrong', label: c.wrong, icon: c.iconWrong, swatch: outcomeFill(t, 'wrong') },
    { key: 'skipped', label: c.skipped, icon: c.iconSkipped, swatch: outcomeFill(t, 'skipped') },
  ];
  if (ranOut) items.push({ key: 'ranOut', label: c.ranOut, icon: c.iconRanOut, swatch: outcomeFill(t, 'ranOut') });
  return <Legend items={items} label={c.legend} />;
}
