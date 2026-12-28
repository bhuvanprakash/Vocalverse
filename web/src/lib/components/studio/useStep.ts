import { useEffect, useRef } from "react";

const open = new Set<number>();
/** The step was opened from outside: a new tab, a bookmark, a link in a message. */
let outside = false;
const at = () => (window.history.state as { step?: number } | null)?.step ?? 0;

/** Gives an open step its own place in the browser's history, so Back closes this one and nothing else. */
export function useStep(level: number, on: boolean, close: () => void) {
  const last = useRef(close);
  last.current = close;
  useEffect(() => {
    if (!on) return;
    open.add(level);
    // A step inside another can open together with it, and then both need a place.
    for (let k = at() + 1; k <= level; k++) window.history.pushState({ ...window.history.state, step: k }, "");
    window.scrollTo(0, 0);
    const moved = () => { if (at() < level) last.current(); };
    window.addEventListener("popstate", moved);
    return () => { open.delete(level); window.removeEventListener("popstate", moved); };
  }, [level, on]);
}

/** A link that opens a step directly: the page is that step, and Back goes to where the link was. */
export function useArrived(inside: boolean) {
  useEffect(() => {
    if (!inside) return;
    outside = performance.getEntriesByType("navigation")[0]?.name === window.location.href && !document.referrer.startsWith(window.location.origin);
    if (!at()) window.history.replaceState({ ...window.history.state, step: 1 }, "");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A place whose step is gone, after a reload, Forward, or coming back from a built scene, is skipped. */
export function useSkipGone() {
  useEffect(() => {
    const skip = () => { const gone = at() - Math.max(0, ...open); if (gone > 0) window.history.go(-gone); };
    skip();
    window.addEventListener("popstate", skip);
    return () => window.removeEventListener("popstate", skip);
  }, []);
}

/** What a Back button on the page does: the same as the browser's. A step opened from outside just closes, so nobody is sent off the site. */
export function stepBack() {
  if (!outside || at() !== 1) return window.history.back();
  outside = false;
  window.history.replaceState({ ...window.history.state, step: 0 }, "");
  window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
}
