// This small entry survives a deployment while its former immutable player tree expires.
const entry = document.querySelector('script[data-player]');
try {
  await import(entry.dataset.player);
} catch {
  document.getElementById('loading-score')?.remove();
  document.getElementById('field').hidden = true;
  for (const element of document.querySelectorAll('.semantics, .hud, .panel')) element.hidden = true;
  const notice = document.getElementById('unavailable');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.onclick = () => location.reload();
  retry.textContent = 'Reload score';
  notice.replaceChildren('The player could not load. ', retry);
  notice.hidden = false;
}
