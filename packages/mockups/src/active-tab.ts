export const ACTIVE_TAB_CHANNEL = "vaportown:active-tab";
export const POINTER_MOVE_THROTTLE_MS = 1000;

export type InteractionTrigger =
  | "focus"
  | "pointerdown"
  | "keydown"
  | "wheel"
  | "touchstart"
  | "pointermove";

export type ActiveTabMessage =
  | {
      readonly type: "claim";
      readonly tabId: string;
      readonly ts: number;
      readonly fromYield?: boolean | undefined;
    }
  | {
      readonly type: "yield";
      readonly tabId: string;
    };

export interface TabLeaseState {
  readonly selfId: string;
  readonly visible: boolean;
  readonly active: boolean;
  readonly leaderTabId: string | null;
  readonly lastClaimTs: number;
  readonly claimedFromYield: boolean;
  readonly lastPointerMoveMs: number;
}

export type TabLeaseAction =
  | {
      readonly kind: "interact";
      readonly trigger: InteractionTrigger;
      readonly ts: number;
    }
  | {
      readonly kind: "visibility";
      readonly visible: boolean;
      readonly ts: number;
    }
  | {
      readonly kind: "pagehide";
      readonly ts: number;
    }
  | {
      readonly kind: "pageshow";
      readonly visible: boolean;
      readonly ts: number;
    }
  | {
      readonly kind: "message";
      readonly message: unknown;
      readonly ts: number;
    };

export interface TabLeaseStep {
  readonly state: TabLeaseState;
  readonly broadcast: ActiveTabMessage | null;
}

export function createInitialTabLease(
  selfId: string,
  visible: boolean,
  nowMs: number,
): TabLeaseStep {
  if (visible) {
    return {
      state: {
        selfId,
        visible: true,
        active: true,
        leaderTabId: selfId,
        lastClaimTs: nowMs,
        claimedFromYield: false,
        lastPointerMoveMs: Number.NEGATIVE_INFINITY,
      },
      broadcast: {
        type: "claim",
        tabId: selfId,
        ts: nowMs,
      },
    };
  }

  return {
    state: {
      selfId,
      visible: false,
      active: false,
      leaderTabId: null,
      lastClaimTs: nowMs,
      claimedFromYield: false,
      lastPointerMoveMs: Number.NEGATIVE_INFINITY,
    },
    broadcast: null,
  };
}

function parseIncomingMessage(raw: unknown): ActiveTabMessage | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const candidate = raw as Record<string, unknown>;
  const tabId = candidate["tabId"];
  if (typeof tabId !== "string" || tabId.length === 0) {
    return null;
  }
  const type = candidate["type"];
  if (type === "claim") {
    const ts =
      typeof candidate["ts"] === "number" && Number.isFinite(candidate["ts"])
        ? candidate["ts"]
        : 0;
    const fromYield = candidate["fromYield"] === true ? true : undefined;
    return fromYield
      ? { type: "claim", tabId, ts, fromYield: true }
      : { type: "claim", tabId, ts };
  }
  if (type === "yield") {
    return { type: "yield", tabId };
  }
  return null;
}

export function stepTabLease(
  state: TabLeaseState,
  action: TabLeaseAction,
  pointerMoveThrottleMs: number = POINTER_MOVE_THROTTLE_MS,
): TabLeaseStep {
  switch (action.kind) {
    case "interact": {
      if (!state.visible) {
        return { state, broadcast: null };
      }
      if (action.trigger === "pointermove") {
        if (action.ts - state.lastPointerMoveMs < pointerMoveThrottleMs) {
          return { state, broadcast: null };
        }
      }
      const nextPointerMoveMs =
        action.trigger === "pointermove" ? action.ts : state.lastPointerMoveMs;
      return {
        state: {
          ...state,
          active: true,
          leaderTabId: state.selfId,
          lastClaimTs: action.ts,
          claimedFromYield: false,
          lastPointerMoveMs: nextPointerMoveMs,
        },
        broadcast: {
          type: "claim",
          tabId: state.selfId,
          ts: action.ts,
        },
      };
    }

    case "visibility": {
      if (!action.visible) {
        if (state.active) {
          return {
            state: {
              ...state,
              visible: false,
              active: false,
              leaderTabId: null,
              claimedFromYield: false,
            },
            broadcast: {
              type: "yield",
              tabId: state.selfId,
            },
          };
        }
        if (!state.visible) {
          return { state, broadcast: null };
        }
        return {
          state: {
            ...state,
            visible: false,
            active: false,
            claimedFromYield: false,
          },
          broadcast: null,
        };
      }

      if (!state.visible || (state.leaderTabId === null && !state.active)) {
        return {
          state: {
            ...state,
            visible: true,
            active: true,
            leaderTabId: state.selfId,
            lastClaimTs: action.ts,
            claimedFromYield: false,
          },
          broadcast: {
            type: "claim",
            tabId: state.selfId,
            ts: action.ts,
          },
        };
      }

      return { state, broadcast: null };
    }

    case "pagehide": {
      if (state.active) {
        return {
          state: {
            ...state,
            visible: false,
            active: false,
            leaderTabId: null,
            claimedFromYield: false,
          },
          broadcast: {
            type: "yield",
            tabId: state.selfId,
          },
        };
      }
      if (!state.visible && !state.active) {
        return { state, broadcast: null };
      }
      return {
        state: {
          ...state,
          visible: false,
          active: false,
          claimedFromYield: false,
        },
        broadcast: null,
      };
    }

    case "pageshow": {
      if (!action.visible) {
        return { state, broadcast: null };
      }
      if (!state.visible || (!state.active && state.leaderTabId === null)) {
        return {
          state: {
            ...state,
            visible: true,
            active: true,
            leaderTabId: state.selfId,
            lastClaimTs: action.ts,
            claimedFromYield: false,
          },
          broadcast: {
            type: "claim",
            tabId: state.selfId,
            ts: action.ts,
          },
        };
      }
      return { state, broadcast: null };
    }

    case "message": {
      const msg = parseIncomingMessage(action.message);
      if (msg === null || msg.tabId === state.selfId) {
        return { state, broadcast: null };
      }

      if (msg.type === "claim") {
        if (msg.fromYield === true && state.active && state.claimedFromYield) {
          const incomingTs = msg.ts > 0 ? msg.ts : action.ts;
          const incomingWins =
            incomingTs > state.lastClaimTs ||
            (incomingTs === state.lastClaimTs && msg.tabId > state.selfId);
          if (!incomingWins) {
            return { state, broadcast: null };
          }
        }

        if (!state.active && state.leaderTabId === msg.tabId) {
          return { state, broadcast: null };
        }

        return {
          state: {
            ...state,
            active: false,
            leaderTabId: msg.tabId,
            claimedFromYield: false,
          },
          broadcast: null,
        };
      }

      // msg.type === "yield"
      const isFromCurrentHolder =
        state.leaderTabId === msg.tabId || state.leaderTabId === null;
      if (!isFromCurrentHolder) {
        return { state, broadcast: null };
      }

      if (!state.visible) {
        if (state.leaderTabId === null) {
          return { state, broadcast: null };
        }
        return {
          state: {
            ...state,
            leaderTabId: null,
          },
          broadcast: null,
        };
      }

      if (state.active) {
        return { state, broadcast: null };
      }

      return {
        state: {
          ...state,
          active: true,
          leaderTabId: state.selfId,
          lastClaimTs: action.ts,
          claimedFromYield: true,
        },
        broadcast: {
          type: "claim",
          tabId: state.selfId,
          ts: action.ts,
          fromYield: true,
        },
      };
    }
  }
}

export interface BroadcastChannelLike {
  postMessage(message: ActiveTabMessage): void;
  addEventListener(
    type: "message",
    listener: (event: { readonly data: unknown }) => void,
  ): void;
  removeEventListener(
    type: "message",
    listener: (event: { readonly data: unknown }) => void,
  ): void;
  close(): void;
}

export interface EventTargetLike {
  addEventListener(
    type: string,
    listener: () => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: () => void,
    options?: boolean | EventListenerOptions,
  ): void;
}

export interface ActiveTabEnvironment {
  readonly tabId?: string | undefined;
  readonly now?: (() => number) | undefined;
  readonly isDocumentVisible?: (() => boolean) | undefined;
  readonly createChannel?: ((name: string) => BroadcastChannelLike | null) | undefined;
  readonly windowTarget?: EventTargetLike | null | undefined;
  readonly documentTarget?: EventTargetLike | null | undefined;
  readonly pointerMoveThrottleMs?: number | undefined;
}

export interface ActiveTabCoordinator {
  readonly tabId: string;
  isActive(): boolean;
  getState(): TabLeaseState;
  subscribe(listener: (active: boolean) => void): () => void;
  interact(trigger: InteractionTrigger): void;
  syncVisibility(visible?: boolean): void;
  handlePageHide(): void;
  handlePageShow(visible?: boolean): void;
  receiveMessage(message: unknown): void;
  dispose(): void;
}

function generateTabId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `vt-tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createActiveTabCoordinator(
  env: ActiveTabEnvironment = {},
): ActiveTabCoordinator {
  const tabId = env.tabId ?? generateTabId();
  const now = env.now ?? (() => Date.now());
  const readVisible = env.isDocumentVisible ?? (() => true);
  const throttleMs = env.pointerMoveThrottleMs ?? POINTER_MOVE_THROTTLE_MS;

  let channel: BroadcastChannelLike | null = null;
  if (env.createChannel) {
    try {
      channel = env.createChannel(ACTIVE_TAB_CHANNEL);
    } catch {
      channel = null;
    }
  }

  const post = (msg: ActiveTabMessage | null): void => {
    if (msg === null || channel === null) {
      return;
    }
    try {
      channel.postMessage(msg);
    } catch {
      // Channel may be closed or restricted; local tab state remains authoritative.
    }
  };

  const initial = createInitialTabLease(tabId, readVisible(), now());
  let state = initial.state;
  const listeners = new Set<(active: boolean) => void>();
  let disposed = false;

  const dispatch = (action: TabLeaseAction): void => {
    if (disposed) {
      return;
    }
    const prevActive = state.active;
    const step = stepTabLease(state, action, throttleMs);
    state = step.state;
    post(step.broadcast);
    if (state.active !== prevActive) {
      const nextActive = state.active;
      for (const listener of listeners) {
        listener(nextActive);
      }
    }
  };

  const onChannelMessage = (event: { readonly data: unknown }): void => {
    dispatch({ kind: "message", message: event.data, ts: now() });
  };

  if (channel !== null) {
    channel.addEventListener("message", onChannelMessage);
  }

  // Broadcast initial claim after channel listener is attached (if initially visible).
  post(initial.broadcast);

  const win = env.windowTarget ?? null;
  const doc = env.documentTarget ?? null;

  const onFocus = (): void => dispatch({ kind: "interact", trigger: "focus", ts: now() });
  const onPointerDown = (): void =>
    dispatch({ kind: "interact", trigger: "pointerdown", ts: now() });
  const onKeyDown = (): void =>
    dispatch({ kind: "interact", trigger: "keydown", ts: now() });
  const onWheel = (): void => dispatch({ kind: "interact", trigger: "wheel", ts: now() });
  const onTouchStart = (): void =>
    dispatch({ kind: "interact", trigger: "touchstart", ts: now() });
  const onPointerMove = (): void =>
    dispatch({ kind: "interact", trigger: "pointermove", ts: now() });
  const onPageHide = (): void => dispatch({ kind: "pagehide", ts: now() });
  const onPageShow = (): void =>
    dispatch({ kind: "pageshow", visible: readVisible(), ts: now() });
  const onVisibilityChange = (): void =>
    dispatch({ kind: "visibility", visible: readVisible(), ts: now() });

  const passiveCapture: AddEventListenerOptions = { passive: true, capture: true };
  const captureRemoval: EventListenerOptions = { capture: true };

  if (win !== null) {
    win.addEventListener("focus", onFocus, { passive: true });
    win.addEventListener("pointerdown", onPointerDown, passiveCapture);
    win.addEventListener("keydown", onKeyDown, passiveCapture);
    win.addEventListener("wheel", onWheel, passiveCapture);
    win.addEventListener("touchstart", onTouchStart, passiveCapture);
    win.addEventListener("pointermove", onPointerMove, passiveCapture);
    win.addEventListener("pagehide", onPageHide);
    win.addEventListener("pageshow", onPageShow);
  }

  if (doc !== null) {
    doc.addEventListener("visibilitychange", onVisibilityChange);
  }

  return {
    tabId,
    isActive: () => state.active,
    getState: () => state,
    subscribe(listener: (active: boolean) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    interact(trigger: InteractionTrigger): void {
      dispatch({ kind: "interact", trigger, ts: now() });
    },
    syncVisibility(visible?: boolean): void {
      dispatch({
        kind: "visibility",
        visible: visible ?? readVisible(),
        ts: now(),
      });
    },
    handlePageHide(): void {
      dispatch({ kind: "pagehide", ts: now() });
    },
    handlePageShow(visible?: boolean): void {
      dispatch({
        kind: "pageshow",
        visible: visible ?? readVisible(),
        ts: now(),
      });
    },
    receiveMessage(message: unknown): void {
      dispatch({ kind: "message", message, ts: now() });
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      listeners.clear();
      if (win !== null) {
        win.removeEventListener("focus", onFocus);
        win.removeEventListener("pointerdown", onPointerDown, captureRemoval);
        win.removeEventListener("keydown", onKeyDown, captureRemoval);
        win.removeEventListener("wheel", onWheel, captureRemoval);
        win.removeEventListener("touchstart", onTouchStart, captureRemoval);
        win.removeEventListener("pointermove", onPointerMove, captureRemoval);
        win.removeEventListener("pagehide", onPageHide);
        win.removeEventListener("pageshow", onPageShow);
      }
      if (doc !== null) {
        doc.removeEventListener("visibilitychange", onVisibilityChange);
      }
      if (channel !== null) {
        channel.removeEventListener("message", onChannelMessage);
        try {
          channel.close();
        } catch {
          // Ignore close errors.
        }
      }
    },
  };
}

let browserCoordinator: ActiveTabCoordinator | null = null;

function ensureBrowserCoordinator(): ActiveTabCoordinator | null {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }
  if (browserCoordinator !== null) {
    return browserCoordinator;
  }
  browserCoordinator = createActiveTabCoordinator({
    isDocumentVisible: () => document.visibilityState !== "hidden",
    createChannel: (name) =>
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(name)
        : null,
    windowTarget: window,
    documentTarget: document,
  });
  return browserCoordinator;
}

export function isTabActive(): boolean {
  const coordinator = ensureBrowserCoordinator();
  if (coordinator === null) {
    return true;
  }
  return coordinator.isActive();
}

export function subscribeTabActivity(
  listener: (active: boolean) => void,
): () => void {
  const coordinator = ensureBrowserCoordinator();
  if (coordinator === null) {
    return () => {};
  }
  return coordinator.subscribe(listener);
}

export function resetBrowserTabCoordinatorForTests(): void {
  if (browserCoordinator !== null) {
    browserCoordinator.dispose();
    browserCoordinator = null;
  }
}
