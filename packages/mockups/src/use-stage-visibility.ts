import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import {
  ACTIVE_TAB_CHANNEL,
  POINTER_MOVE_THROTTLE_MS,
  createActiveTabCoordinator,
  createInitialTabLease,
  isTabActive,
  resetBrowserTabCoordinatorForTests,
  stepTabLease,
  subscribeTabActivity,
  type ActiveTabCoordinator,
  type ActiveTabEnvironment,
  type ActiveTabMessage,
  type BroadcastChannelLike,
  type EventTargetLike,
  type InteractionTrigger,
  type TabLeaseAction,
  type TabLeaseState,
  type TabLeaseStep,
} from "./active-tab.js";

export {
  ACTIVE_TAB_CHANNEL,
  POINTER_MOVE_THROTTLE_MS,
  createActiveTabCoordinator,
  createInitialTabLease,
  isTabActive,
  resetBrowserTabCoordinatorForTests,
  stepTabLease,
  subscribeTabActivity,
  type ActiveTabCoordinator,
  type ActiveTabEnvironment,
  type ActiveTabMessage,
  type BroadcastChannelLike,
  type EventTargetLike,
  type InteractionTrigger,
  type TabLeaseAction,
  type TabLeaseState,
  type TabLeaseStep,
};

function getServerTabActivitySnapshot(): boolean {
  return true;
}

export function useTabActivity(): boolean {
  return useSyncExternalStore(
    subscribeTabActivity,
    isTabActive,
    getServerTabActivitySnapshot,
  );
}

export function useStageVisibility(ref: RefObject<Element | null>): boolean {
  const [inViewport, setInViewport] = useState(false);
  const tabActive = useTabActivity();

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") {
      setInViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) =>
      setInViewport(entry?.isIntersecting ?? false),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);

  return inViewport && tabActive;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return reduced;
}
