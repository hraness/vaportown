import {finishPendingSettings, importTransfer, readTransfer} from './import.mjs';
import {blendOptions, textureGuides} from '../musicbox/effect-rack.mjs';

const file = document.querySelector('#file'), form = document.querySelector('#confirmation'),
  status = document.querySelector('#status'), open = document.querySelector('#open');
let selected, generation = 0;
const versions = n => n + (n === 1 ? ' saved version' : ' saved versions');
const settings = n => n + (n === 1 ? ' setting' : ' settings');
function guideLabel([name,value]) {
  if (name === 'blend') return 'Style · ' + new Map(blendOptions).get(value);
  const guide = textureGuides.find(item => item.id === name);
  return guide.name + ' · ' + guide.stops[value];
}
const recovered = finishPendingSettings().catch(e => { status.textContent = e.message; });
file.addEventListener('change', async () => {
  const job = ++generation, item = file.files[0];
  selected = null; form.hidden = open.hidden = true; status.textContent = '';
  if (!item) return;
  status.textContent = 'Verifying the saved scores…';
  try {
    await recovered;
    const preview = await readTransfer(item);
    if (job !== generation) return;
    selected = preview;
    const entries = Object.entries(preview.guides);
    document.querySelector('#preview').textContent = versions(preview.rows.length) + ' ready to import.';
    document.querySelector('#guide-list').textContent = entries.map(guideLabel).join(' / ');
    document.querySelector('#preferences').hidden = !entries.length;
    form.reset(); form.hidden = false;
    status.textContent = entries.length ? 'File verified. Choose how to apply its settings.' : 'File verified.';
  } catch (error) { if (job === generation) status.textContent = error.message; }
});
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (!selected || file.disabled) return;
  const button = form.querySelector('button');
  file.disabled = button.disabled = true;
  status.textContent = 'Saving listening history on this device…';
  try {
    const mode = new FormData(form).get('guides');
    const report = await importTransfer(selected, mode);
    status.textContent = versions(report.added) + ' added. ' + report.existing + ' already in your history. ' +
      settings(report.guides) + ' applied.';
    form.hidden = true; open.hidden = false; open.focus();
  } catch (error) { status.textContent = error.message || 'Saving failed. Your file is ready to retry.'; }
  finally { file.disabled = button.disabled = false; }
});
