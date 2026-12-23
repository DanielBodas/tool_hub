"use client";
import { useLayoutEffect, useRef } from "react";

export function SingleLineName({ name }: { name: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = box.current!;
    const label = node.firstElementChild as HTMLElement;
    function fit() {
      if (!node.clientWidth) return;
      label.style.fontSize = "";
      const width = label.getBoundingClientRect().width;
      if (width > node.clientWidth) {
        const size = parseFloat(getComputedStyle(node).fontSize);
        label.style.fontSize = Math.max(11, Math.floor(size * (node.clientWidth - 1) / width * 10) / 10) + "px";
      }
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    document.fonts.addEventListener("loadingdone", fit);
    return () => { observer.disconnect(); document.fonts.removeEventListener("loadingdone", fit); };
  }, [name]);
  return <span ref={box} title={name} style={{display:"block", whiteSpace:"nowrap", overflowX:"auto", scrollbarWidth:"none"}}><span style={{display:"inline-block"}}>{name}</span></span>;
}
