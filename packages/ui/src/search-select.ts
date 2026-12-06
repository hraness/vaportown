// The select is the source of options and committed form value. Searching and
// moving the active option are local to the popup until the listener chooses.
const fold = (text: string) => text.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase().trim();

function relevance(label: string, query: string): number {
  if (label === query) return 0;
  if (label.startsWith(query)) return 1;
  const at = label.indexOf(query);
  if (at >= 0) return 2 + at / (label.length + 1);
  let next = 0, first = -1, gaps = 0, prior = -1;
  for (const char of query) {
    if (char === " ") continue;
    const i = label.indexOf(char, next);
    if (i < 0) return Infinity;
    if (first === -1) first = i;
    else gaps += i - prior - 1;
    prior = i;
    next = i + 1;
  }
  return 4 + gaps + first / (label.length + 1);
}

interface Choice {
  label: string;
  group: string;
}

/** Stable source order for equal scores. Subsequence matching accepts “ctyp” for City pop. */
export function matchingChoices<T extends Choice>(choices: readonly T[], text: string): T[] {
  const query = fold(text);
  if (!query) return [...choices];
  return choices.map(choice => {
    const label = fold(choice.label);
    const groupScore = choice.group ? relevance(fold(choice.group) + " " + label, query) : Infinity;
    return {choice, score: Math.min(relevance(label, query), 10 + groupScore)};
  }).filter(hit => Number.isFinite(hit.score)).sort((a, b) => a.score - b.score).map(hit => hit.choice);
}

interface Row extends Choice {
  option: HTMLOptionElement;
  disabled: boolean;
}

let sequence = 0;

const controls = "select, button, input, textarea, a[href]";

function labelText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (node instanceof Element && node.matches(controls + ", [aria-hidden=true]")) return "";
  return Array.from(node.childNodes, labelText).join("");
}

function nameFor(select: HTMLSelectElement): string {
  const labelled = select.getAttribute("aria-labelledby")?.split(/\s+/)
    .map(id => select.ownerDocument.getElementById(id)?.textContent?.trim()).filter(Boolean).join(" ");
  if (labelled) return labelled;
  if (select.ariaLabel) return select.ariaLabel;
  return [...select.labels].map(label => labelText(label).trim()).filter(Boolean).join(" ") || select.name || "Options";
}

export function enhanceSelect(select: HTMLSelectElement) {
  const doc = select.ownerDocument;
  const win = doc.defaultView!;
  const id = `ui-select-${++sequence}`;
  const trigger = doc.createElement("button");
  const caption = doc.createElement("span");
  trigger.type = "button";
  trigger.className = "ui-select-trigger";
  trigger.append(caption);
  trigger.dataset.selectFor = select.id || id;
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-expanded", "false");
  select.after(trigger);
  const originallyHidden = select.hidden;
  select.dataset.uiSelectSource = "";
  select.hidden = true;

  const popup = doc.createElement("div");
  popup.className = "ui-select-popup";
  popup.id = id;
  popup.setAttribute("role", "dialog");
  popup.popover = "manual";
  const header = doc.createElement("div");
  header.className = "ui-select-header";
  const input = doc.createElement("input");
  input.type = "text";
  input.autocomplete = "off";
  input.autocapitalize = "off";
  input.spellcheck = false;
  input.enterKeyHint = "done";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  const list = doc.createElement("div");
  list.className = "ui-select-list";
  list.id = id + "-list";
  list.setAttribute("role", "listbox");
  input.setAttribute("aria-controls", list.id);
  const dismiss = doc.createElement("button");
  dismiss.className = "ui-select-dismiss";
  dismiss.type = "button";
  dismiss.textContent = "×";
  dismiss.tabIndex = -1;
  dismiss.setAttribute("aria-label", "Close options");
  const status = doc.createElement("div");
  status.className = "ui-select-status";
  status.setAttribute("role", "status");
  header.append(input, dismiss);
  popup.append(header, list, status);

  let rows: Row[] = [], nodes: HTMLElement[] = [], active = -1, name = "";
  let openListeners: AbortController | undefined, frame = 0;
  const lifetime = new AbortController();
  const bound = {signal: lifetime.signal};

  function place() {
    const visual = win.visualViewport;
    const width = visual?.width ?? win.innerWidth, height = visual?.height ?? win.innerHeight;
    const left = visual?.offsetLeft ?? 0, top = visual?.offsetTop ?? 0;
    const anchor = trigger.getBoundingClientRect(), gap = 6, gutter = 8;
    const sheet = width <= 600 && win.matchMedia("(pointer: coarse)").matches;
    const maxWidth = Math.max(1, width - 2 * gutter);
    const popWidth = sheet ? maxWidth : Math.min(maxWidth, Math.max(anchor.width, 272));
    const below = top + height - gutter - anchor.bottom - gap, above = anchor.top - gap - top - gutter;
    const flip = below < 260 && above > below;
    const available = sheet ? height - 2 * gutter : flip ? above : below;
    popup.style.width = popWidth + "px";
    popup.style.maxHeight = Math.max(1, Math.min(sheet ? 380 : 360, available)) + "px";
    const x = Math.min(Math.max(left + gutter, anchor.left), left + width - gutter - popWidth);
    const y = sheet ? top + height - gutter - popup.offsetHeight : flip ? anchor.top - gap - popup.offsetHeight : anchor.bottom + gap;
    popup.style.left = (sheet ? left + gutter : x) + "px";
    popup.style.top = Math.max(top + gutter, Math.min(y, top + height - gutter - popup.offsetHeight)) + "px";
  }
  function schedulePlace() {
    if (!frame) frame = win.requestAnimationFrame(() => { frame = 0; if (openListeners) place(); });
  }
  function activate(index: number, reveal = true) {
    if (active >= 0) nodes[active]?.removeAttribute("data-active");
    active = index;
    const node = nodes[index];
    if (!node) { input.removeAttribute("aria-activedescendant"); return; }
    node.dataset.active = "true";
    input.setAttribute("aria-activedescendant", node.id);
    // Scroll the list alone. Scrolling the page underneath can move the trigger.
    if (reveal) {
      const box = node.getBoundingClientRect(), bounds = list.getBoundingClientRect();
      if (box.top < bounds.top) list.scrollTop += box.top - bounds.top;
      else if (box.bottom > bounds.bottom) list.scrollTop += box.bottom - bounds.bottom;
    }
  }
  function render(preferred: HTMLOptionElement | undefined = undefined) {
    const options = Array.from(select.options, option => {
      const group = option.closest("optgroup");
      return {option, label: option.label, group: group?.label ?? "", disabled: option.disabled || !!group?.disabled};
    }).filter(row => !row.option.hidden && !row.option.closest("optgroup[hidden]"));
    rows = matchingChoices(options, input.value);
    const fragment = doc.createDocumentFragment();
    nodes = [];
    let groupName = "", parent: HTMLElement | DocumentFragment = fragment;
    for (const [index, row] of rows.entries()) {
      if (row.group !== groupName) {
        groupName = row.group;
        if (groupName) {
          const group = doc.createElement("div");
          group.setAttribute("role", "group");
          group.setAttribute("aria-label", groupName);
          const heading = doc.createElement("div");
          heading.className = "ui-select-group";
          heading.setAttribute("aria-hidden", "true");
          heading.textContent = groupName;
          group.append(heading);
          fragment.append(group);
          parent = group;
        } else parent = fragment;
      }
      const node = doc.createElement("div");
      node.setAttribute("role", "option");
      node.setAttribute("aria-label", row.label);
      node.setAttribute("aria-selected", String(row.option.selected));
      if (row.disabled) node.setAttribute("aria-disabled", "true");
      node.id = list.id + "-" + row.option.index;
      node.dataset.value = row.option.value;
      node.dataset.index = String(index);
      node.textContent = row.label;
      parent.append(node);
      nodes.push(node);
    }
    list.replaceChildren(fragment);
    status.textContent = rows.length ? rows.length + (rows.length === 1 ? " option" : " options") : "No matching options";
    status.classList.toggle("is-empty", !rows.length);
    const preferredIndex = rows.findIndex(row => !row.disabled && row.option === preferred);
    activate(preferredIndex < 0 ? rows.findIndex(row => !row.disabled) : preferredIndex, false);
    place();
    activate(active);
  }
  function close(restoreFocus: boolean) {
    if (!openListeners) return;
    openListeners.abort();
    openListeners = undefined;
    win.cancelAnimationFrame(frame);
    frame = 0;
    popup.hidePopover?.();
    popup.remove();
    trigger.removeAttribute("aria-controls");
    trigger.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus({preventScroll: true});
  }
  function sync() {
    const chosen = select.selectedOptions[0]?.label ?? "";
    name = nameFor(select);
    const disabled = select.matches(":disabled");
    if (trigger.disabled !== disabled) trigger.disabled = disabled;
    if (caption.textContent !== chosen) caption.textContent = chosen;
    const description = chosen ? name + ": " + chosen : name;
    if (trigger.ariaLabel !== description) trigger.setAttribute("aria-label", description);
    if (openListeners) {
      if (trigger.disabled) close(false);
      else render(input.value ? rows[active]?.option : select.selectedOptions[0]);
    }
  }
  function open(query = "", last = false) {
    if (openListeners || select.matches(":disabled")) return;
    openListeners = new AbortController();
    const whileOpen = {signal: openListeners.signal};
    input.value = query;
    popup.setAttribute("aria-label", name);
    input.setAttribute("aria-label", name);
    input.placeholder = "Filter options…";
    input.setAttribute("aria-expanded", "true");
    list.setAttribute("aria-label", name);
    trigger.setAttribute("aria-controls", id);
    trigger.setAttribute("aria-expanded", "true");
    const style = win.getComputedStyle(trigger);
    for (const token of ["bg", "ink", "muted", "rule", "active"]) {
      popup.style.setProperty("--select-" + token, style.getPropertyValue("--select-" + token));
    }
    // A modal's focus trap and native inertness both require this popup to stay in its scope.
    (select.closest('dialog[open], [role="dialog"][aria-modal="true"]') ?? doc.body).append(popup);
    popup.showPopover?.();
    render(query ? undefined : select.selectedOptions[0]);
    if (last) activate(rows.findLastIndex(row => !row.disabled));
    input.focus({preventScroll: true});
    input.setSelectionRange(query.length, query.length);
    doc.addEventListener("pointerdown", event => {
      if (!event.composedPath().includes(popup) && !event.composedPath().includes(trigger)) close(false);
    }, {capture: true, ...whileOpen});
    doc.addEventListener("focusin", event => {
      if (!event.composedPath().includes(popup) && !event.composedPath().includes(trigger)) close(false);
    }, whileOpen);
    win.addEventListener("resize", schedulePlace, whileOpen);
    win.visualViewport?.addEventListener("resize", schedulePlace, whileOpen);
    win.visualViewport?.addEventListener("scroll", schedulePlace, whileOpen);
    doc.addEventListener("scroll", event => {
      if (!popup.contains(event.target as Node)) schedulePlace();
    }, {capture: true, passive: true, ...whileOpen});
  }

  function choose(index: number) {
    const row = rows[index];
    if (!row || row.disabled) return;
    const changed = select.selectedIndex !== row.option.index;
    select.selectedIndex = row.option.index;
    close(true);
    sync();
    if (changed) {
      select.dispatchEvent(new Event("input", {bubbles: true}));
      select.dispatchEvent(new Event("change", {bubbles: true}));
    }
  }
  function move(direction: number) {
    let index = active + direction;
    while (rows[index]?.disabled) index += direction;
    if (rows[index]) activate(index);
  }
  for (const label of select.labels) {
    label.addEventListener("click", event => {
      if (event.target instanceof Element && !event.target.closest(controls)) {
        event.preventDefault();
        open();
      }
    }, bound);
  }
  trigger.addEventListener("click", () => openListeners ? close(true) : open(), bound);
  trigger.addEventListener("keydown", event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault(); event.stopPropagation();
      open("", event.key === "ArrowUp");
    } else if (event.key.length === 1 && event.key !== " ") {
      event.preventDefault(); event.stopPropagation();
      open(event.key);
    }
  }, bound);
  input.addEventListener("input", event => { if (!(event as InputEvent).isComposing) render(); }, bound);
  input.addEventListener("compositionend", () => render(), bound);
  input.addEventListener("keydown", event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Tab") { close(true); return; }
    if (event.key === "ArrowDown") move(1);
    else if (event.key === "ArrowUp") move(-1);
    else if (event.key === "Enter") choose(active);
    else if (event.key === "Escape") close(true);
    else if (event.key === "Home" && !input.value) activate(rows.findIndex(row => !row.disabled));
    else if (event.key === "End" && !input.value) activate(rows.findLastIndex(row => !row.disabled));
    else return;
    event.preventDefault(); event.stopPropagation();
  }, bound);
  dismiss.addEventListener("click", () => close(true), bound);
  list.addEventListener("mousedown", event => event.preventDefault(), bound);
  list.addEventListener("click", event => {
    const option = (event.target as Element).closest<HTMLElement>('[role="option"]');
    if (option) choose(Number(option.dataset.index));
  }, bound);
  select.addEventListener("change", sync, bound);
  select.form?.addEventListener("reset", () => queueMicrotask(sync), bound);
  const observer = new MutationObserver(sync);
  observer.observe(select, {childList: true, subtree: true, characterData: true, attributes: true});
  sync();
  return {sync, destroy() {
    close(false);
    lifetime.abort();
    observer.disconnect();
    trigger.remove();
    delete select.dataset.uiSelectSource;
    select.hidden = originallyHidden;
  }};
}
