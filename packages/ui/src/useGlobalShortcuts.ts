import { useEffect, useRef } from "react";
import {
  createShortcutMachineState,
  stepShortcutMachine,
  type ShortcutBinding,
  type ShortcutMachineState,
} from "./shortcuts-machine.js";

export interface ShortcutHandlerBinding extends ShortcutBinding {
  readonly onTrigger: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

export function useGlobalShortcuts(
  bindings: readonly ShortcutHandlerBinding[],
): void {
  const stateRef = useRef<ShortcutMachineState>(createShortcutMachineState());
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;

      const result = stepShortcutMachine(
        stateRef.current,
        {
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
          isEditableTarget: isEditableElement(event.target),
        },
        bindingsRef.current,
        Date.now(),
      );

      stateRef.current = result.state;
      if (result.consumed) {
        event.preventDefault();
      }
      if (result.matchedId) {
        const hit = bindingsRef.current.find((b) => b.id === result.matchedId);
        hit?.onTrigger();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
