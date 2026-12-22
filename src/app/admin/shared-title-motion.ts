/**
 * A shared-layout title animation (FLIP). A single visual copy travels between
 * the real title bounds, outside both scrolling containers; neither pane nor
 * the persistent application header is animated. The actual destination
 * remains accessible, and is revealed before the visual copy is removed.
 */
export const TITLE_MOTION_DURATION = 650;
export const TITLE_MOTION_EASING = "cubic-bezier(.42, 0, .35, 1)";
export type TitleSnapshot = {
  x: number; y: number; width: number; height: number; text: string;
  fontFamily: string; fontSize: string; fontWeight: string; fontStyle: string;
  lineHeight: string; letterSpacing: string; color: string;
  textAlign: string; whiteSpace: string; overflowWrap: string; wordBreak: string;
};
export function captureTitle(element: HTMLElement | null): TitleSnapshot | null {
  if (!element?.isConnected) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const style = window.getComputedStyle(element);
  return {
    x: rect.left, y: rect.top, width: rect.width, height: rect.height,
    text: element.textContent ?? "",
    fontFamily: style.fontFamily, fontSize: style.fontSize,
    fontWeight: style.fontWeight, fontStyle: style.fontStyle,
    lineHeight: style.lineHeight, letterSpacing: style.letterSpacing,
    color: style.color, textAlign: style.textAlign, whiteSpace: style.whiteSpace,
    overflowWrap: style.overflowWrap, wordBreak: style.wordBreak,
  };
}
export function titleKeyframe(snapshot: TitleSnapshot): Keyframe {
  return {
    transform: `translate3d(${snapshot.x}px, ${snapshot.y}px, 0)`,
    // Round out fractional text metrics, so a word does not wrap one frame
    // earlier than it does in the corresponding real heading.
    width: `${Math.ceil(snapshot.width)}px`,
    fontSize: snapshot.fontSize, fontWeight: snapshot.fontWeight,
    lineHeight: snapshot.lineHeight, letterSpacing: snapshot.letterSpacing,
    color: snapshot.color,
  };
}
export function canAnimateTitle(from: TitleSnapshot | null, to: TitleSnapshot | null) {
  return !!from && !!to && !!from.text && from.text === to.text &&
    from.width > 0 && to.width > 0 && from.height > 0 && to.height > 0 &&
    (Math.abs(from.x - to.x) > .5 || Math.abs(from.y - to.y) > .5 ||
      Math.abs(from.width - to.width) > .5 || from.fontSize !== to.fontSize ||
      from.fontWeight !== to.fontWeight);
}
export type TitleMotion = { snapshot: () => TitleSnapshot | null; cancel: () => void };
export function playTitleMotion(from: TitleSnapshot | null, target: HTMLElement | null): TitleMotion | null {
  if (!target || !from || typeof target.animate !== "function") return null;
  const to = captureTitle(target);
  if (!to || !canAnimateTitle(from, to)) return null;
  const moving = document.createElement("span");
  moving.className = "admin-moving-title";
  moving.setAttribute("aria-hidden", "true");
  moving.textContent = to.text;
  Object.assign(moving.style, {
    fontFamily: to.fontFamily, fontStyle: to.fontStyle, textAlign: to.textAlign,
    whiteSpace: to.whiteSpace, overflowWrap: to.overflowWrap, wordBreak: to.wordBreak,
  }, titleKeyframe(from));
  document.body.appendChild(moving);
  const oldOpacity = target.style.opacity;
  target.style.opacity = "0";
  let animation: Animation | null = null;
  let finished = false;
  function clean() {
    if (finished) return;
    finished = true;
    target!.style.opacity = oldOpacity;
    moving.remove();
    if (animation && animation.playState !== "finished" && animation.playState !== "idle") animation.cancel();
  }
  try {
    animation = moving.animate([titleKeyframe(from), titleKeyframe(to)], {
      duration: TITLE_MOTION_DURATION, easing: TITLE_MOTION_EASING, fill: "both",
    });
    // The rejection handler also restores the title if a browser interrupts
    // the animation (e.g. route change or reduced-motion changes).
    void animation.finished.then(clean, clean);
  } catch {
    clean();
    return null;
  }
  return { snapshot: () => finished ? null : captureTitle(moving), cancel: clean };
}
