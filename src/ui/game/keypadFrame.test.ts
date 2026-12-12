import { themeOrder, themes } from '@/theme/themes';
import { KEYPAD_FRAME_HEIGHT, keypadHeight } from './keypadFrame';

describe('keypad frame', () => {
  it('fits every theme\'s keypad', () => {
    for (const id of themeOrder) expect(keypadHeight(themes[id])).toBeLessThanOrEqual(KEYPAD_FRAME_HEIGHT);
  });

  it('equals the tallest theme keypad', () => {
    expect(themeOrder.some((id) => keypadHeight(themes[id]) === KEYPAD_FRAME_HEIGHT)).toBe(true);
  });
});
