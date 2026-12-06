import {createDjSession} from '../../open/dj-session.mjs';
import {Score, fallbackPlan} from '../../score.mjs';
import {performEntry, pitchName} from './score-edits.mjs';
import {barEffects} from './effect-moves.mjs';
import {feedLimit, phraseEdits} from './edit-feed.mjs';
import {namingCue} from './titles.mjs';
import {makeInstrument, environmentRegions} from '../../sound.mjs';
import {shoreOrigin} from './environment-timeline.mjs';
import {environmentReading, environmentWindow} from './environment-lane.mjs';
import {rehearsalContext, phrasePrint} from './phrase-dialogue.mjs';
import {guideEditions, selectedGuides} from './guide-preferences.mjs';
import {timbres} from './forms.mjs';
import {groupOf} from './production.mjs';

// These are the words stored in the signed take. A rhythm cue can precede the
// next sixteen-bar change, so its label stays separate from the realized bar.
const cues = [
  ['rhythm', 'Drum figure', [4, 1, 5]],
  ['timing', 'Swing feel', [4, 0, 1, 5, 9]],
  ['bassColor', 'Bass colour', [5]],
  ['vowel', 'Choir vowel', [7]],
  ['touch', 'String touch', [0]],
  ['bow', 'Bowed phrase', [6]],
  ['bass', 'Bass motion', [5, 9]],
  ['space', 'Room', [0, 2, 3, 4, 7, 8]],
  ['pickup', 'Pickup', [0, 2, 5]],
  ['figure', 'Melodic shape', [0, 8]],
  ['a', 'First step', [0]],
  ['b', 'Second step', [0]],
  ['answer', 'Reply', [0]],
  ['color', 'Harmony', [1, 6, 7]]
];
const guideSetters = {blend: 'setBlend', harmony: 'setHarmony', density: 'setDensity', atmosphere: 'setAtmosphere'};
function writtenGuides(score) {
  return selectedGuides(score, score.edition);
}
const themeActions = {recall: 'Recall the theme', displace: 'Displace the rhythm', fragment: 'Fragment the theme',
  sequence: 'Sequence the pitches', stretch: 'Stretch the rhythm'};
const arrivals = {'Half cadence': 'Linger on the dominant', 'Deceptive arrival': 'Interrupt the resolution',
  'Plagal arrival': 'Resolve to the tonic'};
export function performedDirections(bar) {
  if (!bar?.motif || bar.edition < 17) return [];
  const {technique, stage} = bar.motif, rows = [];
  const notes = bar.notes.filter(n => n.motifRole === 'subject' || n.motifRole === 'answer');
  if (notes.length) {
    const quote = notes.some(n => n.motifSourcePitch !== undefined);
    const value = quote ? 'Echo the previous theme' : stage === 'statement' && technique === 'recall'
      ? 'Introduce the theme' : themeActions[technique];
    if (value) rows.push({key: 'theme', label: 'Theme', value, groups: [...new Set(notes.map(groupOf))]});
  }
  const voice = bar.notes.find(n => n.motifRole === 'cadence');
  const harmony = bar.harmony?.function;
  // The existing harmony row already identifies a predominant or approach.
  if (voice && arrivals[harmony]) rows.push({key: 'cadence', label: 'Cadence', value: arrivals[harmony], groups: [groupOf(voice)]});
  return rows;
}
export function cueChanges(previous, upcoming, bar) {
  if (!upcoming || !bar) return [];
  if (bar.atmosphere >= 3) {
    const pitches = bar.notes.filter(n => n.droneRole).map(n => pitchName(n.pitch));
    const instructions = [{key: 'drone', label: 'Held pitches', value: pitches.join(' · '), groups: [7]}];
    if (bar.edition >= 13 && bar.atmosphere === 3) {
      const figure = bar.notes.filter(n => n.ambientRole);
      if (figure.length) instructions.push({key: 'ensemble', label: 'Melodic phrase',
        value: [...new Set(figure.map(n => timbres[n.tone].name))].join(' · '),
        groups: [...new Set(figure.map(groupOf))]});
    }
    return instructions;
  }
  const changed = cues.filter(([key]) => upcoming[key] && previous?.[key] !== upcoming[key] &&
    !(bar.edition >= 9 && key === 'vowel'));
  const instructions = changed.map(([key, label, groups]) => ({
    key, label, value: upcoming[key], groups: bar.edition >= 9 ? groups.filter(group => group !== 7) : groups
  }));
  if (bar.newInterplay && bar.notes.some(n => n.arpHand))
    instructions.unshift({key: 'interplay', label: 'Arpeggios', value: bar.interplay, groups: [0]});
  return instructions;
}
export class Player {
  constructor(seed, change, tuning = 'auto', take, nameOpening = false, restoredGuides) {
    this.effects = new Map();
    this.editFeed = [];
    this.performanceId =
      globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
    this.initial = take ?? {seed, mood: 'Wandering', tuning, origin: null, entries: []};
    // Restored controls steer the continuation. Every saved pair still replays.
    this.requestedGuides = selectedGuides(restoredGuides, this.initial.edition ?? 1);
    if (!this.initial.entries.length && Object.keys(this.requestedGuides).length)
      this.initial = {...this.initial, ...this.requestedGuides};
    this.score = Score.fromAddress(this.initial);
    this.replayIndex = 0;
    this.replayLimit = this.initial.entries.length;
    this.variation = this.initial.variation ?? 0;
    this.nameOpening = nameOpening;
    this.nameSerial = 0;
    this.refreshPreview();
    this.change = change;
    this.records = [];
    this.past = [];
    this.id = 0;
    this.model = 'loading';
    this.stats = {calls: 0, used: 0, fallback: 0, late: 0, lastMs: 0, compared: 0, revised: 0};
    this.synthesisLead = 1.65;
    this.volume = 0.78;
    this.loadModel();
  }
  loadModel() {
    if (this.disposed) return;
    this.worker?.terminate();
    this.worker = null;
    this.model = 'loading';
    this.inFlight = false;
    this.naming = null;
    this.prepared = null;
    this.id++;
    try {
      const worker = new Worker(new URL('./conductor-worker.mjs', import.meta.url), {type: 'module'});
      this.worker = worker;
      const failed = () => {
        if (this.worker !== worker) return;
        worker.terminate();
        this.worker = null;
        this.model = 'offline';
        this.inFlight = false;
        this.naming = null;
        this.prepared = null;
        this.change();
      };
      worker.onerror = failed;
      worker.onmessage = ({data}) => {
        if (this.worker !== worker) return;
        if (data.type === 'error') {
          failed();
          return;
        }
        if (data.type === 'ready') {
          this.model = 'ready';
          this.prepare();
        }
        if (data.type === 'title') {
          const task = this.naming;
          if (!task || task.id !== data.id) return;
          this.naming = null;
          if (task && task.id === data.id && task.variation === this.variation)
            this.acceptTitle(task, data.slot);
          if (!this.prepared) this.dispatch();
        }
        if (data.type === 'plan') {
          this.inFlight = false;
          if (data.id === this.id) {
            this.prepared = data.plan;
            this.rehearsed = data.rehearsal;
            this.stats.calls++;
            this.stats.lastMs = data.ms;
            this.considerTitle();
          } else this.dispatch();
        }
        this.change();
      };
      worker.postMessage({type: 'load', baseURL: new URL('../models/', import.meta.url).href});
    } catch {
      this.model = 'offline';
    }
  }
  prepare() {
    this.prepared = null;
    this.rehearsed = undefined;
    this.id++;
    this.dispatch();
  }
  dispatch() {
    if (this.model !== 'ready' || this.inFlight || this.naming || this.replayIndex < this.replayLimit) return;
    this.inFlight = true;
    const cue = this.score.serial === 0 ? this.afterOpening : this.score.cue();
    const now = this.ctx?.currentTime ?? 0;
    const reserveMs = ((this.nextAt ?? now) - now - this.synthesisLead) * 1000;
    const rehearse = reserveMs > 300 ? rehearsalContext(this.score, this.records, now) : null;
    // Time origins differ between a page and its worker. Express this
    // deadline on their shared monotonic epoch, including transit and inference.
    const deadline = performance.timeOrigin + performance.now() + reserveMs;
    this.planningBar = this.score.serial === 0 ? 3 : this.score.nextMovement ? 1 : (this.score.current?.bar ?? 0) + 1;
    this.worker.postMessage({type: 'plan', id: this.id, cue: this.continuation(cue), rehearse, deadline});
  }
  continuation(cue) {
    if (!this.variation) return cue;
    return {...cue, seed: (cue.seed ^ this.variation) >>> 0, mood: this.variationMood()};
  }
  variationMood() {
    return ['Still', 'Bright', 'Wandering'][(this.variation - 1) % 3];
  }
  considerTitle() {
    const m = this.score.current?.cards ? this.score.current : this.openingSketch;
    if (!m?.cards || !this.wantsTitle(m.index) || this.naming || this.titled === m.index) return;
    const id = ++this.nameSerial;
    this.naming = {id, index: m.index, cards: m.cards, variation: this.variation};
    this.worker.postMessage({
      type: 'title',
      id,
      cue: namingCue(this.score.seed, m, this.variation)
    });
  }
  wantsTitle(index) {
    return index !== (this.initial.origin?.[0] ?? 1) || this.nameOpening;
  }
  acceptTitle(task, slot) {
    const firstIndex = this.initial.origin?.[0] ?? 1;
    const current = this.score.current?.index ?? firstIndex;
    if (current !== task.index || !task.cards[slot]) return;
    this.titled = task.index;
    const title = task.cards[slot].title;
    this.score.titleSlot = slot;
    if (task.index === firstIndex) this.initial.titleSlot = slot;
    if (this.take) this.take.titleSlot = slot;
    for (const bar of this.pendingPair?.pair ?? []) if (bar.movement === current) bar.title = title;
    for (const record of [...(this.previewRecords ?? []), ...this.records]) {
      if (record.bar.movement !== current || (record.take && record.take !== this.take)) continue;
      record.bar.title = title;
      if (record.checkpoint) record.checkpoint = this.stage?.(record.take, record.count, record.bar);
    }
    const visible = this.records.findLast((r) => r.start <= (this.ctx?.currentTime ?? 0)) ?? this.records[0];
    if ((!visible || visible.take === this.take) && this.frame().bar.movement === current)
      this.onName?.(title);
  }
  refreshPreview() {
    if (this.records?.length) return;
    const sketch = Score.fromAddress({...this.initial, mood: this.score.mood, tuning: this.score.tuning});
    const bars = [];
    for (let i = 0; i < 4; i++) {
      const saved = i < this.replayLimit ? this.initial.entries[i] : null;
      if (!saved) this.applyGuides(sketch);
      const cue = this.variation && !saved && i > 0 ? this.continuation(sketch.cue()) : null;
      const entry =
        saved ??
        (cue ? {mood: cue.mood, tuning: sketch.tuning, plan: fallbackPlan(cue.seed, sketch.edition)} : null);
      bars.push(...performEntry(sketch, entry));
      if (i === 0) {
        this.afterOpening = sketch.cue();
        this.openingSketch = sketch.current;
      }
    }
    this.preview = bars.slice(0, 2);
    let start = 0;
    const effects = new Map();
    let previous;
    this.previewRecords = bars.map((bar) => {
      const end = start + (bar.beats * 60) / bar.qpm;
      const record = {bar, start, end, shoreStart: shoreOrigin(bar, start, previous), effects: barEffects(bar, start, effects)};
      previous = record;
      start = end;
      return record;
    });
  }
  setTuning(tuning) {
    this.score.setTuning(tuning);
    this.refreshPreview();
    this.prepare();
    this.change();
  }
  setMood(mood) {
    this.score.setMood(mood);
    this.refreshPreview();
    this.prepare();
    this.change();
  }
  setBlend(value) {
    return this.setGuide('blend', value);
  }
  guide(name) {
    return this.requestedGuides[name] ?? this.score[name];
  }
  guideSelection() {
    return {...writtenGuides(this.score), ...this.requestedGuides};
  }
  applyGuides(score) {
    for (const [name, value] of Object.entries(this.requestedGuides)) score[guideSetters[name]](value);
  }
  setGuide(name, value) {
    if (!Object.hasOwn(guideSetters, name) || this.score.edition < guideEditions[name]) return false;
    if (!(name === 'blend' && value === 'auto') && (!Number.isInteger(value) || value < 0 || value > 4)) return false;
    if (value === this.guide(name)) return false;
    this.requestedGuides[name] = value;
    // Audio already handed to the instrument keeps its original score. On a
    // saved, unplayed movement keep its first pair, then write a continuation.
    this.replayLimit = Math.min(this.replayLimit, Math.max(1, this.replayIndex));
    if (!this.take && !this.replayLimit) this.initial = {...this.initial, [name]: value};
    if (this.replayIndex >= this.replayLimit) this.score[guideSetters[name]](value);
    this.refreshPreview();
    this.prepare();
    this.change();
    return true;
  }
  next() {
    if (this.frame().bar.movement === this.score.current?.index) this.score.requestMovement();
    this.prepare();
    this.change();
  }
  setVolume(value) {
    this.volume = value;
    this.instrument?.volume(value);
  }
  async play() {
    if (this.disposed) return;
    this.audioError = '';
    this.audioSession ??= createDjSession();
    if (!this.ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      this.ctx = new Context({latencyHint: 'playback'});
      this.output = this.ctx.createGain();
      this.output.gain.value = 0;
      this.output.connect(this.ctx.destination);
      this.instrument = makeInstrument(this.ctx, this.output);
      this.instrument.volume(this.volume);
    }
    const ctx = this.ctx;
    // Unlock on the gesture with the output muted. A resumed graph can still hold signed bars from before a pause.
    try {
      const [access] = await Promise.all([this.audioSession.claim(), ctx.resume()]);
      if (this.disposed) return;
      if (access.status !== 'owner') {
        this.audioError = access.status === 'busy' ? 'Pause the music in your other tab to play this score.'
          : 'This browser could not reserve audio for this score.';
        throw Error(this.audioError);
      }
      if (ctx.state !== 'running') throw Error('Tap Play to enable audio.');
    } catch (error) {
      this.audioSession.release();
      if (this.disposed) return;
      if (ctx.state === 'running') await ctx.suspend();
      throw error;
    }
    this.output.gain.value = 1;
    this.playing = true;
    this.refillFailed = false;
    this.audioError = '';
    try {
      // Enable the transport as soon as the first pair is committed. The timer
      // builds the longer scheduling reserve while that pair is already audible.
      await this.pump(this.records.length ? undefined : 0);
    } catch (error) {
      if (this.disposed) return;
      // Existing buffer sources become audible as soon as resume succeeds.
      // Stop their clock before a failed refill returns control to the listener.
      try {
        if (ctx.state === 'running') await ctx.suspend();
      } finally {
        this.playing = !this.disposed && ctx.state === 'running';
        if (!this.playing) {
          if (this.output) this.output.gain.value = 0;
          this.audioSession.release();
        }
      }
      throw error;
    } finally {
      clearInterval(this.timer);
      if (!this.disposed && this.playing) this.timer = setInterval(() => this.refill(), 100);
      this.change();
    }
  }
  rememberEdit(entry) {
    if (!entry || this.editFeed.some(row => row.id === entry.id)) return;
    // A saved phrase can become audible after the model has written its
    // continuation. Keep the score order while inserting that heard revision.
    const at = this.editFeed.findIndex(row => row.id < entry.id);
    const rows = this.editFeed.slice();
    rows.splice(at < 0 ? rows.length : at, 0, entry);
    this.editFeed = rows.slice(0, feedLimit);
  }
  heard() {
    const now = this.ctx?.currentTime ?? -1;
    for (const record of this.records) {
      if (record.start > now) break;
      if (record.savedEdit) {
        this.rememberEdit(record.savedEdit);
        record.savedEdit = null;
      }
      if (this.onPass && record.checkpoint && !record.passed) {
        record.passed = true;
        this.onPass(record.checkpoint);
        record.checkpoint = undefined;
      }
    }
  }
  async refill() {
    this.heard();
    if (this.filling || this.pausing || !this.playing) return;
    try {
      await this.pump();
      this.refillFailed = false;
    } catch {
      if (this.disposed) return;
      // A transient failure retries the same pending bars on the next tick.
      // After a second failure, expose a stopped transport for a manual retry.
      if (this.refillFailed) {
        this.audioError = 'Audio preparation stopped. Press Play to retry.';
        try {
          await this.pause();
        } catch {
          this.change();
        }
      }
      this.refillFailed = true;
    }
  }
  async pause() {
    if (!this.ctx) return;
    this.pausing = true;
    try {
      await this.ctx.suspend();
      if (this.disposed) return;
      this.output.gain.value = 0;
      this.audioSession.release();
      this.heard();
      // A pair already handed to the synthesis worker owns a position in the
      // score. Commit it on the stopped clock before displaying the paused view.
      try {
        await this.filling;
      } finally {
        this.playing = false;
        clearInterval(this.timer);
      }
    } finally {
      this.pausing = false;
      this.change();
    }
  }
  dispose() {
    if (this.disposed) return this.disposal;
    this.disposed = true;
    this.playing = false;
    clearInterval(this.timer);
    this.change = () => {};
    this.onPass = this.onName = this.stage = undefined;
    if (this.worker) {
      this.worker.onmessage = this.worker.onerror = this.worker.onmessageerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    this.output?.disconnect();
    this.output = null;
    this.audioSession?.close();
    this.instrument?.close();
    this.instrument = null;
    const ctx = this.ctx;
    this.ctx = null;
    this.pendingPair = this.prepared = this.rehearsed = this.naming = null;
    this.previewRecords = [];
    this.fieldRecords = this.fieldRegions = this.fieldWindow = this.fieldBar = null;
    this.window = [];
    this.records.length = 0;
    this.past.length = 0;
    this.effects.clear();
    this.editFeed = [];
    this.disposal = ctx && ctx.state !== 'closed' ? ctx.close() : Promise.resolve();
    return this.disposal;
  }
  pump(horizon = globalThis.document?.hidden ? 15 : 12) {
    if (this.filling || this.pausing || !this.playing || this.ctx.state !== 'running') return this.filling;
    if (this.nextAt - this.ctx.currentTime >= horizon) return;
    this.filling = this.fill(horizon).finally(() => {
      this.filling = null;
    });
    return this.filling;
  }
  nextPair(pinned) {
    if (!pinned) this.applyGuides(this.score);
    if (!this.score.current || this.score.nextMovement) {
      if (this.take) this.score.titleSlot = 0;
      const origin = this.score.opening();
      this.take = {
        ...writtenGuides(this.score),
        ...(this.initial.edition >= 2 || this.variation
          ? {
              edition: Math.max(2, this.score.edition),
              legacy: this.score.edition === 1,
              variation: this.variation,
              titleSlot: this.score.titleSlot
            }
          : {}),
        seed: this.score.seed,
        mood: this.score.mood,
        tuning: this.score.tuning,
        origin,
        birthPlan: origin ? this.score.lastPlan : undefined,
        entries: []
      };
    }
    const seededOpening = this.score.serial === 0 && !pinned;
    const cue = this.variation && !pinned ? this.continuation(this.score.cue()) : null;
    const entry = pinned ?? {
      ...writtenGuides(this.score),
      mood: cue?.mood ?? this.score.mood,
      tuning: this.score.tuning,
      skip: !!this.score.requested,
      plan: cue
        ? (this.prepared ?? fallbackPlan(cue.seed, this.score.edition))
        : seededOpening
          ? null
          : (this.prepared ?? null)
    };
    const usedModel = !pinned && !!entry.plan && entry.plan === this.prepared;
    const rehearsal = usedModel ? this.rehearsed : undefined;
    const pair = performEntry(this.score, entry);
    if (pinned) {
      this.replayIndex++;
      if (this.replayIndex === this.replayLimit) this.applyGuides(this.score);
    }
    // The model can prepare the second phrase before the first downbeat.
    // Saved phrases need no inference until the final one has been scheduled.
    if (!seededOpening) this.prepare();
    return {
      pair,
      entry,
      usedModel,
      rehearsal,
      pinned: !!pinned,
      seededOpening,
      plan: this.score.lastPlan,
      cursor: 0,
      count: 0
    };
  }
  async fill(horizon) {
    while (
      this.playing &&
      !this.pausing &&
      (this.nextAt === undefined || this.nextAt - this.ctx.currentTime < horizon)
    ) {
      // Give the real planner time between pairs while the projected score is
      // comfortably ahead. The hard reserve still admits the rule score.
      const pinned = this.replayIndex < this.replayLimit ? this.initial.entries[this.replayIndex] : null;
      if (
        !this.pendingPair &&
        !pinned &&
        this.model === 'ready' &&
        !this.prepared &&
        this.nextAt - this.ctx.currentTime > this.synthesisLead
      )
        break;
      // A synthesis failure can be retried after the score has advanced.
      // Keep the exact bars with their decision until both are on the clock.
      const pending = (this.pendingPair ??= this.nextPair(pinned));
      const {pair, entry} = pending;
      const availableMs = this.nextAt === undefined ? 0 : (this.nextAt - this.ctx.currentTime) * 1000;
      const reserveMs = this.nextAt === undefined ? 800 : Math.max(60, availableMs - 500);
      const preparingAt = performance.now();
      await this.instrument.prepare(pair, reserveMs, this.nextAt === undefined);
      if (this.disposed) return;
      // After a slow batch, leave enough audio for another batch of that
      // size before waiting on an optional model decision. Ease back once
      // the cache warms so the conductor regains its normal rehearsal time.
      const prepareSeconds = (performance.now() - preparingAt) / 1000;
      this.synthesisLead = Math.min(6, Math.max(1.65, this.synthesisLead * 0.94, 0.7 + 1.4 * prepareSeconds));
      const now = this.ctx.currentTime;
      if (this.nextAt === undefined) this.nextAt = now + 0.09;
      else if (this.nextAt < now) {
        this.stats.late++;
        this.stats.lastGap = {
          gapMs: Math.round((now - this.nextAt) * 1000),
          reserveMs: Math.round(availableMs),
          prepareMs: Math.round(prepareSeconds * 1000)
        };
        this.nextAt = now + 0.04;
      }
      if (!pending.count) {
        pending.count = this.take.entries.push(entry);
        if (pending.usedModel) {
          pending.writtenAt = now;
          this.rememberEdit(phraseEdits(pair));
        } else if (pending.pinned && entry.plan) pending.savedEdit = phraseEdits(pair, true);
        if (!pending.pinned) {
          this.lastWriting = {
            at: performance.now(), first: pair[0].position + 1, last: pair.at(-1).position + 1,
            notes: pair.reduce((total,b) => total + b.notes.length, 0),
            author: pending.usedModel ? 'Local model' : pending.seededOpening ? 'Seed' : 'Rule score'
          };
        }
        if (pending.usedModel) this.stats.used++;
        else if (!pending.pinned) this.stats.fallback++;
        if (pending.rehearsal) {
          this.stats.compared++;
          if (pending.rehearsal.changed) this.stats.revised++;
        }
      }
      try {
        for (; pending.cursor < pair.length; pending.cursor++) {
          const bar = pair[pending.cursor];
          const start = this.nextAt;
          this.instrument.bar(bar, start);
          this.nextAt += (bar.beats * 60) / bar.qpm;
          const checkpoint =
            !pending.pinned && !pending.cursor ? this.stage?.(this.take, pending.count, bar) : undefined;
          this.records.push({
            bar,
            start,
            end: this.nextAt,
            shoreStart: shoreOrigin(bar, start, this.records.at(-1)),
            effects: barEffects(bar, start, this.effects ??= new Map()),
            writtenAt: pending.writtenAt,
            savedEdit: pending.cursor === 0 ? pending.savedEdit : null,
            take: this.take,
            performanceId: this.performanceId,
            count: pending.count,
            plan: pending.plan,
            phraseStart: pending.cursor === 0,
            rehearsal: pending.rehearsal,
            planner: pending.pinned
              ? 'Replay'
              : pending.usedModel
                ? 'Local model'
                : pending.seededOpening
                  ? 'Opening'
                  : 'Rule score',
            checkpoint
          });
        }
      } finally {
        // The roll follows wet tails for seven seconds. The conductor can need
        // four completed bars when the audible tempo is especially slow.
        const first = this.records.findIndex((record) => record.end >= now - 7);
        this.window = this.records.slice(Math.max(0, first));
        const completed = this.records.findLastIndex((record) => record.end <= now);
        const retired = Math.min(first, completed - 3);
        if (retired > 0) {
          this.heard();
          for (const {start, end, take, count, phraseStart} of this.records.splice(0, retired))
            this.past.push({start, end, take, count, phraseStart});
          if (this.past.length > 128) this.past.splice(0, this.past.length - 128);
        }
      }
      this.pendingPair = null;
    }
  }
  direction(frame, expanded = false) {
    const rec = this.records.findLast((r) => r.start <= frame.time) ?? this.records[0];
    const queued = this.records.find(
      (r) => r.phraseStart && r.start > frame.time && (r.take !== rec?.take || r.count !== rec?.count)
    );
    const name = this.naming
      ? 'Choosing a title'
      : this.inFlight
        ? 'Composing'
        : this.prepared
          ? 'Phrase ready'
          : rec?.planner === 'Replay'
            ? 'Playing saved score'
            : this.model === 'loading'
              ? 'Loading model'
              : this.model === 'offline'
                ? 'Rule score'
                : 'Listening';
    const bar = frame.bar,
      next = queued?.bar;
    const instructions = cueChanges(rec?.plan, queued?.plan, next);
    const performed = expanded ? performedDirections(bar) : [];
    if (expanded && next) instructions.unshift(...performedDirections(next));
    const changes = [];
    if (next) {
      if (next.rhythm?.name !== bar.rhythm?.name && next.rhythm) changes.push(next.rhythm.name);
      if (next.layer !== bar.layer) changes.push(next.layer);
      if (next.chord !== bar.chord) changes.push(bar.chord + ' to ' + next.chord);
      if (!(next.atmosphere >= 3) && next.rhythm && Math.abs(next.rhythm.swing - (bar.rhythm?.swing ?? 0.5)) > 0.001)
        changes.push((next.rhythm.swing * 100).toFixed(1) + '% swing');
      if (!(next.atmosphere >= 3) && next.articulation.touch !== bar.articulation.touch)
        changes.push(next.articulation.touch + ' strings');
    }
    const heard = (bar.atmosphere >= 3 ? [bar.layer, bar.chord] : [
      bar.rhythm?.name ?? bar.dance,
      bar.chord,
      bar.rhythm ? (bar.rhythm.swing * 100).toFixed(1) + '% swing' : bar.layer
    ]).join(' · ');
    const sustained = bar.atmosphere >= 3 || next?.atmosphere >= 3;
    const saved = rec?.planner === 'Replay' || (!rec && this.replayLimit > 0);
    const writing = this.lastWriting;
    const recentlyWritten = this.playing && writing && performance.now() - writing.at < 3400;
    const nextBar = this.planningBar ?? 3;
    const activity = recentlyWritten
      ? (writing.author === 'Local model' ? 'Model' : writing.author) + ' · wrote bars ' + writing.first + '–' + writing.last + ' · ' + writing.notes + ' notes'
      : this.playing && saved ? 'Playing saved score'
      : this.naming ? 'Choosing a title'
      : this.inFlight ? 'Model planning bars ' + nextBar + '–' + (nextBar + 1)
      : !this.playing ? (saved ? 'Saved score ready' : this.records.length ? 'Score paused' : 'Seeded opening ready')
      : this.prepared ? 'Next phrase planned' : 'Playing the written score';
    return {
      name,
      activity, recentlyWritten: !!recentlyWritten, writing,
      rehearsal: queued?.rehearsal ?? null,
      scoreView: expanded
        ? {
            now: phrasePrint(bar, sustained),
            sustained,
            number: bar.position + 1,
            beats: bar.beats,
            meter: bar.meter,
            next: next ? phrasePrint(next, sustained) : null,
            nextNumber: next ? next.position + 1 : 0,
            nextMeter: next?.meter,
            time: Math.min(1, Math.max(0, frame.beat / bar.beats))
          }
        : null,
      working: !!(this.inFlight || this.naming),
      performed, heard,
      source: rec?.planner ?? 'Opening',
      instructions,
      groups: [...new Set(instructions.flatMap((i) => i.groups))],
      next: next ? changes.slice(0, 2).join(' · ') || next.layer : '',
      later: queued?.planner ?? '',
      at: next ? next.position + 1 : 0,
      start: queued?.start ?? -1000
    };
  }
  frame() {
    const time = this.ctx?.currentTime ?? 0;
    const record = this.records.findLast((r) => r.start <= time) || this.records[0];
    const records = record ? this.window : this.previewRecords;
    const current = record ?? records[0];
    let environment;
    if (current.bar.edition >= 13) {
      if (records !== this.fieldRecords) {
        this.fieldRecords = records;
        this.fieldRegions = environmentRegions(records);
        this.fieldBar = null;
      }
      if (this.fieldBar !== current) {
        this.fieldBar = current;
        this.fieldWindow = environmentWindow(records, current, this.fieldRegions);
      }
      const readings = record && this.playing && this.ctx?.state === 'running' ? this.instrument.environmentAt(time) : [];
      environment = {...this.fieldWindow, live: environmentReading(readings)};
    }
    return {bar: current.bar, beat: record ? Math.max(0, ((time - record.start) * record.bar.qpm) / 60) : 0,
      time: record ? time : 0, records, timeline: record ? this.records : undefined, environment};
  }
  shareTake() {
    const time = this.ctx?.currentTime ?? 0;
    const heard = this.records.findLast((r) => r.start <= time) ?? this.records[0];
    return heard ? {...heard.take, entries: heard.take.entries.slice(0, heard.count)} : this.initial;
  }
  excerpt() {
    const time = this.ctx?.currentTime ?? 0;
    let take, score, pair, count;
    return [...this.past, ...this.records]
      .filter((r) => r.start < time)
      .slice(-128)
      .map((record) => {
        const {start, end} = record;
        let bar = record.bar;
        if (!bar) {
          // Historical audio/render objects have already been released. Replay
          // the exact written entries only if a caller requests this excerpt.
          if (take !== record.take) {
            take = record.take;
            score = Score.fromAddress(take);
            count = 0;
          }
          while (count < record.count) pair = score.playEntry(take.entries[count++]);
          bar = pair[record.phraseStart ? 0 : 1];
        }
        if (end <= time) return bar;
        const beats = ((time - start) * bar.qpm) / 60;
        return {
          ...bar,
          beats,
          notes: bar.notes
            .filter((n) => n.at < beats)
            .map((n) => ({...n, length: Math.min(n.length, beats - n.at)}))
        };
      });
  }
}
