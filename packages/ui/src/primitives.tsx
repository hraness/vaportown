import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

const focusableSelector =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

function focusableWithin(element: HTMLElement): HTMLElement[] {
  return Array.from(element.querySelectorAll<HTMLElement>(focusableSelector))
    .filter((candidate) => candidate.tabIndex >= 0 && candidate.getClientRects().length > 0 &&
      getComputedStyle(candidate).visibility !== "hidden");
}

interface ModalOwner {
  readonly dialog: HTMLDivElement;
  readonly overlay: HTMLDivElement;
  readonly previousFocus: HTMLElement | null;
  readonly previousZIndex: string;
}

const modalOwners: ModalOwner[] = [];
let originalBodyOverflow = "";
let originalModalFocus: HTMLElement | null = null;

function syncModalOwners() {
  modalOwners.forEach((owner, index) => {
    const covered = index !== modalOwners.length - 1;
    owner.overlay.inert = covered;
    owner.overlay.style.zIndex = String(90 + index);
    owner.dialog.setAttribute("aria-modal", covered ? "false" : "true");
    if (covered) owner.dialog.setAttribute("aria-hidden", "true");
    else owner.dialog.removeAttribute("aria-hidden");
  });
}

export interface ModalSheetProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly overlayClassName: string;
  readonly modalClassName: string;
  readonly dialogClassName: string;
  readonly ariaLabel?: string | undefined;
  readonly ariaLabelledBy?: string | undefined;
  readonly children: ReactNode;
}

export function ModalSheet({
  isOpen,
  onOpenChange,
  overlayClassName,
  modalClassName,
  dialogClassName,
  ariaLabel,
  ariaLabelledBy,
  children,
}: ModalSheetProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const changeRef = useRef(onOpenChange);
  changeRef.current = onOpenChange;

  useLayoutEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    const overlay = overlayRef.current;
    if (!dialog || !overlay) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const owner: ModalOwner = { dialog, overlay, previousFocus,
      previousZIndex: overlay.style.zIndex };
    if (modalOwners.length === 0) {
      originalBodyOverflow = document.body.style.overflow;
      originalModalFocus = previousFocus;
      document.body.style.overflow = "hidden";
    }
    modalOwners.push(owner);
    syncModalOwners();
    (focusableWithin(dialog)[0] ?? dialog).focus();

    function onKeyDown(e: KeyboardEvent) {
      if (modalOwners.at(-1) !== owner) return;
      if (e.key === "Escape") {
        e.preventDefault();
        changeRef.current(false);
      } else if (e.key === "Tab" && dialog) {
        const items = focusableWithin(dialog);
        const first = items[0] ?? dialog;
        const last = items.at(-1) ?? dialog;
        if (items.length === 0 || !dialog.contains(document.activeElement) ||
          (e.shiftKey && document.activeElement === first) ||
          (!e.shiftKey && document.activeElement === last)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
    }
    function onFocusIn(e: FocusEvent) {
      if (modalOwners.at(-1) === owner && !owner.dialog.contains(e.target as Node)) {
        (focusableWithin(owner.dialog)[0] ?? owner.dialog).focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      const wasTop = modalOwners.at(-1) === owner;
      modalOwners.splice(modalOwners.indexOf(owner), 1);
      overlay.inert = false;
      overlay.style.zIndex = owner.previousZIndex;
      dialog.removeAttribute("aria-hidden");
      syncModalOwners();
      const underlying = modalOwners.at(-1);
      if (!underlying) document.body.style.overflow = originalBodyOverflow;
      if (wasTop) {
        const target = underlying
          ? (previousFocus?.isConnected && underlying.dialog.contains(previousFocus)
              ? previousFocus : focusableWithin(underlying.dialog)[0] ?? underlying.dialog)
          : (previousFocus?.isConnected ? previousFocus : originalModalFocus);
        if (target?.isConnected) target.focus();
      }
      if (!underlying) originalModalFocus = null;
    };
  }, [isOpen]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={overlayRef}
      className={overlayClassName}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
    >
      <div className={modalClassName}>
        <div
          ref={dialogRef}
          role="dialog"
          tabIndex={-1}
          aria-modal="true"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          className={dialogClassName}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export interface AnchoredPopoverProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly triggerRef: RefObject<HTMLElement | null>;
  readonly offset?: number | undefined;
  readonly className: string;
  readonly children: ReactNode;
}

export function AnchoredPopover({
  isOpen,
  onOpenChange,
  triggerRef,
  offset = 8,
  className,
  children,
}: AnchoredPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }
    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const popWidth = popoverRef.current?.offsetWidth ?? 240;
      const popHeight = popoverRef.current?.offsetHeight ?? 0;
      const below = Math.max(0, window.innerHeight - rect.bottom - offset - 8);
      const above = Math.max(0, rect.top - offset - 8);
      const opensAbove = popHeight > below && above > below;
      const maxHeight = opensAbove ? above : below;
      const maxLeft = Math.max(8, window.innerWidth - popWidth - 8);
      setCoords({
        top: opensAbove
          ? Math.max(8, rect.top - offset - Math.min(popHeight, maxHeight))
          : Math.max(8, rect.bottom + offset),
        left: Math.min(Math.max(8, rect.left), maxLeft),
        maxHeight,
      });
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, { passive: true });
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition);
    };
  }, [isOpen, triggerRef, offset]);

  useEffect(() => {
    if (!isOpen) return;
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node | null;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      onOpenChange(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (modalOwners.length > 0) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onOpenChange, triggerRef]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={popoverRef}
      className={className}
      style={{
        position: "fixed",
        top: coords ? `${coords.top}px` : "-9999px",
        left: coords ? `${coords.left}px` : "-9999px",
        maxHeight: coords ? `${coords.maxHeight}px` : undefined,
        zIndex: 60,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
