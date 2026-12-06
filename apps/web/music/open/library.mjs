import {historyLimit, linkTitle, listeningHistory} from './library-state.mjs';
export {renameScore} from './library-state.mjs';

const $ = id => document.getElementById(id);
const calendar = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'});
const hours = new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'});
const colours = ['#8bdbbd', '#f3acc4', '#edc478', '#96c7f5', '#b9adef', '#e8a58d'];

function part(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function thumbnail(row) {
  const mark = part('span', 'heard-mark'), canvas = document.createElement('canvas');
  mark.setAttribute('aria-hidden', 'true');
  canvas.width = 72;
  canvas.height = 36;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = colours[parseInt(row.code, 36) % colours.length];
    for (const [x, pitches] of row.sketch.entries()) {
      for (let pitch = 0; pitch < 12; pitch++) {
        if (pitches & (1 << pitch)) context.fillRect(x * 3, (11 - pitch) * 3, 3, 2);
      }
    }
  }
  const code = part('span', 'heard-code', row.code);
  mark.append(canvas, code);
  return mark;
}

function heardRow(row, onReplay) {
  const item = document.createElement('li'), button = part('button', 'heard-piece');
  button.type = 'button';
  button.dataset.code = row.code;
  const body = part('span', 'heard-body'), name = part('strong', 'heard-title', row.title);
  const day = new Date(row.at), date = part('time', 'heard-time');
  date.dateTime = day.toISOString();
  date.title = day.toLocaleString();
  date.textContent = (day.toDateString() === new Date().toDateString() ? 'Today' : calendar.format(day)) + ' · ' + hours.format(day);
  const length = Math.round(row.seconds);
  const duration = Math.floor(length / 60) + ':' + String(length % 60).padStart(2, '0');
  const facts = [row.recipe, Math.round(row.tempo) + ' bpm', row.key, duration].filter(Boolean).join(' · ');
  body.append(name, part('span', 'heard-facts', facts), date);
  button.append(thumbnail(row), body);
  button.setAttribute('aria-label', ['Play ' + row.title, facts, date.textContent, 'score ' + row.code].join(', '));
  button.onclick = () => onReplay(row.text, row.recipe);
  item.append(button);
  return item;
}

export function createLibrary({onRename, onReplay}) {
  let store;
  try { store = localStorage; } catch { /* this tab can still keep a history */ }
  const archive = listeningHistory(store);
  const rename = document.createElement('dialog'), history = document.createElement('dialog');
  rename.className = history.className = 'library-dialog';
  rename.id = 'rename-piece';
  history.id = 'listening-history';
  rename.setAttribute('aria-labelledby', 'rename-heading');
  history.setAttribute('aria-labelledby', 'history-heading');
  rename.innerHTML = `<form id="name-form">
    <header><h2 id="rename-heading">Rename piece</h2></header>
    <label for="piece-name">Piece name</label>
    <input id="piece-name" type="text" maxlength="80" required autocomplete="off" aria-describedby="name-preview">
    <p class="library-hint" id="name-preview" aria-live="polite"></p>
    <footer><button type="button" id="cancel-name">Cancel</button><button class="primary" id="save-name" type="submit">Save name</button></footer>
  </form>`;
  history.innerHTML = `<header><h2 id="history-heading">Listening history</h2><button type="button" id="close-history">Close</button></header>
    <p class="library-hint" id="history-note"></p><ol id="heard-tracks"></ol>`;
  document.querySelector('main').append(history, rename);

  for (const [control, dialog] of [[$('history'), history], [$('rename'), rename]]) {
    control.setAttribute('aria-haspopup', 'dialog');
    control.setAttribute('aria-controls', dialog.id);
    dialog.addEventListener('keydown', event => event.stopPropagation());
    // A click on the backdrop lands on the dialog itself with coordinates outside its box.
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }

  function renderHistory() {
    const rows = archive.rows();
    $('history-note').textContent = !rows.length ? 'Play a piece to hear it again here.'
      : archive.persistent ? 'Up to ' + historyLimit + ' recent pieces on this device.' : 'Storage is unavailable. New plays stay in this tab.';
    const focused = document.activeElement.closest?.('.heard-piece')?.dataset.code;
    $('heard-tracks').replaceChildren(...rows.map(row => heardRow(row, (score, recipe) => {
      history.close();
      onReplay(score, recipe);
    })));
    if (focused) $('heard-tracks').querySelector('[data-code="' + focused + '"]')?.focus({preventScroll: true});
  }
  $('history').onclick = () => { renderHistory(); history.showModal(); };
  $('close-history').onclick = () => history.close();
  addEventListener('storage', () => { if (history.open) renderHistory(); });

  const input = $('piece-name');
  function preview() {
    const title = linkTitle(input.value);
    $('save-name').disabled = !title || title === archive.current.title;
    $('name-preview').textContent = !title ? 'Use a letter A–Z or a number in the name.'
      : title !== input.value.trim() ? 'Name in the shared link: ' + title : 'The name travels with the shared link.';
  }
  $('rename').onclick = () => {
    input.value = archive.current.title === 'Untitled' ? '' : archive.current.title;
    preview();
    rename.showModal();
    input.select();
  };
  $('cancel-name').onclick = () => rename.close();
  input.oninput = preview;
  $('name-form').onsubmit = event => {
    event.preventDefault();
    if ($('save-name').disabled) return;
    const {score, title} = archive.rename(input.value);
    rename.close();
    onRename(score, title);
  };

  return {
    select(text, track, performance, recipe) {
      if (rename.open) rename.close();
      return archive.select(text, track, performance, recipe);
    },
    revise(text, track, performance) {
      archive.revise(text, track, performance);
      if (history.open) renderHistory();
    },
    heard() { if (archive.heard() && history.open) renderHistory(); },
  };
}
