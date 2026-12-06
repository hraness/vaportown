// One playing tab stages both scores. Other same-origin desks can ask that tab to mix one in.
import {djContext, planTransition, readSubmission} from '../track/dj.mjs';
import {createDjSession} from './dj-session.mjs';
import {asScore} from './text.mjs';
import {check} from '../check.mjs';
import {styleNames} from '../compose/styles.mjs';

const $ = id => document.getElementById(id);
const refusal = reason => ({status: 'rejected', reason});
function rejection(reason) {
  if (reason === 'request-id-conflict') return 'Use a new request ID for a different score.';
  if (reason === 'no-transition-deck') return 'Start a set in the main music player to receive a track.';
  if (reason === 'invalid-request') return 'Check the score and session in the agent brief.';
  return reason || 'The playing tab declined this score.';
}
const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

export function createDjDesk({playback, current, switchTo, generate, announce}) {
  const dialog = $('dj-set');
  let pending = null, lastReceipt = '', lastSecond = -1;
  const getContext = () => {
    const {score, performance, recipe} = current();
    if (!playback.playing || !performance?.sections.length) return null;
    return {...djContext(score, performance, Math.min(performance.seconds, playback.time)), mix: recipe || undefined,
      upNext: pending ? {title: pending.title, phase: pending.phase, strategy: pending.plan.strategy} : null,
      skill: new URL('/music/skill.md', location.origin).href};
  };
  const session = createDjSession({styleNames, getContext, accept: request => queue(request.score, request.mix, 'Submission')});
  function receipt(message) {
    lastReceipt = message;
    $('dj-receipt').textContent = message;
    announce(message);
  }

  function queue(score, recipe, author, syncControls = true) {
    if (!playback.playing) return refusal('Start playback before submitting a track.');
    if (pending) return refusal('A track is already on deck. Submit a new request after it plays.');
    let result, plan;
    try {
      score = asScore(score);
      result = check(score);
      if (!result.performance.events.length) return refusal('The submitted score has no playable notes.');
      plan = planTransition(current().performance, result.performance, {at: playback.time});
    } catch (error) { return refusal(error.message); }
    const next = {score, recipe, author, syncControls, result, plan, phase: 'preparing', title: result.track.title || 'Untitled'};
    pending = next;
    lastReceipt = '';
    try {
      const completion = playback.transition(score, plan);
      Promise.resolve(completion).then(state => {
        if (pending === next) changed(state);
      }, error => {
        if (pending === next) changed({phase: 'failed', reason: error.message});
      });
    } catch (error) { pending = null; refresh(true); return refusal(error.message); }
    if (!playback.transitionState) {
      pending = null;
      refresh(true);
      return refusal('The next track could not be cued. Try again while the current track is playing.');
    }
    refresh(true);
    return {status: 'queued', title: next.title, plan};
  }

  function changed(event) {
    if (!event || !pending) return;
    const phase = event.phase ?? event.status;
    if (!phase || (event.text && event.text !== pending.score)) return;
    if (event.plan) pending.plan = event.plan;
    pending.phase = phase;
    if (phase === 'complete') {
      const next = pending;
      pending = null;
      switchTo(next);
      receipt('Mixed in ' + next.title + '. ' + next.plan.reason + '.');
    } else if (phase === 'cancelled' || phase === 'failed') {
      pending = null;
      receipt(phase === 'cancelled' ? 'Queued mix cancelled.' : (event.message || event.reason || 'The next score could not be cued.'));
    }
    refresh(true);
  }

  function refresh(force = false) {
    if (!dialog.open && !pending && !force) return;
    const second = Math.floor(playback.time);
    if (!force && second === lastSecond) return;
    lastSecond = second;
    const active = current(), plan = pending?.plan;
    $('dj-current').textContent = active.title || 'Untitled';
    $('dj-current-meta').textContent = playback.playing ? active.now + ' · ' + clock(second) : 'Paused';
    const running = pending?.phase === 'mixing';
    const cue = pending ? running ? 'Mixing now' : pending.phase === 'preparing' ? 'Cueing' : plan.delaySeconds > 0 ? 'Next beat' : 'Mix in ' + Math.max(0, Math.ceil(plan.at - playback.time)) + 's' : '';
    $('dj-up-next').textContent = pending ? pending.title : 'No track queued';
    $('dj-plan').textContent = plan ? [cue, plan.reason, Math.round(plan.duration * 10) / 10 + 's overlap'].join(' · ') : '';
    $('dj-state').textContent = pending ? cue + ' · ' + pending.title : '';
    $('dj-cancel').hidden = !pending || running;
    $('dj-make').disabled = !!pending;
    $('dj-make').textContent = playback.playing ? 'Generate & mix' : 'Generate & play';
    $('dj-receipt').textContent = lastReceipt;
    $('newscore').disabled = !!pending;
    $('newscore').textContent = pending ? 'On deck' : playback.playing ? 'Reroll & mix' : 'Reroll & play';
  }

  async function send(score, mix, target) {
    const active = await session.context(target);
    if (active.status !== 'active') {
      receipt(active.status === 'idle' || active.status === 'stale' ? 'That set has ended. Press Play to start this score here.' : 'The playing tab could not receive a track. Try again there.');
      return false;
    }
    return submit({version: 1, sessionId: active.sessionId, requestId: crypto.randomUUID(), score, mix: mix || undefined});
  }
  async function submit(request) {
    const ack = await session.submit(request);
    receipt(ack.status === 'queued' ? 'Queued ' + (ack.title || 'score') + ' in the playing tab.'
      : ack.status === 'stale' ? 'That set has ended. Press Play to start this score here.'
      : ack.status === 'rejected' ? rejection(ack.reason)
      : 'No receipt from the playing tab. Reopen the submission link to retry.');
    return ack;
  }

  $('dj-open').onclick = () => { dialog.showModal(); refresh(true); };
  $('dj-close').onclick = () => dialog.close();
  $('dj-make').onclick = () => generate();
  $('dj-cancel').onclick = () => playback.cancelTransition();
  $('dj-copy').onclick = async () => {
    const active = await session.context();
    if (active.status !== 'active' || !active.context) { receipt('Play a score to start a DJ session.'); return; }
    const json = JSON.stringify(active.context, null, 2);
    try { await navigator.clipboard.writeText(json); receipt('Agent brief copied.'); }
    catch {
      const field = $('dj-brief');
      field.hidden = false; field.value = json; field.focus(); field.select();
      receipt('Select and copy the agent brief.');
    }
  };
  dialog.addEventListener('close', () => { $('dj-brief').hidden = true; $('dj-brief').value = ''; });
  dialog.addEventListener('keydown', event => event.stopPropagation());
  return {
    queue, changed, refresh, send, submit, session,
    get pending() { return pending !== null; },
    receipt,
  };
}

// A shell agent can open a receipt URL. This path needs neither WebGL nor an AudioContext.
export function receiveSubmission(url) {
  const request = readSubmission(url);
  if (!request) return false;
  const session = createDjSession({styleNames});
  const preview = new URL(url);
  for (const key of ['submit', 'session', 'id']) preview.searchParams.delete(key);
  $('dj-preview').href = preview.href;
  $('loading-score')?.remove();
  for (const element of document.querySelectorAll('main > :not(#dj-handoff)')) element.hidden = true;
  $('dj-handoff').hidden = false;
  document.title = 'DJ handoff · Vapor Music';
  async function deliver() {
    const result = $('dj-response'), retry = $('dj-retry');
    retry.hidden = true;
    result.textContent = 'Sending to the playing tab…';
    const ack = await session.submit(request);
    result.dataset.status = ack.status;
    if (ack.status === 'queued') result.textContent = 'Queued ' + (ack.title || 'the score') + ' in the playing tab.';
    else if (ack.status === 'stale' || ack.status === 'idle') result.textContent = 'That listening session has ended. Copy a fresh agent brief from the playing tab.';
    else if (ack.status === 'rejected') result.textContent = rejection(ack.reason);
    else { result.textContent = 'The playing tab has not confirmed this handoff.'; retry.hidden = false; }
  }
  $('dj-retry').onclick = deliver;
  addEventListener('pagehide', event => { if (!event.persisted) session.close(); });
  void deliver();
  return true;
}
