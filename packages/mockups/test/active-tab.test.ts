import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACTIVE_TAB_CHANNEL,
  POINTER_MOVE_THROTTLE_MS,
  createActiveTabCoordinator,
  createInitialTabLease,
  stepTabLease,
  type ActiveTabMessage,
  type BroadcastChannelLike,
  type EventTargetLike,
  type InteractionTrigger,
} from "../src/active-tab.ts";
import { isTabActive, subscribeTabActivity } from "../src/use-stage-visibility.ts";

class FakeBroadcastHub {
  readonly channels = new Map<string, Set<FakeBroadcastChannel>>();
  readonly sentLog: { readonly channel: string; readonly sender: FakeBroadcastChannel; readonly data: ActiveTabMessage }[] = [];

  connect(name: string): FakeBroadcastChannel {
    let peers = this.channels.get(name);
    if (!peers) {
      peers = new Set();
      this.channels.set(name, peers);
    }
    const channel = new FakeBroadcastChannel(name, this, peers);
    peers.add(channel);
    return channel;
  }
}

class FakeBroadcastChannel implements BroadcastChannelLike {
  private readonly listeners = new Set<(event: { readonly data: unknown }) => void>();
  closed = false;

  constructor(
    readonly name: string,
    private readonly hub: FakeBroadcastHub,
    private readonly peers: Set<FakeBroadcastChannel>,
  ) {}

  postMessage(message: ActiveTabMessage): void {
    if (this.closed) {
      throw new Error("BroadcastChannel is closed");
    }
    this.hub.sentLog.push({ channel: this.name, sender: this, data: message });
    // Snapshot peers; BroadcastChannel delivers to all OTHER instances on same name, never self.
    for (const peer of [...this.peers]) {
      if (peer !== this && !peer.closed) {
        peer.deliver(structuredClone(message));
      }
    }
  }

  deliver(data: unknown): void {
    for (const listener of [...this.listeners]) {
      listener({ data });
    }
  }

  addEventListener(
    _type: "message",
    listener: (event: { readonly data: unknown }) => void,
  ): void {
    this.listeners.add(listener);
  }

  removeEventListener(
    _type: "message",
    listener: (event: { readonly data: unknown }) => void,
  ): void {
    this.listeners.delete(listener);
  }

  close(): void {
    this.closed = true;
    this.peers.delete(this);
    this.listeners.clear();
  }
}

class FakeEventTarget implements EventTargetLike {
  readonly listeners = new Map<string, Set<() => void>>();

  addEventListener(type: string, listener: () => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  emit(type: string): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const listener of [...set]) {
      listener();
    }
  }

  totalListenerCount(): number {
    let count = 0;
    for (const set of this.listeners.values()) {
      count += set.size;
    }
    return count;
  }
}

interface SimulatedTabOptions {
  readonly tabId: string;
  readonly hub: FakeBroadcastHub;
  readonly visible?: boolean;
  readonly getNow: () => number;
}

function createSimulatedTab({
  tabId,
  hub,
  visible: initialVisible = true,
  getNow,
}: SimulatedTabOptions) {
  let visible = initialVisible;
  const win = new FakeEventTarget();
  const doc = new FakeEventTarget();
  const transitions: boolean[] = [];
  let channelNameUsed = "";

  const coordinator = createActiveTabCoordinator({
    tabId,
    now: getNow,
    isDocumentVisible: () => visible,
    createChannel: (name) => {
      channelNameUsed = name;
      return hub.connect(name);
    },
    windowTarget: win,
    documentTarget: doc,
  });

  const unsubscribe = coordinator.subscribe((active) => {
    transitions.push(active);
  });

  return {
    coordinator,
    win,
    doc,
    transitions,
    get channelNameUsed() {
      return channelNameUsed;
    },
    setDocumentVisible(next: boolean) {
      visible = next;
      doc.emit("visibilitychange");
    },
    unsubscribe,
  };
}

describe("active-tab multi-tab lease coordinator", () => {
  it("keeps a single open visible tab active even without window focus (Playwright / 2nd monitor invariant)", () => {
    const hub = new FakeBroadcastHub();
    let now = 1_000;
    const single = createSimulatedTab({
      tabId: "tab-solo",
      hub,
      visible: true,
      getNow: () => now,
    });

    assert.equal(single.channelNameUsed, ACTIVE_TAB_CHANNEL);
    assert.equal(single.coordinator.isActive(), true);
    assert.equal(hub.sentLog.length, 1);
    assert.deepEqual(hub.sentLog[0]?.data, {
      type: "claim",
      tabId: "tab-solo",
      ts: 1_000,
    });

    // Even as time passes without any focus/pointer events (e.g. unfocused window on 2nd monitor),
    // the sole open visible tab stays active.
    now = 60_000;
    assert.equal(single.coordinator.isActive(), true);
    assert.deepEqual(single.transitions, []);

    // Hiding the sole tab pauses it; making it visible again resumes it cleanly.
    single.setDocumentVisible(false);
    assert.equal(single.coordinator.isActive(), false);
    assert.deepEqual(single.transitions, [false]);
    assert.deepEqual(hub.sentLog.at(-1)?.data, {
      type: "yield",
      tabId: "tab-solo",
    });

    now = 65_000;
    single.setDocumentVisible(true);
    assert.equal(single.coordinator.isActive(), true);
    assert.deepEqual(single.transitions, [false, true]);

    single.coordinator.dispose();
  });

  it("transfers active lease between 2+ open tabs on mount and user interactions", () => {
    const hub = new FakeBroadcastHub();
    let now = 500;

    const tabA = createSimulatedTab({
      tabId: "tab-a",
      hub,
      visible: true,
      getNow: () => now,
    });
    assert.equal(tabA.coordinator.isActive(), true);

    // Tab B opens visible: Tab B claims lease and Tab A immediately pauses.
    now = 900;
    const tabB = createSimulatedTab({
      tabId: "tab-b",
      hub,
      visible: true,
      getNow: () => now,
    });
    assert.equal(tabB.coordinator.isActive(), true);
    assert.equal(tabA.coordinator.isActive(), false);
    assert.deepEqual(tabA.transitions, [false]);
    assert.deepEqual(tabB.transitions, []);

    // Tab C opens hidden in background (e.g. Cmd+Click): must NOT steal lease from Tab B.
    now = 1_100;
    const tabC = createSimulatedTab({
      tabId: "tab-c",
      hub,
      visible: false,
      getNow: () => now,
    });
    assert.equal(tabC.coordinator.isActive(), false);
    assert.equal(tabB.coordinator.isActive(), true);
    assert.equal(tabA.coordinator.isActive(), false);

    // Test every discrete interaction trigger switching leadership cleanly.
    const triggers: readonly {
      readonly event: InteractionTrigger;
      readonly actor: ReturnType<typeof createSimulatedTab>;
      readonly other: ReturnType<typeof createSimulatedTab>;
    }[] = [
      { event: "focus", actor: tabA, other: tabB },
      { event: "pointerdown", actor: tabB, other: tabA },
      { event: "keydown", actor: tabA, other: tabB },
      { event: "wheel", actor: tabB, other: tabA },
      { event: "touchstart", actor: tabA, other: tabB },
    ];

    for (const { event, actor, other } of triggers) {
      now += 200;
      actor.win.emit(event);
      assert.equal(
        actor.coordinator.isActive(),
        true,
        `expected ${actor.coordinator.tabId} active after ${event}`,
      );
      assert.equal(
        other.coordinator.isActive(),
        false,
        `expected ${other.coordinator.tabId} inactive after ${event}`,
      );
      assert.equal(tabC.coordinator.isActive(), false);
    }

    // Hidden Tab C ignores stray interaction events while hidden.
    tabC.win.emit("focus");
    tabC.win.emit("pointerdown");
    assert.equal(tabC.coordinator.isActive(), false);
    assert.equal(tabA.coordinator.isActive(), true);

    tabA.coordinator.dispose();
    tabB.coordinator.dispose();
    tabC.coordinator.dispose();
  });

  it("throttles pointermove claims to 1000ms while keeping discrete triggers immediate", () => {
    const hub = new FakeBroadcastHub();
    let now = 0;

    const tabA = createSimulatedTab({
      tabId: "tab-a",
      hub,
      visible: true,
      getNow: () => now,
    });
    now = 50;
    const tabB = createSimulatedTab({
      tabId: "tab-b",
      hub,
      visible: true,
      getNow: () => now,
    });
    assert.equal(tabA.coordinator.isActive(), false);
    assert.equal(tabB.coordinator.isActive(), true);

    const beforeCount = hub.sentLog.length;

    // First pointermove on Tab A at t=100 claims immediately.
    now = 100;
    tabA.win.emit("pointermove");
    assert.equal(tabA.coordinator.isActive(), true);
    assert.equal(tabB.coordinator.isActive(), false);
    assert.equal(hub.sentLog.length, beforeCount + 1);

    // Rapid pointermove events within 1000ms are throttled (0 broadcasts).
    for (const ts of [116, 250, 600, 1099]) {
      now = ts;
      tabA.win.emit("pointermove");
    }
    assert.equal(hub.sentLog.length, beforeCount + 1);

    // At 100 + POINTER_MOVE_THROTTLE_MS (1100ms), pointermove broadcasts again.
    now = 100 + POINTER_MOVE_THROTTLE_MS;
    tabA.win.emit("pointermove");
    assert.equal(hub.sentLog.length, beforeCount + 2);

    // Discrete pointerdown on Tab B at t=1150 claims immediately without waiting for throttle.
    now = 1150;
    tabB.win.emit("pointerdown");
    assert.equal(tabB.coordinator.isActive(), true);
    assert.equal(tabA.coordinator.isActive(), false);

    tabA.coordinator.dispose();
    tabB.coordinator.dispose();
  });

  it("yields cleanly on visibilitychange(hidden) and pagehide so another visible tab takes over", () => {
    const hub = new FakeBroadcastHub();
    let now = 1_000;

    const tabA = createSimulatedTab({
      tabId: "tab-a",
      hub,
      visible: true,
      getNow: () => now,
    });
    now = 1_200;
    const tabB = createSimulatedTab({
      tabId: "tab-b",
      hub,
      visible: true,
      getNow: () => now,
    });

    // Tab B is active, Tab A is visible on a second monitor (inactive).
    assert.equal(tabB.coordinator.isActive(), true);
    assert.equal(tabA.coordinator.isActive(), false);

    // Tab B becomes hidden -> yields -> Tab A automatically claims leadership!
    now = 2_000;
    tabB.setDocumentVisible(false);
    assert.equal(tabB.coordinator.isActive(), false);
    assert.equal(tabA.coordinator.isActive(), true);

    // Now Tab B becomes visible again -> claims leadership back; then closes (pagehide) -> Tab A resumes!
    now = 3_000;
    tabB.setDocumentVisible(true);
    assert.equal(tabB.coordinator.isActive(), true);
    assert.equal(tabA.coordinator.isActive(), false);

    // Inactive Tab A firing pagehide would not disturb Tab B; test with a 3rd inactive tab first:
    now = 3_200;
    const tabC = createSimulatedTab({
      tabId: "tab-c",
      hub,
      visible: true,
      getNow: () => now,
    });
    // Tab C claimed on mount; give lease back to Tab B:
    now = 3_300;
    tabB.win.emit("focus");
    assert.equal(tabB.coordinator.isActive(), true);
    assert.equal(tabC.coordinator.isActive(), false);

    // Inactive Tab C closes -> must NOT broadcast yield or disturb Tab B.
    const countBeforeInactiveClose = hub.sentLog.length;
    tabC.win.emit("pagehide");
    assert.equal(hub.sentLog.length, countBeforeInactiveClose);
    assert.equal(tabB.coordinator.isActive(), true);
    assert.equal(tabA.coordinator.isActive(), false);

    // Active Tab B fires pagehide -> broadcasts yield -> visible Tab A claims leadership!
    now = 4_000;
    tabB.win.emit("pagehide");
    assert.equal(tabB.coordinator.isActive(), false);
    assert.equal(tabA.coordinator.isActive(), true);

    // BFCache pageshow on Tab B while visible re-claims cleanly.
    now = 5_000;
    tabB.win.emit("pageshow");
    assert.equal(tabB.coordinator.isActive(), true);
    assert.equal(tabA.coordinator.isActive(), false);

    tabA.coordinator.dispose();
    tabB.coordinator.dispose();
    tabC.coordinator.dispose();
  });

  it("converges deterministically to a single active tab when 2 visible followers race on async yield", () => {
    // Pure state machine test modeling asynchronous IPC where Tab A and Tab B both
    // process Tab C's yield before receiving each other's recovery claim.
    let stateA = createInitialTabLease("tab-a", true, 100).state;
    let stateB = createInitialTabLease("tab-b", true, 100).state;

    // Both follow Tab C initially.
    stateA = stepTabLease(stateA, {
      kind: "message",
      message: { type: "claim", tabId: "tab-c", ts: 200 },
      ts: 200,
    }).state;
    stateB = stepTabLease(stateB, {
      kind: "message",
      message: { type: "claim", tabId: "tab-c", ts: 200 },
      ts: 200,
    }).state;
    assert.equal(stateA.active, false);
    assert.equal(stateB.active, false);

    // Tab C yields at t=500; both Tab A and Tab B receive yield before each other's claim.
    const stepAYield = stepTabLease(stateA, {
      kind: "message",
      message: { type: "yield", tabId: "tab-c" },
      ts: 500,
    });
    const stepBYield = stepTabLease(stateB, {
      kind: "message",
      message: { type: "yield", tabId: "tab-c" },
      ts: 500,
    });
    assert.ok(stepAYield.broadcast);
    assert.ok(stepBYield.broadcast);

    // Claims cross in flight across IPC.
    const finalA = stepTabLease(stepAYield.state, {
      kind: "message",
      message: stepBYield.broadcast,
      ts: 501,
    }).state;
    const finalB = stepTabLease(stepBYield.state, {
      kind: "message",
      message: stepAYield.broadcast,
      ts: 501,
    }).state;

    // Exactly ONE tab wins ("tab-b" > "tab-a" tie-breaker) — never 0 active, never 2 active!
    assert.equal(finalA.active, false);
    assert.equal(finalB.active, true);
    assert.equal(finalA.leaderTabId, "tab-b");
    assert.equal(finalB.leaderTabId, "tab-b");
  });

  it("handles missing BroadcastChannel, malformed messages, dispose cleanup, and Node/SSR safely", () => {
    // Node/SSR fallback exports from use-stage-visibility.ts
    assert.equal(isTabActive(), true);
    const unsubSsr = subscribeTabActivity(() => {});
    unsubSsr();

    // Missing BroadcastChannel still tracks document visibility accurately.
    let visible = true;
    const win = new FakeEventTarget();
    const doc = new FakeEventTarget();
    const coord = createActiveTabCoordinator({
      tabId: "no-bc-tab",
      isDocumentVisible: () => visible,
      createChannel: () => null,
      windowTarget: win,
      documentTarget: doc,
    });

    assert.equal(coord.isActive(), true);
    assert.ok(win.totalListenerCount() > 0);
    assert.ok(doc.totalListenerCount() > 0);

    // Malformed & self-echo messages are ignored without throwing or flipping state.
    coord.receiveMessage(null);
    coord.receiveMessage("invalid");
    coord.receiveMessage({ type: "unknown", tabId: "other" });
    coord.receiveMessage({ type: "claim", tabId: "" });
    coord.receiveMessage({ type: "claim", tabId: "no-bc-tab", ts: 999 });
    coord.receiveMessage({ type: "yield", tabId: "unrelated-leader" });
    assert.equal(coord.isActive(), true);

    visible = false;
    doc.emit("visibilitychange");
    assert.equal(coord.isActive(), false);

    visible = true;
    doc.emit("visibilitychange");
    assert.equal(coord.isActive(), true);

    coord.dispose();
    assert.equal(win.totalListenerCount(), 0);
    assert.equal(doc.totalListenerCount(), 0);
  });
});
