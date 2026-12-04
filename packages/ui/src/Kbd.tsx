import { formatShortcutKeys } from "./shortcuts-machine.js";

export interface KbdProps {
  readonly keys?: string | undefined;
  readonly children?: string | undefined;
  readonly className?: string | undefined;
}

function detectIsMac(): boolean {
  if (typeof navigator === "undefined") return true;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

export function Kbd({ keys, children, className }: KbdProps) {
  const isMac = detectIsMac();
  const tokens = keys
    ? formatShortcutKeys(keys, isMac)
    : children
      ? [children]
      : [];

  return (
    <span className={className ? `ui-kbd-group ${className}` : "ui-kbd-group"}>
      {tokens.map((tok, i) => (
        <kbd key={`${tok}-${i}`} className="ui-kbd">
          {tok}
        </kbd>
      ))}
    </span>
  );
}
