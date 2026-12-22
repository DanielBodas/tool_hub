/**
 * A shared-layout title animation (FLIP). A single visual copy travels between
 * the real title bounds, outside both scrolling containers. An opaque copy of
 * the outgoing workspace dissolves over the live destination on the same
 * timeline, so new cards cannot appear ahead of the travelling title. The
 * persistent application header stays outside both layers.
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
export function playTitleMotion(from: TitleSnapshot | null, target: HTMLElement | null, startAt?: number): TitleMotion | null {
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
    if (startAt !== undefined) animation.startTime = startAt;
    // The rejection handler also restores the title if a browser interrupts
    // the animation (e.g. route change or reduced-motion changes).
    void animation.finished.then(clean, clean);
  } catch {
    clean();
    return null;
  }
  return { snapshot: () => finished ? null : captureTitle(moving), cancel: clean };
}

export type OutgoingWorkspace = {
  layer: HTMLElement;
  workspace: HTMLElement;
  restoreTitle: () => void;
  remove: () => void;
};

/**
 * Copy the outgoing pane before React commits the new layout. Keeping an
 * opaque background behind its children makes a true, uninterrupted
 * cross-dissolve: at opacity a, the old view contributes a and the new
 * view contributes (1-a), including every card, heading and empty area.
 */
export function captureOutgoingWorkspace(workspace: HTMLElement | null, title: HTMLElement | null): OutgoingWorkspace | null {
  if (!workspace?.isConnected || typeof workspace.animate !== "function") return null;
  const bounds = workspace.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) return null;
  const layer = workspace.cloneNode(true) as HTMLElement;
  layer.classList.add("admin-outgoing-layer");
  layer.removeAttribute("id");
  layer.removeAttribute("data-cross-transition");
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  Object.assign(layer.style, {
    left: `${bounds.left}px`, top: `${bounds.top}px`,
    width: `${bounds.width}px`, height: `${bounds.height}px`,
    opacity: "1",
  });
  const originals = Array.from(workspace.querySelectorAll("*"));
  const copies = Array.from(layer.querySelectorAll("*"));
  const titleCopy = copies[originals.indexOf(title as Element)] as HTMLElement | undefined;
  const titleOpacity = titleCopy?.style.opacity ?? "";
  if (titleCopy) titleCopy.style.opacity = "0";

  // Preserve current list/detail scroll and controlled input state in the
  // visual copy. It is inert, aria-hidden and never receives user events.
  for (let i = 0; i < copies.length; i++) {
    copies[i].removeAttribute("id");
    if (originals[i] instanceof HTMLInputElement && copies[i] instanceof HTMLInputElement) {
      (copies[i] as HTMLInputElement).value = (originals[i] as HTMLInputElement).value;
      (copies[i] as HTMLInputElement).checked = (originals[i] as HTMLInputElement).checked;
    }
  }
  document.body.appendChild(layer);
  for (let i = 0; i < copies.length; i++) {
    if (originals[i].scrollTop) copies[i].scrollTop = originals[i].scrollTop;
    if (originals[i].scrollLeft) copies[i].scrollLeft = originals[i].scrollLeft;
  }
  return {
    layer, workspace,
    restoreTitle: () => { if (titleCopy) titleCopy.style.opacity = titleOpacity; },
    remove: () => layer.remove(),
  };
}

export function playWorkspaceMotion(outgoing: OutgoingWorkspace | null, from: TitleSnapshot | null, target: HTMLElement | null): TitleMotion | null {
  // Both animations are started in the same frame and tied to the exact
  // same document timeline. The surrounding UI has no separate entrance.
  const currentTime = document.timeline?.currentTime;
  const startAt = typeof currentTime === "number" ? currentTime : undefined;
  const title = playTitleMotion(from, target, startAt);
  if (!outgoing) return title;
  if (!title) outgoing.restoreTitle();
  const { layer, workspace } = outgoing;
  workspace.setAttribute("data-cross-transition", "true");
  let fade: Animation | null = null;
  let done = false;
  function clean() {
    if (done) return;
    done = true;
    outgoing!.remove();
    workspace.removeAttribute("data-cross-transition");
    title?.cancel();
    if (fade && fade.playState !== "finished" && fade.playState !== "idle") fade.cancel();
  }
  try {
    fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: TITLE_MOTION_DURATION, easing: TITLE_MOTION_EASING, fill: "both",
    });
    if (startAt !== undefined) fade.startTime = startAt;
    void fade.finished.then(clean, clean);
  } catch {
    // When the pane animation is unavailable, reveal the destination together
    // with its title rather than leaving an opaque copy or a hidden heading.
    clean();
    return null;
  }
  return { snapshot: () => done ? null : title?.snapshot() ?? null, cancel: clean };
}
