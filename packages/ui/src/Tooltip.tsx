import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { createPortal } from "react-dom";
import { Kbd } from "./Kbd.js";

export type TooltipPlacement = "top" | "bottom" | "left" | "right";

export interface TooltipProps {
  readonly label: string;
  readonly shortcut?: string | undefined;
  readonly placement?: TooltipPlacement | undefined;
  readonly delay?: number | undefined;
  readonly children: ReactElement;
}

export function Tooltip({
  label,
  shortcut,
  placement = "bottom",
  delay = 250,
  children,
}: TooltipProps) {
  const tipId = useId();
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  function show() {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setOpen(true), delay);
  }

  function hide() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setOpen(false);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    const anchor = anchorRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;
    const rect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const offset = 8;
    let top = rect.bottom + offset;
    let left = rect.left + (rect.width - tipRect.width) / 2;
    if (placement === "top") {
      top = rect.top - tipRect.height - offset;
    } else if (placement === "left") {
      top = rect.top + (rect.height - tipRect.height) / 2;
      left = rect.left - tipRect.width - offset;
    } else if (placement === "right") {
      top = rect.top + (rect.height - tipRect.height) / 2;
      left = rect.right + offset;
    }
    left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - tipRect.width - 8));
    setCoords({ top, left });
  }, [open, placement]);

  return (
    <span
      ref={anchorRef}
      style={{ display: "inline-flex" }}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      aria-describedby={open ? tipId : undefined}
    >
      {children}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tipRef}
            id={tipId}
            role="tooltip"
            className="ui-tooltip"
            style={{
              position: "fixed",
              top: coords ? `${coords.top}px` : "-9999px",
              left: coords ? `${coords.left}px` : "-9999px",
              zIndex: 70,
              pointerEvents: "none",
            }}
          >
            <span>{label}</span>
            {shortcut && <Kbd keys={shortcut} />}
          </div>,
          document.body,
        )}
    </span>
  );
}
