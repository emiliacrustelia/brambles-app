// Reduce motion (PLAN §6.9): Reanimated's reading of the OS setting combined with
// AccessibilityInfo, which also reports changes while the screen is open.
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

export function useReduceMotion(): boolean {
  const reanimated = useReducedMotion();
  const [info, setInfo] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()?.then((v) => {
      if (alive) setInfo(v);
    });
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setInfo);
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reanimated || info;
}
