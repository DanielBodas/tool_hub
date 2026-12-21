/** Keep one workspace indicator stable during a route → client-data handoff. */
export type LoadingClock = {
  now: () => number;
  schedule: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>;
  cancel: (timer: ReturnType<typeof setTimeout>) => void;
};
const clock: LoadingClock = { now: () => Date.now(), schedule: (fn, delay) => setTimeout(fn, delay), cancel: timer => clearTimeout(timer) };
export const LOADING_MIN_VISIBLE_MS = 240;
export const LOADING_SETTLE_MS = 100;

export function createLoadingLatch(onVisible: (visible: boolean) => void, time: LoadingClock = clock) {
  let pending = false;
  let visible = false;
  let shownAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancelHide() {
    if (timer !== undefined) { time.cancel(timer); timer = undefined; }
  }
  return {
    update(next: boolean) {
      if (next === pending) return;
      pending = next;
      cancelHide();
      if (next) {
        if (!visible) { visible = true; shownAt = time.now(); onVisible(true); }
      } else if (visible) {
        timer = time.schedule(() => {
          timer = undefined;
          if (!pending) { visible = false; onVisible(false); }
        }, Math.max(LOADING_SETTLE_MS, LOADING_MIN_VISIBLE_MS - (time.now() - shownAt)));
      }
    },
    dispose() {
      cancelHide();
      pending = false;
      if (visible) { visible = false; onVisible(false); }
    },
  };
}

/** A marker is intentionally visually hidden; only dormant ancestors/markers are ignored. */
export function hasActiveOpeningSignal(content: HTMLElement) {
  return Array.from(content.querySelectorAll<HTMLElement>("[data-tool-opening]")).some(signal => {
    if (signal.hidden || signal.style.display === "none") return false;
    for (let parent = signal.parentElement; parent && parent !== content; parent = parent.parentElement) {
      if (parent.hidden || parent.style.display === "none" || getComputedStyle(parent).display === "none") return false;
    }
    return true;
  });
}
