export type OrbitButtonAction = "hidden" | "orbit" | "lock";

export interface OrbitControlState {
  readonly requireDragToggle: boolean;
  readonly dragEnabled: boolean;
  readonly hasDragged: boolean;
  readonly explicitChoice: boolean | null;
}

export type OrbitControlEvent =
  | { readonly type: "dragged" }
  | { readonly type: "toggle" }
  | { readonly type: "viewport-changed"; readonly isRoomyDesktop: boolean }
  | {
      readonly type: "config-changed";
      readonly requireDragToggle: boolean;
      readonly isRoomyDesktop: boolean;
    };

export const MIN_ORBIT_DRAG_DISTANCE_PX = 4;

export function createOrbitControlState(
  requireDragToggle: boolean,
  isRoomyDesktop: boolean,
): OrbitControlState {
  return {
    requireDragToggle,
    dragEnabled: !requireDragToggle || isRoomyDesktop,
    hasDragged: false,
    explicitChoice: null,
  };
}

export function getOrbitButtonAction(
  state: OrbitControlState,
): OrbitButtonAction {
  if (!state.requireDragToggle) return "hidden";
  if (!state.dragEnabled) return "orbit";
  return state.hasDragged ? "lock" : "hidden";
}

export function stepOrbitControlState(
  state: OrbitControlState,
  event: OrbitControlEvent,
): OrbitControlState {
  switch (event.type) {
    case "dragged": {
      if (!state.dragEnabled || state.hasDragged) {
        return state;
      }
      return {
        ...state,
        hasDragged: true,
      };
    }
    case "toggle": {
      if (!state.requireDragToggle) {
        return state;
      }
      const nextDragEnabled = !state.dragEnabled;
      return {
        ...state,
        dragEnabled: nextDragEnabled,
        hasDragged: false,
        explicitChoice: nextDragEnabled,
      };
    }
    case "viewport-changed": {
      if (!state.requireDragToggle) {
        return state;
      }
      const nextDragEnabled =
        event.isRoomyDesktop && state.explicitChoice !== false;
      const nextHasDragged = nextDragEnabled ? state.hasDragged : false;
      if (
        nextDragEnabled === state.dragEnabled &&
        nextHasDragged === state.hasDragged
      ) {
        return state;
      }
      return {
        ...state,
        dragEnabled: nextDragEnabled,
        hasDragged: nextHasDragged,
      };
    }
    case "config-changed": {
      const nextDragEnabled =
        !event.requireDragToggle ||
        (event.isRoomyDesktop && state.explicitChoice !== false);
      const nextHasDragged =
        event.requireDragToggle && nextDragEnabled ? state.hasDragged : false;
      if (
        event.requireDragToggle === state.requireDragToggle &&
        nextDragEnabled === state.dragEnabled &&
        nextHasDragged === state.hasDragged
      ) {
        return state;
      }
      return {
        ...state,
        requireDragToggle: event.requireDragToggle,
        dragEnabled: nextDragEnabled,
        hasDragged: nextHasDragged,
      };
    }
  }
}
