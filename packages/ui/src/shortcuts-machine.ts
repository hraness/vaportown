export interface KeyEventInput {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly isEditableTarget: boolean;
}

export interface ShortcutBinding {
  readonly id: string;
  /** Examples: "mod+k", "?", "/", "g h", "g d", "shift+f10" */
  readonly keys: string;
  readonly label: string;
  readonly group: string;
  readonly allowInInput?: boolean | undefined;
}

export interface ShortcutMachineState {
  readonly pendingPrefix: string | null;
  readonly pendingSinceMs: number | null;
}

export interface ShortcutStepResult {
  readonly state: ShortcutMachineState;
  readonly matchedId: string | null;
  readonly consumed: boolean;
}

export const DEFAULT_CHORD_TIMEOUT_MS = 800;

export function createShortcutMachineState(): ShortcutMachineState {
  return { pendingPrefix: null, pendingSinceMs: null };
}

function normalizeKeyName(raw: string): string {
  const k = raw.trim();
  if (k === " ") return "space";
  return k.length === 1 ? k.toLowerCase() : k.toLowerCase();
}

interface ParsedCombo {
  readonly mod: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
  readonly key: string;
}

function parseCombo(raw: string): ParsedCombo {
  const parts = raw
    .trim()
    .toLowerCase()
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);

  let mod = false;
  let alt = false;
  let shift = false;
  let key = "";

  for (const part of parts) {
    if (part === "mod" || part === "cmd" || part === "meta" || part === "ctrl") {
      mod = true;
    } else if (part === "alt" || part === "opt" || part === "option") {
      alt = true;
    } else if (part === "shift") {
      shift = true;
    } else {
      key = part;
    }
  }

  return { mod, alt, shift, key };
}

function matchesCombo(event: KeyEventInput, combo: ParsedCombo): boolean {
  const eventKey = normalizeKeyName(event.key);
  if (eventKey !== combo.key) return false;

  const hasMod = event.metaKey || event.ctrlKey;
  if (combo.mod !== hasMod) return false;
  if (combo.alt !== event.altKey) return false;

  // For shifted punctuation like "?" or "/", browsers report shiftKey=true even
  // when the binding is written simply as "?".
  const isShiftedPunctuation =
    combo.key.length === 1 && !/^[a-z0-9]$/.test(combo.key);
  if (!isShiftedPunctuation && combo.shift !== event.shiftKey) {
    return false;
  }

  return true;
}

export function stepShortcutMachine(
  state: ShortcutMachineState,
  event: KeyEventInput,
  bindings: readonly ShortcutBinding[],
  nowMs: number,
  chordTimeoutMs: number = DEFAULT_CHORD_TIMEOUT_MS,
): ShortcutStepResult {
  const eventKey = normalizeKeyName(event.key);

  // Ignore bare modifier presses
  if (
    eventKey === "shift" ||
    eventKey === "meta" ||
    eventKey === "control" ||
    eventKey === "alt"
  ) {
    return { state, matchedId: null, consumed: false };
  }

  const activePrefix =
    state.pendingPrefix !== null &&
    state.pendingSinceMs !== null &&
    nowMs - state.pendingSinceMs <= chordTimeoutMs
      ? state.pendingPrefix
      : null;

  // Escape always cancels a pending chord
  if (eventKey === "escape" && activePrefix !== null) {
    return {
      state: createShortcutMachineState(),
      matchedId: null,
      consumed: true,
    };
  }

  // 1. Check 2-key chords if a prefix is active
  if (activePrefix !== null && !event.metaKey && !event.ctrlKey && !event.altKey) {
    for (const binding of bindings) {
      if (event.isEditableTarget && !binding.allowInInput) continue;
      const steps = binding.keys.trim().toLowerCase().split(/\s+/);
      if (steps.length === 2 && steps[0] === activePrefix && steps[1] === eventKey) {
        return {
          state: createShortcutMachineState(),
          matchedId: binding.id,
          consumed: true,
        };
      }
    }
  }

  // 2. Check single-step bindings (including modifier combos like mod+k)
  for (const binding of bindings) {
    if (event.isEditableTarget && !binding.allowInInput) continue;
    const steps = binding.keys.trim().toLowerCase().split(/\s+/);
    if (steps.length !== 1) continue;
    const combo = parseCombo(steps[0] ?? "");
    if (matchesCombo(event, combo)) {
      return {
        state: createShortcutMachineState(),
        matchedId: binding.id,
        consumed: true,
      };
    }
  }

  // 3. Check if this key starts a 2-key chord
  if (!event.isEditableTarget && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
    const startsChord = bindings.some((binding) => {
      const steps = binding.keys.trim().toLowerCase().split(/\s+/);
      return steps.length === 2 && steps[0] === eventKey;
    });
    if (startsChord) {
      return {
        state: { pendingPrefix: eventKey, pendingSinceMs: nowMs },
        matchedId: null,
        consumed: true,
      };
    }
  }

  return {
    state: createShortcutMachineState(),
    matchedId: null,
    consumed: false,
  };
}

export function formatShortcutKeys(binding: string, isMac = true): readonly string[] {
  const steps = binding.trim().split(/\s+/);
  const tokens: string[] = [];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i] ?? "";
    const parts = step.split("+").filter(Boolean);
    for (const part of parts) {
      const lower = part.toLowerCase();
      if (lower === "mod" || lower === "cmd" || lower === "meta") {
        tokens.push(isMac ? "⌘" : "Ctrl");
      } else if (lower === "ctrl") {
        tokens.push(isMac ? "⌃" : "Ctrl");
      } else if (lower === "alt" || lower === "opt") {
        tokens.push(isMac ? "⌥" : "Alt");
      } else if (lower === "shift") {
        tokens.push(isMac ? "⇧" : "Shift");
      } else if (lower === "escape" || lower === "esc") {
        tokens.push("Esc");
      } else if (lower === "enter") {
        tokens.push("↵");
      } else {
        tokens.push(part.length === 1 ? part.toUpperCase() : part);
      }
    }
  }

  return tokens;
}
