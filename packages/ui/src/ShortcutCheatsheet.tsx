import { useMemo } from "react";
import { Kbd } from "./Kbd.js";
import { NerdGlyph } from "./NerdGlyph.js";
import { ModalSheet } from "./primitives.js";
import type { ShortcutBinding } from "./shortcuts-machine.js";

export interface ShortcutCheatsheetProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly bindings: readonly ShortcutBinding[];
}

export function ShortcutCheatsheet({
  isOpen,
  onOpenChange,
  bindings,
}: ShortcutCheatsheetProps) {
  const grouped = useMemo(() => {
    const map = new Map<string, ShortcutBinding[]>();
    for (const binding of bindings) {
      const list = map.get(binding.group) ?? [];
      list.push(binding);
      map.set(binding.group, list);
    }
    return Array.from(map.entries());
  }, [bindings]);

  return (
    <ModalSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      overlayClassName="ui-modal-overlay"
      modalClassName="ui-modal ui-shortcuts-modal"
      dialogClassName="ui-shortcuts-dialog"
      ariaLabel="Keyboard Shortcuts"
    >
      <div className="ui-shortcuts-head">
        <h2 className="ui-shortcuts-title">
          <NerdGlyph name="keyboard" className="glyph-accent" />
          <span>Keyboard Shortcuts</span>
        </h2>
        <button
          type="button"
          className="ui-icon-btn"
          aria-label="Close shortcuts"
          onClick={() => onOpenChange(false)}
        >
          <NerdGlyph name="close" />
        </button>
      </div>

          <div className="ui-shortcuts-body">
            {grouped.map(([group, items]) => (
              <div key={group} className="ui-shortcuts-group">
                <div className="ui-command-group-label">{group}</div>
                <div className="ui-shortcuts-list">
                  {items.map((item) => (
                    <div key={item.id} className="ui-shortcut-row">
                      <span>{item.label}</span>
                      <Kbd keys={item.keys} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
    </ModalSheet>
  );
}
