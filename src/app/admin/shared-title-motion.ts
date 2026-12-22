/** Admin-local outgoing pane; the moving title is shared by the root shell. */
import { playTitleMotion, TITLE_MOTION_DURATION, TITLE_MOTION_EASING, type TitleSnapshot, type TitleMotion } from "../../lib/shared-title-motion.ts";
export { captureTitle, playTitleMotion, canAnimateTitle, titleKeyframe, TITLE_MOTION_DURATION, TITLE_MOTION_EASING, type TitleSnapshot, type TitleMotion } from "../../lib/shared-title-motion.ts";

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

