// Loaded only when editing. The score package owns the vocabulary, source ranges and diagnostics.
import {EditorSelection, EditorState, StateEffect, StateField, Transaction} from '@codemirror/state';
import {Decoration, EditorView, keymap, lineNumbers, highlightActiveLineGutter} from '@codemirror/view';
import {defaultKeymap, history, historyKeymap} from '@codemirror/commands';
import {autocompletion, closeCompletion} from '@codemirror/autocomplete';
import {analyzeScore, completeScore, tokenizeScore} from '../track/language.mjs';

const syntax = StateField.define({
  create: state => highlight(state.doc),
  update: (marks, tr) => tr.docChanged ? highlight(tr.newDoc) : marks,
  provide: field => EditorView.decorations.from(field),
});
function highlight(doc) {
  return Decoration.set(tokenizeScore(doc.toString()).filter(t => t.from < t.to).map(t =>
    Decoration.mark({class: 'score-' + t.kind}).range(t.from, t.to)), true);
}
const report = StateEffect.define();
const problems = StateField.define({
  create: () => Decoration.none,
  update(marks, tr) {
    for (const effect of tr.effects) if (effect.is(report)) {
      return Decoration.set(effect.value.filter(d => d.from != null && d.to > d.from).map(d =>
        Decoration.mark({class: 'score-problem', attributes: {title: d.message}}).range(d.from, d.to)), true);
    }
    return tr.docChanged ? Decoration.none : marks;
  },
  provide: field => EditorView.decorations.from(field),
});

function complete(context) {
  const {from, to, options} = completeScore(context.state.doc.toString(), context.pos);
  if (!options.length || (!context.explicit && from === context.pos)) return null;
  return {from, to, options, filter: false};
}

// A minimal replacement keeps the selection anchored during a rename or an autoplay extension.
function changeBetween(before, after) {
  let start = 0, left = before.length, right = after.length;
  while (start < left && start < right && before[start] === after[start]) start++;
  while (left > start && right > start && before[left - 1] === after[right - 1]) { left--; right--; }
  return {from: start, to: left, insert: after.slice(start, right)};
}

export function mountEditor(textarea, {onInput, onDiagnostics, onPlay, onClose}) {
  const parent = textarea.parentElement;
  let timer, view, hasDiagnostics = false;
  function diagnose() {
    clearTimeout(timer);
    const {diagnostics} = analyzeScore(view.state.doc.toString());
    view.dispatch({effects: report.of(diagnostics)});
    hasDiagnostics = diagnostics.length > 0;
    onDiagnostics(diagnostics);
  }
  const play = () => { onPlay(); return true; };
  const stateFor = doc => EditorState.create({doc, extensions: [
    lineNumbers(), highlightActiveLineGutter(), history(), EditorView.lineWrapping,
    EditorState.tabSize.of(2), syntax, problems,
    EditorView.contentAttributes.of({
      'aria-label': textarea.getAttribute('aria-label'), 'aria-multiline': 'true',
      spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', translate: 'no',
    }),
    EditorView.theme({}, {dark: true}),
    autocompletion({override: [complete], interactionDelay: 0}),
    keymap.of([
      {key: 'Ctrl-Enter', run: play}, {key: 'Meta-Enter', run: play},
      {key: 'Escape', run: view => closeCompletion(view) || (onClose ? (onClose(), true) : false)},
      ...historyKeymap, ...defaultKeymap,
    ]),
    EditorView.updateListener.of(update => {
      if (!update.docChanged) return;
      textarea.value = update.state.doc.toString();
      if (hasDiagnostics) { hasDiagnostics = false; onDiagnostics([]); }
      onInput();
      clearTimeout(timer); timer = setTimeout(diagnose, 160);
    }),
  ]});
  const hadFocus = document.activeElement === textarea;
  const start = textarea.selectionStart, end = textarea.selectionEnd;
  view = new EditorView({state: stateFor(textarea.value), parent});
  function select(from, to = from, focus = true) {
    view.dispatch({selection: EditorSelection.single(from, to),
      effects: EditorView.scrollIntoView(from, from ? {y: 'center'} : {y: 'start', yMargin: 32})});
    if (focus) view.focus();
  }
  try {
    diagnose();
    textarea.hidden = true;
    select(start, end, hadFocus);
  } catch (error) {
    view.destroy();
    textarea.hidden = false;
    throw error;
  }
  return {
    select,
    focusAtStart() {
      select(0);
      view.scrollDOM.scrollTo(0, 0);
      view.requestMeasure();
    },
    setSource(source, reset) {
      if (reset) {
        clearTimeout(timer);
        view.setState(stateFor(source));
        view.scrollDOM.scrollTo(0, 0);
        if (!parent.closest('[hidden]')) diagnose();
      } else if (source !== view.state.doc.toString()) {
        view.dispatch({changes: changeBetween(view.state.doc.toString(), source), annotations: Transaction.addToHistory.of(false)});
      }
    },
    diagnose,
    destroy() { clearTimeout(timer); view.destroy(); },
  };
}
