// A plain text control is available immediately, including when the richer editor is offline.
export function scoreEditor(textarea, {warnings, onInput = () => {}, onWarnings = () => {}, onPlay, onClose}) {
  let rich, loading, composing = false, disposed = false;
  function showDiagnostics(list) {
    warnings.replaceChildren(...list.map(d => {
      const row = document.createElement('li');
      if (d.from == null || d.to == null) row.textContent = d.message;
      else {
        const button = document.createElement('button');
        const line = textarea.value.slice(0, d.from).split('\n').length;
        button.type = 'button'; button.className = 'diagnostic-jump';
        button.textContent = 'Line ' + line + ' · ' + d.message;
        button.onclick = () => rich.select(d.from, d.to);
        row.append(button);
      }
      return row;
    }));
    onWarnings(list);
  }
  async function enhance() {
    if (rich || loading || composing || disposed) return;
    loading = true;
    try {
      const {mountEditor} = await import('./editor-view.mjs');
      if (!disposed && !composing) rich = mountEditor(textarea, {onInput, onPlay, onClose, onDiagnostics: showDiagnostics});
    } catch (error) { console.warn('Plain-text score editor active.', error); }
    finally { loading = false; }
  }
  textarea.addEventListener('compositionstart', () => { composing = true; });
  textarea.addEventListener('compositionend', () => { composing = false; enhance(); });
  textarea.addEventListener('input', onInput);
  textarea.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); onPlay(); }
    if (event.key === 'Escape' && onClose) { event.preventDefault(); onClose(); }
  });
  return {
    get enhanced() { return Boolean(rich); },
    show(focus = true) {
      if (rich) {
        if (focus) rich.focusAtStart();
        rich.diagnose();
      } else {
        textarea.setSelectionRange(0, 0);
        if (focus) textarea.focus({preventScroll: true});
        textarea.scrollTo(0, 0);
        enhance();
      }
    },
    setSource(source, reset = false) {
      if (textarea.value !== source) textarea.value = source;
      rich?.setSource(source, reset);
      if (!rich && reset) { textarea.setSelectionRange(0, 0); textarea.scrollTo(0, 0); }
    },
    destroy() { disposed = true; rich?.destroy(); },
  };
}
