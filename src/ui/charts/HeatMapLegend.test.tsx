// Fact-map legend (PLAN §3.4, §10.1): every swatch is a full-size cell in every theme. Found in the
// v0.3 designer screenshots: the legend used `layout.gridSize` (background grid spacing, 0 in Cairn
// and Lantern Hour), so those themes drew 2 pt dots and the legend could not be read.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { ReactNode } from 'react';
import { ThemeContext } from '@/theme/ThemeProvider';
import { themeOrder, themes, type ThemeId } from '@/theme/themes';
import { HeatMapLegend } from './HeatMap';
import { SWATCH } from './Legend';

jest.mock('react-native-reanimated', () => jest.requireActual('../../../test/mocks/reanimated'));

function As({ id, children }: { id: ThemeId; children: ReactNode }) {
  const value = { theme: themes[id], parentChrome: false, locked: false, lockTheme: () => undefined, unlockTheme: () => undefined };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

type Node = { props: { style?: unknown }; children: readonly (Node | string)[] };

/** Depth-first: the first element with a width in its style. */
function sizedFrame(node: Node): ReturnType<typeof StyleSheet.flatten> | undefined {
  const style = StyleSheet.flatten(node.props.style as never);
  if (style?.width !== undefined) return style;
  for (const child of node.children) {
    if (typeof child === 'string') continue;
    const found = sizedFrame(child);
    if (found) return found;
  }
  return undefined;
}

describe('HeatMapLegend', () => {
  it.each(themeOrder)('draws every swatch at the legend size in %s', async (id) => {
    await render(
      <As id={id}>
        <HeatMapLegend op="div" />
      </As>,
    );
    const swatches = screen.getAllByTestId(/^legend-swatch-/, { includeHiddenElements: true });
    expect(swatches).toHaveLength(8);
    for (const swatch of swatches) {
      // The cell's outermost sized element (its frame), whatever the theme's variant.
      const style = sizedFrame(swatch as unknown as Node);
      expect([style?.width, style?.height]).toEqual([SWATCH, SWATCH]);
    }
  });
});
