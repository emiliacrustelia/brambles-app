// Reanimated 4's own Jest setup (components project): with its resolver (jest.config.js), the real
// library loads its web implementation, and setUpTests adds the animation matchers and timers.
// Tests that need spies on withTiming or cancelAnimation can still jest.mock test/mocks/reanimated.
import { setUpTests } from 'react-native-reanimated';

setUpTests();
