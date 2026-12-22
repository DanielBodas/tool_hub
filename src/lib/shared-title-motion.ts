/** Shared measured-title animation used by administration and route navigation. */
export const TITLE_MOTION_DURATION = 650;
export const TITLE_MOTION_EASING = "cubic-bezier(.42, 0, .35, 1)";
export type TitleSnapshot = {
  x: number; y: number; width: number; height: number; text: string;
  fontFamily: string; fontSize: string; fontWeight: string; fontStyle: string;
  lineHeight: string; letterSpacing: string; color: string;
  textAlign: string; whiteSpace: string; overflowWrap: string; wordBreak: string;
};
export function captureTitle(element: HTMLElement | null, alignToText = false): TitleSnapshot | null {
  if (!element?.isConnected) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const style = window.getComputedStyle(element);
  let x = rect.left, width = rect.width, textAlign = style.textAlign, whiteSpace = style.whiteSpace;
  // A single line may be centred in a wide header or left aligned in a
  // card. Measure the actual lettering to avoid a horizontal jump as the
  // alignment changes. Keep the whole box for wrapping or clipped text.
  if (alignToText && typeof document.createRange === "function") {
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = range.getClientRects();
    const text = lines[0];
    if (lines.length === 1 && text.width > 0 && text.left >= rect.left - 1 && text.right <= rect.right + 1) {
      x = text.left;
      width = text.width;
      textAlign = "left";
      whiteSpace = "nowrap";
    }
  }
  return {
    x, y: rect.top, width, height: rect.height,
    text: element.textContent ?? "",
    fontFamily: style.fontFamily, fontSize: style.fontSize,
    fontWeight: style.fontWeight, fontStyle: style.fontStyle,
    lineHeight: style.lineHeight, letterSpacing: style.letterSpacing,
    color: style.color, textAlign, whiteSpace,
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
export function canAnimateTitle(from: TitleSnapshot | null, to: TitleSnapshot | null, allowTextChange = false) {
  return !!from && !!to && !!from.text && !!to.text && (from.text === to.text || allowTextChange) &&
    from.width > 0 && to.width > 0 && from.height > 0 && to.height > 0 &&
    (Math.abs(from.x - to.x) > .5 || Math.abs(from.y - to.y) > .5 ||
      Math.abs(from.width - to.width) > .5 || from.fontSize !== to.fontSize ||
      from.fontWeight !== to.fontWeight || from.text !== to.text);
}
export type TitleMotion = { snapshot: () => TitleSnapshot | null; cancel: () => void };
export function playTitleMotion(from: TitleSnapshot | null, target: HTMLElement | null, startAt?: number, allowTextChange = false): TitleMotion | null {
  if (!target || !from || typeof target.animate !== "function") return null;
  const to = captureTitle(target, allowTextChange);
  if (!to || !canAnimateTitle(from, to, allowTextChange)) return null;
  const moving = document.createElement("span");
  moving.className = "hub-moving-title";
  moving.setAttribute("aria-hidden", "true");
  const changingText = from.text !== to.text;
  let previousText: HTMLElement | undefined, nextText: HTMLElement | undefined;
  if (changingText) {
    // The catalog uses complete names; the mobile header may abbreviate
    // them. Preserve the old lettering while the title starts moving, then
    // blend into the compact label near the destination.
    previousText = document.createElement("span");
    nextText = document.createElement("span");
    previousText.textContent = from.text;
    nextText.textContent = to.text;
    previousText.className = nextText.className = "hub-moving-title-text";
    Object.assign(previousText.style, { whiteSpace: from.whiteSpace, overflowWrap: from.overflowWrap, wordBreak: from.wordBreak, textAlign: from.textAlign, opacity:"1" });
    Object.assign(nextText.style, { whiteSpace: to.whiteSpace, overflowWrap:to.overflowWrap, wordBreak:to.wordBreak, textAlign: to.textAlign, opacity:"0" });
    moving.append(previousText,nextText);
    moving.style.height = `${Math.ceil(from.height)}px`;
  } else moving.textContent = to.text;
  Object.assign(moving.style, {
    fontFamily: to.fontFamily, fontStyle: to.fontStyle, textAlign: to.textAlign,
    whiteSpace: allowTextChange && !changingText && from.whiteSpace !== to.whiteSpace ? "normal" : to.whiteSpace, overflowWrap: to.overflowWrap, wordBreak: to.wordBreak,
  }, titleKeyframe(from));
  document.body.appendChild(moving);
  const oldOpacity = target.style.opacity;
  target.style.opacity = "0";
  let animation: Animation | null = null;
  const textAnimations: Animation[] = [];
  let finished = false;
  function clean() {
    if (finished) return;
    finished = true;
    target!.style.opacity = oldOpacity;
    moving.remove();
    for (const item of [animation, ...textAnimations]) {
      if (item && item.playState !== "finished" && item.playState !== "idle") item.cancel();
    }
  }
  try {
    const frames = [titleKeyframe(from), titleKeyframe(to)];
    if (changingText) {
      frames[0].height = `${Math.ceil(from.height)}px`;
      frames[1].height = `${Math.ceil(to.height)}px`;
    }
    const options: KeyframeAnimationOptions = { duration: TITLE_MOTION_DURATION, easing: TITLE_MOTION_EASING, fill: "both" };
    animation = moving.animate(frames, options);
    if (startAt !== undefined) animation.startTime = startAt;
    if (previousText && nextText) {
      for (const [element, values] of [[previousText, [1,1,0]], [nextText,[0,0,1]]] as const) {
        const item = element.animate(values.map((opacity,i)=>({opacity,offset:[0,.60,1][i]})), options);
        textAnimations.push(item);
        if (startAt !== undefined) item.startTime = startAt;
        void item.finished.catch(()=>{});
      }
    }
    // The rejection handler also restores the title if a browser interrupts
    // the animation (e.g. route change or reduced-motion changes).
    void animation.finished.then(clean, clean);
  } catch {
    clean();
    return null;
  }
  return { snapshot: () => finished ? null : captureTitle(moving), cancel: clean };
}

