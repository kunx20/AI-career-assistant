export const HEADROOM_HIDE_AFTER_Y = 80;
export const HEADROOM_SCROLL_DELTA = 10;

/**
 * Pure Headroom visibility calculation for a smart sticky navbar:
 * - Always visible near the top of the page (scrollY <= 80)
 * - Ignores tiny scroll jitter (< 10px delta)
 * - Hides smoothly on downward scroll beyond 80px
 * - Reappears immediately on upward scroll
 */
export function computeHeadroomVisibility(
  lastScrollY: number,
  currentScrollY: number,
  currentlyVisible: boolean
): { visible: boolean; nextLastScrollY: number } {
  const clampedY = Math.max(0, currentScrollY);
  if (clampedY <= HEADROOM_HIDE_AFTER_Y) {
    return { visible: true, nextLastScrollY: clampedY };
  }

  const delta = clampedY - lastScrollY;
  if (Math.abs(delta) < HEADROOM_SCROLL_DELTA) {
    return { visible: currentlyVisible, nextLastScrollY: lastScrollY };
  }

  return {
    visible: delta < 0,
    nextLastScrollY: clampedY,
  };
}
