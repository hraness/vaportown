import { useEffect, useId, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { computeCameraFraming } from "../webgl/camera-framing.js";
import type {
  CameraPreset,
  EvaluatedScene,
  TerminalTheme,
} from "../types.js";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  renderSceneToCanvas,
} from "../webgl/canvas-renderer.js";
import { buildCoastalBirds } from "../webgl/coastal-birds.js";
import {
  DOLPHIN_SLOT_MS,
  HABITAT_STORAGE_KEY,
  HABITAT_VERSION,
  SHIP_SLOT_MS,
  WHALE_SLOT_MS,
  describeHabitat,
  habitatGrowth,
  newHabitat,
  parseHabitat,
  recordSighting,
  recordVisit,
  seaLifeAt,
  serializeHabitat,
  setTrait,
  storedHabitatVersion,
  type HabitatJournal,
  type HabitatState,
} from "../webgl/habitat.js";
import type { IslandLifeAssembly } from "../webgl/island-life.js";
import type {
  SingularityHudSnapshot,
  SingularityWorldAssembly,
} from "../webgl/singularity-world.js";
import { describeTown, type VillageReport } from "../webgl/village-report.js";
import { buildDappledStudioEnvironment } from "../webgl/dappled-light.js";
import { buildDeskIPhone } from "../webgl/desk-iphone.js";
import { buildCozyDeskProps } from "../webgl/desk-props.js";
import { buildGlassWithCaustics } from "../webgl/glass-caustics.js";
import { buildMacBookPro } from "../webgl/macbook-geometry.js";
import {
  LOCAL_WEATHER_DEFAULT,
  localTemperatureAt,
  localWeatherAt,
  parseLocalWeather,
  placeOfWeather,
  snapToWeatherGrid,
  type LocalWeatherPayload,
} from "../webgl/local-weather.js";
import { buildOceanDeck } from "../webgl/ocean-deck.js";
import type { PrecipitationAssembly } from "../webgl/precipitation.js";
import {
  MS_PER_HOUR,
  REFERENCE_WORLD_DAY_MS,
  SEA_STATE_PRESETS,
  SKY_PRESETS,
  TIME_OF_DAY_PRESETS,
  TIME_SPEEDS,
  evaluateSeascapeAt,
  placeUtcMs,
  findNextOccurrence,
  worldWeekday,
  wrapClockHour,
  type SeaStatePreset,
  type SeascapeState,
  type LocalWeatherInput,
  type SeascapePlace,
  type SkyPreset,
  type TimePresetId,
} from "../webgl/seascape-sim.js";
import { buildVolumetricVapor } from "../webgl/volumetric-vapor.js";
import { buildWindTree } from "../webgl/wind-tree.js";
import { isTabActive, subscribeTabActivity } from "../use-stage-visibility.js";

export interface StageWebGLProps {
  readonly scene: EvaluatedScene;
  readonly theme: TerminalTheme;
  readonly cameraPreset: CameraPreset;
  readonly onCameraPresetChange?: ((preset: CameraPreset) => void) | undefined;
  readonly hideCallout?: boolean | undefined;
  readonly className?: string | undefined;
}

interface PresetSpherical {
  readonly azimuth: number;
  readonly elevation: number;
  readonly distance: number;
}

type QualityTier = "low" | "high";

interface SeascapeTelemetry {
  readonly qualityTier: QualityTier;
  readonly isSoftwareRenderer: boolean;
  readonly dpr: number;
  readonly emaFrameMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly programs: number;
  readonly geometries: number;
  readonly textures: number;
  readonly worldMs: number;
  readonly live: boolean;
  readonly speed: number;
  readonly clockHour: number;
  readonly formattedClock: string;
  readonly phaseLabel: string;
  readonly weatherLabel: string;
  readonly weatherSource: "island" | "local";
  readonly placeMode: PlaceMode;
  readonly realSky: boolean;
  readonly rainAmount: number;
  readonly snowAmount: number;
  readonly moonPhaseLabel: string;
  readonly fogAmount: number;
  readonly sunElevationDeg: number;
  readonly moonElevationDeg: number;
  readonly moonIllumination: number;
  readonly tideLabel: string;
  readonly tideOffsetUnits: number;
  readonly windSpeedMps: number;
  readonly waterTurbulence: number;
  readonly keyboardBacklight: number;
  readonly screenGlowIntensity: number;
  readonly bioluminescence: number;
  readonly birdActivity: number;
  readonly lightningFlash: number;
}

declare global {
  interface Window {
    __VAPOR_SEASCAPE_TELEMETRY__?: SeascapeTelemetry;
    __VAPOR_SEASCAPE_SET__?: (
      hour: number,
      seaPreset?: SeaStatePreset,
      skyPreset?: SkyPreset,
    ) => void;
    __VAPOR_SEASCAPE_DEBUG__?: {
      readonly setWorldMs: (worldMs: number, frozen?: boolean) => void;
      readonly setSpeed: (multiplier: number) => void;
      readonly goLive: () => void;
      /** Holds a lightning stroke (flash 0..1, bearing -1..1) for capture; null releases it. */
      readonly holdLightning: (flash: number | null, bearing?: number) => void;
      /** Turns the closer view of Vapor Town on or off, without the transition. */
      readonly setSpyglass: (on: boolean) => void;
      /** What is going on in town, once it has loaded. */
      readonly town: () => VillageReport | null;
      /**
       * Gives the island a place and a forecast (an /api/weather answer) for a
       * capture, even while an hour is held; null for either removes it.
       */
      readonly setSurroundings: (place: SeascapePlace | null, weather?: unknown) => void;
    };
    __VAPOR_SINGULARITY_DEBUG__?: {
      readonly setBeat: (beatIndex: number, progress?: number) => SingularityHudSnapshot | null;
      readonly next: () => SingularityHudSnapshot | null;
      readonly reset: () => SingularityHudSnapshot | null;
      readonly state: () => SingularityHudSnapshot | null;
    };
  }
}

const STUDIO_BG_HEX = "#c98b63";
const COMPACT_HUD_QUERY = "(max-width: 760px)";
// A visit is a page load, not a mount: coming back to the home page inside the
// app (or a development double-mount) is the same visit.
let visitRecordedThisLoad = false;
// The record as this page last knew it, so a remount still has it when storage is blocked.
let sessionHabitat: HabitatState | null = null;

const CAMERA_TARGET = new THREE.Vector3(0, 1.02, -0.58);
const COASTAL_DESK_TARGET = new THREE.Vector3(-0.36, 0.77, -0.58);
const COASTAL_DESK_DISTANCE = 5.4;
/** Roughly the middle of Vapor Town, until the town itself has loaded and says exactly. */
const TOWN_VIEW_CENTRE: readonly [number, number, number] = [139, -15, -252];

const CAMERA_PRESETS: Record<CameraPreset, PresetSpherical> = {
  hero: { azimuth: 0.0, elevation: 0.14, distance: 3.88 },
  isometric: { azimuth: 0.24, elevation: 0.22, distance: 4.35 },
  front: { azimuth: 0.0, elevation: 0.08, distance: 3.72 },
  side: { azimuth: -0.26, elevation: 0.16, distance: 4.25 },
};

let cachedSoftwareWebGL: boolean | null = null;

function getWebGLRendererString(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): string {
  try {
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    return String(
      (dbg
        ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER)) ?? "",
    );
  } catch {
    return "";
  }
}

function isSoftwareWebGL(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): boolean {
  return /swiftshader|llvmpipe|software|basic render|mesa offscreen/i.test(
    getWebGLRendererString(gl),
  );
}

function isLowPowerIntegratedGpu(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): boolean {
  return /intel\(r\) (uhd|hd|iris)|mali-g5|adreno \(tm\) [456]/i.test(
    getWebGLRendererString(gl),
  );
}

function detectQualityTier(softwareRenderer: boolean): QualityTier {
  if (softwareRenderer) return "low";
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "high";
  }
  const deviceMemory = (navigator as { deviceMemory?: number }).deviceMemory;
  const isNarrow = window.innerWidth < 768;
  const isLowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
  const isLowMemory = deviceMemory !== undefined && deviceMemory <= 4;
  const isCoarsePointer =
    window.matchMedia?.("(pointer: coarse)").matches ?? false;

  if (isNarrow || isLowCores || isLowMemory || isCoarsePointer) {
    return "low";
  }
  return "high";
}

function computePresetPosition(
  preset: CameraPreset,
  distanceScale: number,
  target: THREE.Vector3,
): THREE.Vector3 {
  const { azimuth, elevation, distance } = CAMERA_PRESETS[preset];
  const scaledDistance = distance * distanceScale;
  const cosEl = Math.cos(elevation);
  return new THREE.Vector3(
    target.x + Math.sin(azimuth) * cosEl * scaledDistance,
    target.y + Math.sin(elevation) * scaledDistance,
    target.z + Math.cos(azimuth) * cosEl * scaledDistance,
  );
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const HUD_PILL = {
  appearance: "none",
  fontFamily: "inherit",
  fontSize: "11px",
  fontWeight: 500,
  padding: "3px 7px",
  borderRadius: "9999px",
  cursor: "pointer",
  lineHeight: 1.3,
  whiteSpace: "nowrap",
} as const;

function calloutToneColor(
  tone: "accent" | "ok" | "warn",
  theme: TerminalTheme,
): string {
  switch (tone) {
    case "ok":
      return theme.ok;
    case "warn":
      return theme.warn;
    case "accent":
      return theme.accent;
  }
}

interface HudReadout {
  readonly weekday: string;
  readonly formattedClock: string;
  readonly phaseLabel: string;
  readonly tideLabel: string;
  readonly weatherLabel: string;
  readonly weatherSource: "island" | "local";
  readonly moonPhaseLabel: string;
  readonly backdropCssHex: string;
}

/**
 * Whose sky and weather the island shows: the approximate place the network
 * implies, the visitor's own position (only after they press the button), or
 * the island's own.
 */
type PlaceMode = "approx" | "precise" | "island";

interface PlaceReadout {
  readonly mode: PlaceMode;
  /** True while a forecast for the visitor's place is in use. */
  readonly active: boolean;
  readonly attribution: string;
  readonly licenseUrl: string;
  /** Air temperature there now, if known. */
  readonly temperatureC: number | null;
  /** Why the chosen mode is not what is showing, if it is not. */
  readonly note: string;
}

const PLACE_TRAIT = "weather.mode";
const PLACE_MODE_ORDER: readonly PlaceMode[] = ["approx", "precise", "island"];
const PLACE_LABELS: Record<PlaceMode, { readonly short: string; readonly long: string; readonly next: string }> = {
  approx: {
    short: "Near you",
    long: "the approximate place near you",
    next: "Press to use your precise location.",
  },
  precise: {
    short: "My location",
    long: "your precise location",
    next: "Press to use the island's own sky and weather.",
  },
  island: {
    short: "Island sky",
    long: "the island's own",
    next: "Press to use the approximate place near you.",
  },
};
/** Forecasts are asked for again this often while the page is showing. */
const WEATHER_REFRESH_MS = 30 * 60_000;

/** Island wall-clock milliseconds: the visitor's local time read as if it were UTC. */
function localWorldMs(): number {
  const now = new Date();
  return now.getTime() - now.getTimezoneOffset() * 60_000;
}

function hudFromState(s: SeascapeState, worldMs: number): HudReadout {
  return {
    weekday: worldWeekday(worldMs),
    formattedClock: s.formattedClock,
    phaseLabel: s.phaseLabel,
    tideLabel: s.tideLabel,
    weatherLabel: s.weatherLabel,
    weatherSource: s.weatherSource,
    moonPhaseLabel: s.moonPhaseLabel,
    backdropCssHex: s.backdropCssHex,
  };
}

interface WebGLController {
  readonly updateTextureIfNeeded: (
    scene: EvaluatedScene,
    theme: TerminalTheme,
    force?: boolean,
  ) => void;
  readonly applyTheme: (theme: TerminalTheme) => void;
  readonly setPreset: (preset: CameraPreset) => void;
  readonly zoomBy: (factor: number) => void;
  readonly jumpToPreset: (id: TimePresetId) => void;
  readonly goLive: () => void;
  readonly setSpeed: (multiplier: number) => void;
  readonly setSeaPreset: (sea: SeaStatePreset) => void;
  readonly setSkyPreset: (sky: SkyPreset) => void;
  readonly setSpyglass: (on: boolean, instant?: boolean) => void;
  readonly cyclePlaceMode: () => void;
  readonly singularityTogglePause: () => void;
  readonly singularityCycleSpeed: () => void;
  readonly singularityNextBeat: () => void;
  readonly singularityReset: () => void;
  readonly dispose: () => void;
}

export function StageWebGL({
  scene,
  theme,
  cameraPreset,
  onCameraPresetChange,
  hideCallout = false,
  className,
}: StageWebGLProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const safeBandRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<WebGLController | null>(null);

  const latestSceneRef = useRef<EvaluatedScene>(scene);
  const latestThemeRef = useRef<TerminalTheme>(theme);
  const latestPresetRef = useRef<CameraPreset>(cameraPreset);
  const onPresetChangeRef = useRef(onCameraPresetChange);

  latestSceneRef.current = scene;
  latestThemeRef.current = theme;
  latestPresetRef.current = cameraPreset;
  onPresetChangeRef.current = onCameraPresetChange;

  const [shouldInit, setShouldInit] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // The island keeps the visitor's own wall-clock time, at real speed, until a
  // preset or a faster rate is chosen. "Live" returns to the present.
  const [live, setLive] = useState<boolean>(true);
  const [speedIndex, setSpeedIndex] = useState<number>(0);
  const [activeTimePresetId, setActiveTimePresetId] =
    useState<TimePresetId | null>(null);
  const [seaPreset, setSeaPresetState] = useState<SeaStatePreset>("auto");
  const [skyPreset, setSkyPresetState] = useState<SkyPreset>("auto");
  const [compactHud, setCompactHud] = useState<boolean>(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia?.(COMPACT_HUD_QUERY).matches ?? false),
  );
  const [journal, setJournal] = useState<HabitatJournal | null>(null);
  const [journalOpen, setJournalOpen] = useState(false);
  // The spyglass: a closer look at Vapor Town.
  const [spyglass, setSpyglass] = useState(false);
  const [spyCanPan, setSpyCanPan] = useState(false);
  const [spyDragging, setSpyDragging] = useState(false);
  const [townLine, setTownLine] = useState("Vapor Town");
  const [singularityHud, setSingularityHud] = useState<SingularityHudSnapshot | null>(null);
  const [placeReadout, setPlaceReadout] = useState<PlaceReadout>({
    mode: LOCAL_WEATHER_DEFAULT === "off" ? "island" : "approx",
    active: false,
    attribution: "",
    licenseUrl: "",
    temperatureC: null,
    note: "",
  });
  const journalId = useId();
  const hudRef = useRef<HTMLDivElement | null>(null);
  const [hud, setHud] = useState<HudReadout>(() => {
    const ms = typeof window === "undefined" ? REFERENCE_WORLD_DAY_MS : localWorldMs();
    return hudFromState(evaluateSeascapeAt(ms, 0, "auto", "auto"), ms);
  });

  const seaPresetRef = useRef<SeaStatePreset>(seaPreset);
  seaPresetRef.current = seaPreset;
  const skyPresetRef = useRef<SkyPreset>(skyPreset);
  skyPresetRef.current = skyPreset;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia(COMPACT_HUD_QUERY);
    const onChange = () => setCompactHud(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // The journal closes on Escape from anywhere and on a press outside the controls.
  useEffect(() => {
    if (!journalOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      setJournalOpen(false);
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && hudRef.current?.contains(event.target)) return;
      setJournalOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [journalOpen]);

  useEffect(() => {
    if (shouldInit) return;
    const container = containerRef.current;
    if (!container) return;
    if (typeof IntersectionObserver === "undefined") {
      setShouldInit(true);
      return;
    }

    const proximityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          setShouldInit(true);
          proximityObserver.disconnect();
        }
      },
      { rootMargin: "320px 0px" },
    );
    proximityObserver.observe(container);

    return () => {
      proximityObserver.disconnect();
    };
  }, [hideCallout, shouldInit]);

  useEffect(() => {
    if (!shouldInit) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let qualityTier = detectQualityTier(cachedSoftwareWebGL ?? false);
    let renderer: THREE.WebGLRenderer;
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: qualityTier === "high",
        alpha: false,
        powerPreference: "high-performance",
      });
      gl = renderer.getContext();
      if (!gl) {
        setWebglError("WebGL context could not be initialized.");
        return;
      }
    } catch {
      setWebglError("WebGL is unavailable in this browser environment.");
      return;
    }

    setWebglError(null);

    const softwareRenderer = isSoftwareWebGL(gl);
    cachedSoftwareWebGL = softwareRenderer;
    const lowPowerGpu = !softwareRenderer && isLowPowerIntegratedGpu(gl);
    if (softwareRenderer || lowPowerGpu) {
      qualityTier = "low";
    }
    const shadowMapSize = softwareRenderer ? 768 : qualityTier === "low" ? 1024 : 2048;
    const fastShadowIntervalSec = softwareRenderer ? 0.35 : qualityTier === "low" ? 0.14 : 0.085;
    const computeMaxDpr = (canvasWidth: number, canvasHeight: number): number => {
      const dprCap = lowPowerGpu
        ? 1.35
        : qualityTier === "low"
          ? 1.5
          : hideCallout && canvasWidth > 1280
            ? 1.5
            : 2;
      const base = Math.min(window.devicePixelRatio || 1, dprCap);
      // Keep SwiftShader's CPU pixel budget bounded when vertical bleed tallies the canvas.
      if (softwareRenderer && canvasHeight > 680) {
        return Math.max(0.25, +(base * Math.sqrt(660 / canvasHeight)).toFixed(3));
      }
      return base;
    };
    const initialRect = container.getBoundingClientRect();
    let maxDpr = computeMaxDpr(initialRect.width, initialRect.height);
    let currentDpr = maxDpr;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = softwareRenderer
      ? THREE.BasicShadowMap
      : THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(currentDpr);

    const threeScene = new THREE.Scene();
    threeScene.background = null;
    const sceneFog = new THREE.FogExp2(0xc98b63, 0.00095);
    threeScene.fog = sceneFog;

    // Studio Environment Map (modulated dynamically across day/night via environmentIntensity!)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    threeScene.environment = envRenderTarget.texture;
    threeScene.environmentIntensity = 0.95;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // World clock. Live mode re-reads the wall clock every frame; otherwise the
    // world advances by rendered time times the chosen rate. ?seascapeHour=4.15
    // holds a fixed hour of the reference day for deterministic inspection.
    let worldMs = localWorldMs();
    let isLive = true;
    let isFrozen = false;
    let speedMultiplier = 1;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qHour = params.get("seascapeHour");
      if (qHour !== null && Number.isFinite(Number(qHour))) {
        worldMs = REFERENCE_WORLD_DAY_MS + wrapClockHour(Number(qHour)) * MS_PER_HOUR;
        isLive = false;
        isFrozen = true;
        setLive(false);
      }
    }

    let islandLife: IslandLifeAssembly | null = null;
    let singularityWorld: SingularityWorldAssembly | null = null;
    let lastSingularityHudKey = "";
    const syncSingularityHud = (snap: SingularityHudSnapshot): void => {
      const key = `${snap.beatIndex}:${snap.paused ? 1 : 0}:${snap.speed}:${snap.dismissedCount}:${snap.completed ? 1 : 0}:${snap.wonderBanner ?? ""}`;
      if (key === lastSingularityHudKey) return;
      lastSingularityHudKey = key;
      setSingularityHud(snap);
    };
    // The visitor's record. Another tab may be writing it too, so every change
    // starts from what storage holds now; a record from a newer version of this
    // page is read but never written back, because this code would drop what it
    // does not know. Held hours used for inspection never count as a visit.
    let habitatWritable = true;
    let habitat: HabitatState = sessionHabitat ?? newHabitat(localWorldMs());
    const loadHabitat = (): HabitatState => {
      try {
        const raw = window.localStorage.getItem(HABITAT_STORAGE_KEY);
        if (raw === null) {
          habitatWritable = true;
          return habitat;
        }
        habitatWritable = storedHabitatVersion(raw) <= HABITAT_VERSION;
        return parseHabitat(raw, localWorldMs());
      } catch {
        return habitat;
      }
    };
    const publishHabitat = (): void => {
      setJournal(describeHabitat(habitat));
      islandLife?.setGrowth(habitatGrowth(habitat));
    };
    const changeHabitat = (change: (current: HabitatState) => HabitatState): void => {
      habitat = change(loadHabitat());
      sessionHabitat = habitat;
      if (habitatWritable) {
        try {
          window.localStorage.setItem(HABITAT_STORAGE_KEY, serializeHabitat(habitat));
        } catch {
          // Storage can be unavailable (private mode, quota): the island still runs.
        }
      }
      publishHabitat();
    };
    habitat = loadHabitat();
    if (!visitRecordedThisLoad && !isFrozen) {
      // Once per page load, however often the stage mounts.
      visitRecordedThisLoad = true;
      changeHabitat((current) => recordVisit(current, localWorldMs()));
    } else {
      setJournal(describeHabitat(habitat));
    }
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== HABITAT_STORAGE_KEY) return;
      habitat = loadHabitat();
      publishHabitat();
    };
    window.addEventListener("storage", onStorage);

    let sightingClock = 0;
    const noteSightings = (dt: number, state: SeascapeState): void => {
      sightingClock += dt;
      // Only what happened in front of the visitor counts: live time at the
      // real rate, with the page showing. Jumping to a preset or running time
      // fast is looking around, not being there.
      if (sightingClock < 1.5 || !isLive || speedMultiplier !== 1 || document.hidden) return;
      sightingClock = 0;
      const light = Math.max(state.daylightFactor, state.goldenHourFactor, state.twilightFactor * 0.6);
      // A night runs from noon to noon, so one aurora is one sighting across midnight.
      const night = Math.floor((worldMs - 12 * MS_PER_HOUR) / (24 * MS_PER_HOUR));
      const ownWeather = skyPresetRef.current === "auto";
      const seenNow: Array<readonly [string, number]> = [];
      const life = seaLifeAt(worldMs, light);
      if (islandLife) {
        if (life.whale) seenNow.push(["whale", Math.floor(worldMs / WHALE_SLOT_MS)]);
        if (life.dolphins) seenNow.push(["dolphins", Math.floor(worldMs / DOLPHIN_SLOT_MS)]);
        if (life.ship && state.fogAmount < 0.5) {
          // On the horizon in the open water left of the laptop.
          const x = life.ship.fromX + (life.ship.toX - life.ship.fromX) * life.ship.progress;
          if (x > -740 && x < -350) seenNow.push(["ship", Math.floor(worldMs / SHIP_SLOT_MS)]);
        }
      }
      const town = islandLife?.townReport();
      if (town && state.fogAmount < 0.5) {
        // A town day runs from the small hours, when everyone is asleep.
        const townDay = Math.floor((worldMs - 3.5 * MS_PER_HOUR) / (24 * MS_PER_HOUR));
        if (town.festival) seenNow.push(["festival", townDay]);
        else if (town.marketDay && town.outdoors >= 10) seenNow.push(["market", townDay]);
        if (town.boatsOut >= 2) seenNow.push(["fleet", townDay]);
      }
      if (state.auroraActivity > 0.25 && state.cloudCover < 0.6) seenNow.push(["aurora", night]);
      if (ownWeather && state.stormActivity > 0.5) seenNow.push(["storm", night]);
      if (
        life.meteorShower &&
        state.nightFactor > 0.6 &&
        state.cloudCover < 0.55 &&
        state.fogAmount < 0.4
      ) {
        seenNow.push(["meteors", night]);
      }
      const fresh = seenNow.filter(([kind, occurrence]) => habitat.traits[`seen.${kind}`] !== occurrence);
      if (fresh.length === 0) return;
      changeHabitat((current) => {
        let next = current;
        for (const [kind, occurrence] of fresh) {
          if (next.traits[`seen.${kind}`] === occurrence) continue;
          next = setTrait(recordSighting(next, kind, worldMs), `seen.${kind}`, occurrence);
        }
        return next;
      });
    };

    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    // Lightning lasts a few frames; a capture can hold a stroke to look at it.
    let heldLightning: readonly [flash: number, bearing: number] | null = null;
    // The visitor's place and forecast, when there is one. A held hour keeps
    // the island's own sky and weather (it is for inspection), unless a
    // capture injected its own surroundings.
    let placeMode: PlaceMode = LOCAL_WEATHER_DEFAULT === "off" ? "island" : "approx";
    let weatherPayload: LocalWeatherPayload | null = null;
    let place: SeascapePlace | null = null;
    let injectedSurroundings = false;
    let placeNote = "";
    let sampledAtMs = Number.NaN;
    let sampledWeather: LocalWeatherInput | null = null;
    const surroundingsInUse = (): boolean =>
      injectedSurroundings || (!isFrozen && placeMode !== "island");
    const activePlace = (): SeascapePlace | null => (surroundingsInUse() ? place : null);
    const localWeatherNow = (): LocalWeatherInput | null => {
      if (!weatherPayload || !place || !surroundingsInUse()) return null;
      // The forecast changes over hours: one look every twenty island seconds is plenty.
      if (!(Math.abs(worldMs - sampledAtMs) < 20_000)) {
        sampledAtMs = worldMs;
        sampledWeather = localWeatherAt(weatherPayload, placeUtcMs(worldMs, place));
      }
      return sampledWeather;
    };
    const evaluateNow = (): SeascapeState => {
      const state = evaluateSeascapeAt(
        worldMs,
        elapsedSec,
        seaPresetRef.current,
        skyPresetRef.current,
        { place: activePlace(), localWeather: localWeatherNow() },
      );
      if (heldLightning) {
        return { ...state, lightningFlash: heldLightning[0], lightningBearing: heldLightning[1] };
      }
      // No flashing for visitors who ask for reduced motion: the squall stays dark.
      return reducedMotion && state.lightningFlash > 0 ? { ...state, lightningFlash: 0 } : state;
    };

    let elapsedSec = 0;
    let latestSeascape: SeascapeState = evaluateNow();

    const keyDirVec = new THREE.Vector3(
      latestSeascape.keyLightDir[0],
      latestSeascape.keyLightDir[1],
      latestSeascape.keyLightDir[2],
    );
    const lastShadowKeyDir = keyDirVec.clone();

    const sunLight = new THREE.DirectionalLight(0xffbe76, 3.2);
    sunLight.position.copy(keyDirVec).multiplyScalar(110);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 230;
    sunLight.shadow.camera.left = -52;
    sunLight.shadow.camera.right = 52;
    sunLight.shadow.camera.top = 42;
    sunLight.shadow.camera.bottom = -36;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.06;
    sunLight.shadow.radius = 2.5;
    threeScene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0xa8bfe6, 0x7a573e, 0.95);
    threeScene.add(hemiLight);

    const fillLight = new THREE.DirectionalLight(0xdce9ff, 0.34);
    fillLight.position.set(60, 28, 35);
    threeScene.add(fillLight);

    // Camera + Always-On Locked-Zoom OrbitControls
    const measureFraming = (widthOverride?: number, heightOverride?: number) => {
      const containerRect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(widthOverride ?? containerRect.width));
      const h = Math.max(1, Math.round(heightOverride ?? containerRect.height));
      const safeBand = safeBandRef.current;
      let bleedTop = 0;
      let bleedBottom = 0;
      if (safeBand) {
        const bandRect = safeBand.getBoundingClientRect();
        bleedTop = Math.max(0, bandRect.top - containerRect.top);
        bleedBottom = Math.max(0, containerRect.bottom - bandRect.bottom);
      }
      return computeCameraFraming({
        canvasWidth: w,
        canvasHeight: h,
        bleedTop,
        bleedBottom,
      });
    };

    const cameraTarget = hideCallout ? COASTAL_DESK_TARGET : CAMERA_TARGET;
    const deskDistanceScale = hideCallout ? COASTAL_DESK_DISTANCE / CAMERA_PRESETS.hero.distance : 1;
    const initialFraming = measureFraming();
    let currentDistanceScale = initialFraming.distanceScale;
    const camera = new THREE.PerspectiveCamera(
      34,
      initialFraming.visibleAspect,
      0.15,
      2200,
    );
    const applyCameraProjection = (framing: ReturnType<typeof computeCameraFraming>): void => {
      camera.aspect = framing.visibleAspect;
      if (framing.hasViewOffset) {
        camera.setViewOffset(
          framing.canvasWidth,
          framing.visibleHeight,
          0,
          -framing.bleedTop,
          framing.canvasWidth,
          framing.canvasHeight,
        );
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
    };
    applyCameraProjection(initialFraming);
    camera.position.copy(
      computePresetPosition(latestPresetRef.current, currentDistanceScale * deskDistanceScale, cameraTarget),
    );
    renderer.setSize(initialFraming.canvasWidth, initialFraming.canvasHeight, false);

    const MIN_ORBIT_DISTANCE = 1.65;
    const MAX_ORBIT_DISTANCE = 15.0;

    // Allow pinch-to-zoom (trackpad ctrlKey wheel + touch 2-finger pinch) and
    // Ctrl/Cmd+wheel to zoom in/out of the 3D world without trapping plain page scrolling.
    const onCanvasWheelCapture = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.metaKey) {
        e.stopImmediatePropagation();
      }
    };
    canvas.addEventListener("wheel", onCanvasWheelCapture, { capture: true, passive: true });

    const controls = new OrbitControls(camera, canvas);
    controls.enabled = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enableZoom = true;
    controls.zoomSpeed = 0.9;
    controls.minDistance = MIN_ORBIT_DISTANCE;
    controls.maxDistance = MAX_ORBIT_DISTANCE;
    controls.enablePan = false;
    controls.minAzimuthAngle = -0.75;
    controls.maxAzimuthAngle = 0.75;
    controls.minPolarAngle = Math.PI * 0.24;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.copy(cameraTarget);
    controls.update();

    const offscreenCanvas = document.createElement("canvas");
    offscreenCanvas.width = CANVAS_WIDTH;
    offscreenCanvas.height = CANVAS_HEIGHT;

    const canvasTexture = new THREE.CanvasTexture(offscreenCanvas);
    canvasTexture.colorSpace = THREE.SRGBColorSpace;
    canvasTexture.generateMipmaps = false;
    canvasTexture.minFilter = THREE.LinearFilter;
    canvasTexture.magFilter = THREE.LinearFilter;

    // Stage 0: Desk + centered MacBook Air 13.6" (with underlit keyboard & screen spill)
    const deskProps = buildCozyDeskProps();
    threeScene.add(deskProps.group);

    const macbook = buildMacBookPro(canvasTexture, latestThemeRef.current.mode);
    macbook.group.position.set(0, 0.04, 0.15);
    threeScene.add(macbook.group);
    const deskPhone = hideCallout ? buildDeskIPhone() : null;
    if (deskPhone) threeScene.add(deskPhone.group);

    let glass: ReturnType<typeof buildGlassWithCaustics> | null = null;
    let oceanDeck: ReturnType<typeof buildOceanDeck> | null = null;
    let coastalBirds: ReturnType<typeof buildCoastalBirds> | null = null;
    let volumetricVapor: ReturnType<typeof buildVolumetricVapor> | null = null;
    let studioEnv: ReturnType<typeof buildDappledStudioEnvironment> | null =
      null;
    let windTree: ReturnType<typeof buildWindTree> | null = null;

    // Rain and snow load the first time either falls. Visitors who ask for
    // reduced motion get the grey light and the veil without the falling.
    let precipitation: PrecipitationAssembly | null = null;
    let precipitationRequested = false;
    const ensurePrecipitation = (): void => {
      if (precipitationRequested || reducedMotion) return;
      precipitationRequested = true;
      void import("../webgl/precipitation.js")
        .then(({ buildPrecipitation }) => {
          if (disposed) return;
          precipitation = buildPrecipitation(softwareRenderer ? "low" : qualityTier);
          threeScene.add(precipitation.group);
          needsImmediateRender = true;
          startLoop();
        })
        .catch((error: unknown) => {
          console.warn("Rain and snow did not load; the seascape continues without them.", error);
        });
    };

    const glassWorldPos = new THREE.Vector3(
      deskPhone ? -2.18 : -1.94,
      0.42,
      deskPhone ? 0.55 : -0.15,
    );

    // ---- The spyglass ---------------------------------------------------------
    // A closer look at Vapor Town: the camera lifts a little, turns to the town
    // and narrows its field of view. The desk's own camera is put back before
    // the orbit controls run, so they never see the borrowed pose.
    let spyOn = false;
    let spyBlend = 0;
    let spyApplied = false;
    let spyYaw = 0;
    let spyPitch = 0;
    let townLineClock = 0;
    let lastTownLine = "";
    const heroPos = new THREE.Vector3();
    const heroQuat = new THREE.Quaternion();
    const spyEye = new THREE.Vector3(0.45, 2.2, 2.75);
    const spyTarget = new THREE.Vector3();
    const spyQuat = new THREE.Quaternion();
    const spyMatrix = new THREE.Matrix4();
    const HERO_FOV = 34;
    const HERO_HALF_TAN = Math.tan(THREE.MathUtils.degToRad(HERO_FOV / 2));
    // Wide screens see the whole town; narrow ones see part of it and can drag.
    const spyHalfTan = (): number =>
      Math.min(Math.tan(THREE.MathUtils.degToRad(6.2)), Math.tan(THREE.MathUtils.degToRad(12.6)) / camera.aspect);
    const spyLimits = (): { yaw: number; pitch: number; halfH: number; halfV: number } => {
      const halfV = Math.atan(spyHalfTan());
      const halfH = Math.atan(spyHalfTan() * camera.aspect);
      return {
        yaw: Math.max(0, THREE.MathUtils.degToRad(13) - halfH),
        pitch: Math.max(0, THREE.MathUtils.degToRad(6.6) - halfV),
        halfH,
        halfV,
      };
    };
    const syncSpyCanPan = (): void => {
      const limits = spyLimits();
      setSpyCanPan(limits.yaw > 0 || limits.pitch > 0);
    };
    const restoreHeroCamera = (): void => {
      if (!spyApplied) return;
      camera.position.copy(heroPos);
      camera.quaternion.copy(heroQuat);
      if (camera.fov !== HERO_FOV) {
        camera.fov = HERO_FOV;
        camera.updateProjectionMatrix();
      }
      spyApplied = false;
    };
    const applySpyglass = (dt: number): void => {
      const want = spyOn ? 1 : 0;
      if (spyBlend === 0 && want === 0) {
        spyYaw = 0;
        spyPitch = 0;
        controls.enabled = true;
        if (camera.fov !== HERO_FOV) {
          camera.fov = HERO_FOV;
          camera.updateProjectionMatrix();
        }
        return;
      }
      spyBlend = reducedMotion ? want : spyBlend + (want - spyBlend) * (1 - Math.exp(-4.6 * dt));
      if (Math.abs(want - spyBlend) < 0.002) spyBlend = want;
      if (spyBlend === 0 && want === 0) {
        spyYaw = 0;
        spyPitch = 0;
        controls.enabled = true;
        if (camera.fov !== HERO_FOV) {
          camera.fov = HERO_FOV;
          camera.updateProjectionMatrix();
        }
        return;
      }
      controls.enabled = false;
      const ease = spyBlend * spyBlend * (3 - 2 * spyBlend);
      heroPos.copy(camera.position);
      heroQuat.copy(camera.quaternion);
      spyApplied = true;
      const centre = islandLife?.townReport().centre ?? TOWN_VIEW_CENTRE;
      camera.position.lerpVectors(heroPos, spyEye, ease);
      const limits = spyLimits();
      spyYaw = clamp(spyYaw, -limits.yaw, limits.yaw);
      spyPitch = clamp(spyPitch, -limits.pitch, limits.pitch);
      const dx = centre[0] - camera.position.x;
      // Aimed a little below the square, so the quay clears the controls.
      const dy = centre[1] - 1.5 - camera.position.y;
      const dz = centre[2] - camera.position.z;
      const yaw = Math.atan2(dx, -dz) + spyYaw;
      const pitch = Math.atan2(dy, Math.hypot(dx, dz)) + spyPitch;
      spyTarget.set(
        camera.position.x + Math.sin(yaw) * Math.cos(pitch) * 100,
        camera.position.y + Math.sin(pitch) * 100,
        camera.position.z - Math.cos(yaw) * Math.cos(pitch) * 100,
      );
      spyMatrix.lookAt(camera.position, spyTarget, camera.up);
      spyQuat.setFromRotationMatrix(spyMatrix);
      camera.quaternion.copy(heroQuat).slerp(spyQuat, ease);
      const halfTan = HERO_HALF_TAN + (spyHalfTan() - HERO_HALF_TAN) * ease;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfTan));
      camera.updateProjectionMatrix();
    };
    // Dragging pans the closer view across the town.
    let spyDrag: { id: number; x: number; y: number } | null = null;
    const onSpyPointerDown = (e: PointerEvent): void => {
      if (!spyOn) return;
      const limits = spyLimits();
      if (limits.yaw <= 0 && limits.pitch <= 0) return;
      spyDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      setSpyDragging(true);
    };
    const onSpyPointerMove = (e: PointerEvent): void => {
      if (!spyOn || !spyDrag || spyDrag.id !== e.pointerId) return;
      const rect = canvas.getBoundingClientRect();
      const limits = spyLimits();
      spyYaw -= ((e.clientX - spyDrag.x) / Math.max(1, rect.width)) * 2 * limits.halfH;
      spyPitch += ((e.clientY - spyDrag.y) / Math.max(1, rect.height)) * 2 * limits.halfV;
      spyDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      needsImmediateRender = true;
    };
    const onSpyPointerUp = (e: PointerEvent): void => {
      if (spyDrag?.id === e.pointerId) {
        spyDrag = null;
        setSpyDragging(false);
      }
    };
    canvas.addEventListener("pointerdown", onSpyPointerDown, { passive: true });
    window.addEventListener("pointermove", onSpyPointerMove, { passive: true });
    window.addEventListener("pointerup", onSpyPointerUp, { passive: true });
    window.addEventListener("pointercancel", onSpyPointerUp, { passive: true });

    let presetTweenTarget: THREE.Vector3 | null = null;
    let isVisible = true;
    let tabActive = isTabActive();
    let rafId: number | null = null;
    let stageRafId: number | null = null;
    let lastTimeMs = 0;
    let lastWorldWallMs = performance.now();
    let contextLost = false;
    let presetAtMs: number | null = null;
    let shadowElapsed = 0;
    let emaFrameMs = 16.6;
    let dprEvalElapsed = 0;
    let lastDprStepDownSec = -100;
    let disposed = false;
    let lastUploadedKey = "";
    let lastTextureUploadMs = -1000;
    let pendingTextureUpload = false;
    let lastTelemetryPublishMs = -1000;
    let lastHudKey = "";
    let sceneAssembled = false;
    let completeFrameRendered = false;
    let needsImmediateRender = true;
    let lastSoftwareRenderMs = -1000;

    const publishTelemetry = (s: SeascapeState): void => {
      if (typeof window === "undefined") return;
      lastTelemetryPublishMs = performance.now();
      window.__VAPOR_SEASCAPE_TELEMETRY__ = {
        qualityTier,
        isSoftwareRenderer: softwareRenderer,
        dpr: currentDpr,
        emaFrameMs: +emaFrameMs.toFixed(2),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        programs: renderer.info.programs?.length ?? 0,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        worldMs,
        live: isLive,
        speed: isFrozen ? 0 : speedMultiplier,
        clockHour: +s.clockHour.toFixed(3),
        formattedClock: s.formattedClock,
        phaseLabel: s.phaseLabel,
        weatherLabel: s.weatherLabel,
        weatherSource: s.weatherSource,
        placeMode,
        realSky: s.realSky,
        rainAmount: s.rainAmount,
        snowAmount: s.snowAmount,
        moonPhaseLabel: s.moonPhaseLabel,
        fogAmount: s.fogAmount,
        sunElevationDeg: s.sunElevationDeg,
        moonElevationDeg: s.moonElevationDeg,
        moonIllumination: s.moonIllumination,
        tideLabel: s.tideLabel,
        tideOffsetUnits: s.tideOffsetUnits,
        windSpeedMps: s.windSpeedMps,
        waterTurbulence: s.waterTurbulence,
        keyboardBacklight: s.keyboardBacklight,
        screenGlowIntensity: s.screenGlowIntensity,
        bioluminescence: s.bioluminescence,
        birdActivity: s.birdActivity,
        lightningFlash: s.lightningFlash,
      };
    };

    const applySeascapeToLights = (s: SeascapeState, forceHud = false): void => {
      keyDirVec.set(s.keyLightDir[0], s.keyLightDir[1], s.keyLightDir[2]);
      sunLight.position.copy(keyDirVec).multiplyScalar(110);
      sunLight.color.setRGB(s.keyLightColor[0], s.keyLightColor[1], s.keyLightColor[2]);
      sunLight.intensity = s.keyLightIntensity;

      if (keyDirVec.distanceToSquared(lastShadowKeyDir) > 1.2e-5) {
        lastShadowKeyDir.copy(keyDirVec);
        shadowElapsed = 0;
        renderer.shadowMap.needsUpdate = true;
      }

      hemiLight.color.setRGB(s.hemiSkyColor[0], s.hemiSkyColor[1], s.hemiSkyColor[2]);
      hemiLight.groundColor.setRGB(
        s.hemiGroundColor[0],
        s.hemiGroundColor[1],
        s.hemiGroundColor[2],
      );
      hemiLight.intensity = s.hemiIntensity;

      fillLight.color.setRGB(s.fillLightColor[0], s.fillLightColor[1], s.fillLightColor[2]);
      fillLight.intensity = s.fillLightIntensity;

      sceneFog.color.setRGB(s.fogColor[0], s.fogColor[1], s.fogColor[2]);
      sceneFog.density = s.fogDensity;

      renderer.toneMappingExposure = s.toneMappingExposure;
      // Scale RoomEnvironment IBL naturally so night scenes aren't washed out by studio daylight!
      threeScene.environmentIntensity = 0.24 + 0.82 * (1 - s.nightFactor * 0.82);

      macbook.setLighting(
        s.keyboardBacklight,
        s.screenGlowIntensity,
        latestThemeRef.current.accent,
      );

      // A preset stays marked only while the island is still near that moment.
      if (presetAtMs !== null && Math.abs(worldMs - presetAtMs) > 20 * 60_000) {
        presetAtMs = null;
        setActiveTimePresetId(null);
      }
      const nextHudKey = `${s.formattedClock}|${s.phaseLabel}|${s.tideLabel}|${s.weatherLabel}|${s.weatherSource}`;
      if (forceHud || nextHudKey !== lastHudKey) {
        lastHudKey = nextHudKey;
        setHud(hudFromState(s, worldMs));
      }
      if (forceHud) {
        publishTelemetry(s);
      }
    };

    const stopLoop = (): void => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTimeMs = 0;
    };

    const tick = (nowMs: number): void => {
      rafId = null;
      if (disposed || contextLost || !isVisible || !tabActive) return;

      if (
        softwareRenderer &&
        completeFrameRendered &&
        !needsImmediateRender &&
        nowMs - lastSoftwareRenderMs < 260
      ) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      needsImmediateRender = false;
      lastSoftwareRenderMs = nowMs;

      const hasPrev = lastTimeMs !== 0;
      const rawDeltaMs = hasPrev ? nowMs - lastTimeMs : 16.6;
      const dt = hasPrev ? clamp(rawDeltaMs / 1000, 0.001, 0.05) : 1 / 60;
      lastTimeMs = nowMs;
      elapsedSec += dt;

      // Island time follows the wall clock at the chosen rate, whatever the
      // frame rate: the animation step is clamped, the clock is not.
      const wallDeltaMs = Math.max(0, nowMs - lastWorldWallMs);
      lastWorldWallMs = nowMs;
      if (isLive) {
        worldMs = localWorldMs();
      } else if (!isFrozen) {
        worldMs += wallDeltaMs * speedMultiplier;
      }

      latestSeascape = evaluateNow();
      applySeascapeToLights(latestSeascape);

      // Dynamic frame-time governor (non-oscillating adaptive DPR scaler with 8s cooldown)
      if (hasPrev) {
        const frameMs = clamp(rawDeltaMs, 4, 100);
        emaFrameMs = emaFrameMs * 0.92 + frameMs * 0.08;
        dprEvalElapsed += dt;
        if (dprEvalElapsed >= 1.5) {
          dprEvalElapsed = 0;
          if (emaFrameMs > 22.0 && currentDpr > 1.0) {
            currentDpr = Math.max(1.0, +(currentDpr - 0.25).toFixed(2));
            lastDprStepDownSec = elapsedSec;
            renderer.setPixelRatio(currentDpr);
          } else if (
            emaFrameMs < 9.5 &&
            currentDpr < maxDpr &&
            elapsedSec - lastDprStepDownSec >= 8.0
          ) {
            currentDpr = Math.min(maxDpr, +(currentDpr + 0.15).toFixed(2));
            renderer.setPixelRatio(currentDpr);
          }
        }
      }

      restoreHeroCamera();
      if (presetTweenTarget !== null) {
        const alpha = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(presetTweenTarget, alpha);
        if (camera.position.distanceToSquared(presetTweenTarget) < 0.0001) {
          camera.position.copy(presetTweenTarget);
          presetTweenTarget = null;
        }
      }

      controls.update();
      applySpyglass(dt);
      townLineClock += dt;
      if (spyOn && islandLife && townLineClock > 0.8) {
        townLineClock = 0;
        const line = describeTown(islandLife.townReport());
        if (line !== lastTownLine) {
          lastTownLine = line;
          setTownLine(line);
        }
      }

      studioEnv?.update(elapsedSec, latestSeascape);
      oceanDeck?.update(elapsedSec, latestSeascape);
      coastalBirds?.update(elapsedSec, latestSeascape);
      islandLife?.update(elapsedSec, latestSeascape);
      if (singularityWorld) {
        const sChanged = singularityWorld.update(dt, elapsedSec, latestSeascape);
        if (sChanged) {
          syncSingularityHud(singularityWorld.hudSnapshot());
          updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, false);
        }
      }
      if (pendingTextureUpload) {
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, false);
      }
      noteSightings(dt, latestSeascape);
      windTree?.update(elapsedSec, latestSeascape);
      volumetricVapor?.update(elapsedSec, latestSeascape);
      if (latestSeascape.rainAmount > 0.01 || latestSeascape.snowAmount > 0.01) ensurePrecipitation();
      precipitation?.update(elapsedSec, latestSeascape);
      deskProps.update(elapsedSec, latestSeascape);
      if (glass) {
        const sunTrans = windTree
          ? windTree.sampleSunTransmission(glassWorldPos, keyDirVec, elapsedSec)
          : 1;
        glass.update(renderer, elapsedSec, sunTrans, latestSeascape);
      }

      const activeShadowIntervalSec =
        speedMultiplier <= 1 ? 1.5 : fastShadowIntervalSec;
      shadowElapsed += dt;
      if (shadowElapsed >= activeShadowIntervalSec) {
        shadowElapsed = 0;
        renderer.shadowMap.needsUpdate = true;
      }

      volumetricVapor?.renderPass(renderer, camera);
      renderer.render(threeScene, camera);
      restoreHeroCamera();
      if (nowMs - lastTelemetryPublishMs >= 100) {
        publishTelemetry(latestSeascape);
      }

      if (sceneAssembled && !completeFrameRendered) {
        completeFrameRendered = true;
        setSceneReady(true);
      }

      rafId = requestAnimationFrame(tick);
    };

    const startLoop = (): void => {
      if (disposed || contextLost || !isVisible || !tabActive) return;
      if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const unsubscribeTab = subscribeTabActivity((active: boolean) => {
      tabActive = active;
      if (!active) {
        stopLoop();
      } else {
        lastTimeMs = 0;
        lastWorldWallMs = performance.now();
        startLoop();
      }
    });

    const updateTextureIfNeeded = (
      nextScene: EvaluatedScene,
      nextTheme: TerminalTheme,
      force = false,
    ): void => {
      const sRev = singularityWorld ? singularityWorld.revisionKey() : "";
      const nextKey = singularityWorld
        ? `sw:${nextTheme.id}:${sRev}`
        : `${nextScene.revisionKey}:${nextTheme.id}`;
      if (!force && nextKey === lastUploadedKey) {
        pendingTextureUpload = false;
        return;
      }
      const nowMs = performance.now();
      const minUploadIntervalMs = softwareRenderer
        ? 500
        : singularityWorld?.isAnimatingTransition()
          ? 32
          : 62;
      if (!force && nowMs - lastTextureUploadMs < minUploadIntervalMs) {
        pendingTextureUpload = true;
        return;
      }
      pendingTextureUpload = false;
      lastUploadedKey = nextKey;
      lastTextureUploadMs = nowMs;
      if (singularityWorld) {
        const sw = singularityWorld;
        renderSceneToCanvas(offscreenCanvas, sw.rexScene(elapsedSec), nextTheme, true, (ctx) =>
          sw.paintMacBook(ctx, elapsedSec),
        );
        deskPhone?.paintOverlay(sw.phoneRevisionKey(), (ctx, w, h) => sw.paintPhone(ctx, w, h));
      } else {
        renderSceneToCanvas(offscreenCanvas, nextScene, nextTheme, true);
        deskPhone?.update(nextScene.coastalStep);
      }
      canvasTexture.needsUpdate = true;
    };

    const applyTheme = (nextTheme: TerminalTheme): void => {
      macbook.setThemeMode(nextTheme.mode);
      macbook.setLighting(
        latestSeascape.keyboardBacklight,
        latestSeascape.screenGlowIntensity,
        nextTheme.accent,
      );
      needsImmediateRender = true;
    };

    const setPreset = (preset: CameraPreset): void => {
      presetTweenTarget = computePresetPosition(preset, currentDistanceScale * deskDistanceScale, cameraTarget);
      needsImmediateRender = true;
    };

    const zoomBy = (factor: number): void => {
      if (spyOn) return;
      const basePos = presetTweenTarget ?? camera.position;
      const offset = basePos.clone().sub(controls.target);
      const nextDist = clamp(
        offset.length() * factor,
        MIN_ORBIT_DISTANCE,
        MAX_ORBIT_DISTANCE,
      );
      offset.setLength(nextDist);
      presetTweenTarget = controls.target.clone().add(offset);
      needsImmediateRender = true;
      startLoop();
    };

    const refreshNow = (): void => {
      latestSeascape = evaluateNow();
      applySeascapeToLights(latestSeascape, true);
      renderer.shadowMap.needsUpdate = true;
      needsImmediateRender = true;
      startLoop();
    };

    const setWorldMs = (nextMs: number, frozen: boolean): void => {
      worldMs = nextMs;
      isLive = false;
      isFrozen = frozen;
      sampledAtMs = Number.NaN;
      islandLife?.weatherChanged();
      refreshNow();
      publishPlace();
      publishTelemetry(latestSeascape);
    };

    // A preset travels to the next time its scene really occurs on the island.
    const jumpToPreset = (id: TimePresetId): void => {
      const from = isFrozen ? worldMs : isLive ? localWorldMs() : worldMs;
      const at = findNextOccurrence(id, from, 31, activePlace());
      // Mark the new moment first: refreshing clears a preset the island has left.
      presetAtMs = at;
      setWorldMs(at, isFrozen);
      publishTelemetry(latestSeascape);
    };

    const goLive = (): void => {
      presetAtMs = null;
      isLive = true;
      isFrozen = false;
      speedMultiplier = 1;
      worldMs = localWorldMs();
      sampledAtMs = Number.NaN;
      islandLife?.weatherChanged();
      refreshNow();
      // Leaving a held hour: the visitor's own sky and weather come back.
      if (!weatherAsked && placeMode !== "island") setPlaceMode(placeMode, false);
      else publishPlace();
      publishTelemetry(latestSeascape);
    };

    const setSpeedControl = (multiplier: number): void => {
      speedMultiplier = Math.max(0, multiplier);
      isFrozen = false;
      if (speedMultiplier !== 1) isLive = false;
      publishTelemetry(latestSeascape);
      needsImmediateRender = true;
      startLoop();
    };

    const setSeaPresetControl = (nextSea: SeaStatePreset): void => {
      seaPresetRef.current = nextSea;
      islandLife?.weatherChanged();
      refreshNow();
      publishTelemetry(latestSeascape);
    };

    const setSkyPresetControl = (nextSky: SkyPreset): void => {
      skyPresetRef.current = nextSky;
      islandLife?.weatherChanged();
      refreshNow();
      publishTelemetry(latestSeascape);
    };

    // ---- The visitor's own sky and weather ----
    const FORECAST_UNAVAILABLE_NOTE = "The forecast for your place is not available right now.";
    const publishPlace = (): void => {
      const inUse = weatherPayload !== null && place !== null && surroundingsInUse();
      setPlaceReadout({
        mode: placeMode,
        active: inUse,
        attribution: inUse ? (weatherPayload?.attribution ?? "") : "",
        licenseUrl: inUse ? (weatherPayload?.licenseUrl ?? "") : "",
        temperatureC: inUse ? localTemperatureAt(weatherPayload, Date.now()) : null,
        note: placeNote,
      });
    };
    const applyWeather = (payload: LocalWeatherPayload | null): void => {
      weatherPayload = payload;
      place = payload ? placeOfWeather(payload, -new Date().getTimezoneOffset()) : null;
      sampledAtMs = Number.NaN;
      islandLife?.weatherChanged();
      publishPlace();
      // Before the scene is assembled the first complete frame picks this up;
      // drawing a partial scene now would only delay it.
      if (sceneAssembled) refreshNow();
      else {
        latestSeascape = evaluateNow();
        publishTelemetry(latestSeascape);
      }
    };
    let weatherRequest = 0;
    let weatherAsked = false;
    const keepStillValidForecast = (): boolean =>
      weatherPayload !== null && localWeatherAt(weatherPayload, Date.now()) !== null;
    const requestWeather = (
      position: { readonly lat: number; readonly lon: number } | null,
      isRefresh = false,
    ): void => {
      const request = ++weatherRequest;
      weatherAsked = true;
      // Only a grid cell ever leaves the browser.
      const query = position
        ? `?lat=${snapToWeatherGrid(position.lat)}&lon=${snapToWeatherGrid(position.lon)}`
        : "";
      void fetch(`/api/weather${query}`, { headers: { accept: "application/json" } })
        .then((response) => (response.ok ? response.text() : ""))
        .then((body) => {
          if (disposed || request !== weatherRequest || injectedSurroundings) return;
          const payload = parseLocalWeather(body);
          if (payload) {
            if (placeNote === FORECAST_UNAVAILABLE_NOTE) placeNote = "";
            applyWeather(payload);
            return;
          }
          if (isRefresh && keepStillValidForecast()) return;
          if (placeMode !== "island") {
            placeNote = FORECAST_UNAVAILABLE_NOTE;
          }
          applyWeather(null);
        })
        .catch(() => {
          if (disposed || request !== weatherRequest || injectedSurroundings) return;
          if (isRefresh && keepStillValidForecast()) return;
          placeNote = FORECAST_UNAVAILABLE_NOTE;
          applyWeather(null);
        });
    };
    /** Asks the browser for a position; `prompt` false never shows a permission dialog. */
    const requestPrecise = (prompt: boolean, isRefresh = false): void => {
      const fallBack = (note: string): void => {
        if (disposed || placeMode !== "precise") return;
        if (isRefresh && weatherPayload?.precise) {
          requestWeather(weatherPayload.cell, true);
          return;
        }
        placeMode = "approx";
        placeNote = note;
        changeHabitat((current) => setTrait(current, PLACE_TRAIT, "approx"));
        requestWeather(null);
      };
      const locate = (): void => {
        navigator.geolocation.getCurrentPosition(
          (found) => {
            if (disposed || placeMode !== "precise") return;
            requestWeather({ lat: found.coords.latitude, lon: found.coords.longitude }, isRefresh);
          },
          () => fallBack("Your location was not shared, so the island uses the approximate place."),
          { enableHighAccuracy: false, maximumAge: 60 * 60_000, timeout: 20_000 },
        );
      };
      if (!("geolocation" in navigator)) {
        fallBack("This browser cannot share a location, so the island uses the approximate place.");
      } else if (prompt) {
        locate();
      } else {
        // A return visit or background refresh: never re-prompt; keep any session cell already granted.
        void (navigator.permissions?.query({ name: "geolocation" }) ?? Promise.reject(new Error("unsupported")))
          .then((status) => {
            if (status.state !== "granted") throw new Error("not granted");
            locate();
          })
          .catch(() => {
            if (disposed || placeMode !== "precise") return;
            if (isRefresh && weatherPayload?.precise) {
              requestWeather(weatherPayload.cell, true);
              return;
            }
            // Not allowed any more: the approximate place, until they press again.
            placeMode = "approx";
            publishPlace();
            requestWeather(null);
          });
      }
    };
    const setPlaceMode = (next: PlaceMode, fromVisitor: boolean): void => {
      placeMode = next;
      placeNote = "";
      injectedSurroundings = false;
      if (fromVisitor) changeHabitat((current) => setTrait(current, PLACE_TRAIT, next));
      if (next === "island") {
        weatherRequest++;
        applyWeather(null);
      } else if (next === "precise") {
        publishPlace();
        requestPrecise(fromVisitor);
      } else {
        publishPlace();
        requestWeather(null);
      }
    };
    const cyclePlaceMode = (): void => {
      const index = PLACE_MODE_ORDER.indexOf(placeMode);
      setPlaceMode(PLACE_MODE_ORDER[(index + 1) % PLACE_MODE_ORDER.length] ?? "approx", true);
    };
    {
      const remembered = habitat.traits[PLACE_TRAIT];
      if (remembered === "approx" || remembered === "precise" || remembered === "island") {
        placeMode = remembered;
      }
      publishPlace();
      if (!isFrozen && placeMode !== "island") setPlaceMode(placeMode, false);
    }
    const weatherTimer = window.setInterval(() => {
      if (disposed || document.hidden || injectedSurroundings || isFrozen) return;
      if (placeMode === "precise") requestPrecise(false, true);
      else if (placeMode === "approx") requestWeather(null, true);
      publishPlace();
    }, WEATHER_REFRESH_MS);

    if (typeof window !== "undefined") {
      window.__VAPOR_SEASCAPE_SET__ = (
        hour: number,
        nextSea?: SeaStatePreset,
        nextSky: SkyPreset = "clear",
      ) => {
        if (nextSea) {
          seaPresetRef.current = nextSea;
          setSeaPresetState(nextSea);
        }
        skyPresetRef.current = nextSky;
        setSkyPresetState(nextSky);
        islandLife?.weatherChanged();
        setLive(false);
        setActiveTimePresetId(null);
        setWorldMs(REFERENCE_WORLD_DAY_MS + wrapClockHour(hour) * MS_PER_HOUR, true);
      };
      window.__VAPOR_SEASCAPE_DEBUG__ = {
        setWorldMs: (nextMs: number, frozen = true) => {
          setLive(false);
          setActiveTimePresetId(null);
          setWorldMs(nextMs, frozen);
        },
        setSpeed: (multiplier: number) => {
          if (multiplier !== 1) setLive(false);
          setSpeedControl(multiplier);
        },
        setSpyglass: (on: boolean) => {
          setSpyglass(on);
          setSpyglassControl(on, true);
        },
        town: () => islandLife?.townReport() ?? null,
        holdLightning: (flash: number | null, bearing = 0) => {
          heldLightning = flash === null ? null : [Math.min(1, Math.max(0, flash)), bearing];
          needsImmediateRender = true;
        },
        setSurroundings: (nextPlace: SeascapePlace | null, weather?: unknown) => {
          weatherRequest++;
          placeNote = "";
          injectedSurroundings = nextPlace !== null;
          weatherPayload = nextPlace ? parseLocalWeather(weather) : null;
          place = nextPlace;
          sampledAtMs = Number.NaN;
          islandLife?.weatherChanged();
          publishPlace();
          refreshNow();
        },
        goLive: () => {
          setLive(true);
          setSpeedIndex(0);
          setActiveTimePresetId(null);
          goLive();
        },
      };
    }

    // Stage 0 first-frame render & fade-in (skip throwaway intermediate rasterizations on software GL)
    applySeascapeToLights(latestSeascape, true);
    updateTextureIfNeeded(
      latestSceneRef.current,
      latestThemeRef.current,
      true,
    );
    if (!softwareRenderer) {
      renderer.shadowMap.needsUpdate = true;
      renderer.render(threeScene, camera);
    }
    setCanvasReady(true);

    // Stage 3: Timber platform & dock + rocky island shoreline + coastal seabirds
    const runStage3 = (): void => {
      stageRafId = null;
      if (disposed) return;

      studioEnv = buildDappledStudioEnvironment(keyDirVec);
      threeScene.add(studioEnv.group);

      windTree = buildWindTree(keyDirVec, qualityTier);
      threeScene.add(windTree.group);

      coastalBirds = buildCoastalBirds(qualityTier);
      threeScene.add(coastalBirds.group);
      // The sailboat, the islander and sea life are not needed for the first
      // frame: they load as their own chunk and join the scene when it arrives.
      void import("../webgl/island-life.js")
        .then(({ buildIslandLife }) => {
          if (disposed) return;
          islandLife = buildIslandLife(qualityTier);
          threeScene.add(islandLife.group);
          islandLife.setGrowth(habitatGrowth(habitat));
          // The town plans around the sky to come: the visitor's own, when the island has it.
          islandLife.setForecast((atMs) => {
            const here = activePlace();
            return evaluateSeascapeAt(atMs, 0, seaPresetRef.current, skyPresetRef.current, {
              place: here,
              localWeather:
                weatherPayload && here ? localWeatherAt(weatherPayload, placeUtcMs(atMs, here)) : null,
            });
          });
          islandLife.update(elapsedSec, latestSeascape);
          oceanDeck?.setSailboatPresent(true);
          needsImmediateRender = true;
          startLoop();
        })
        .catch((error: unknown) => {
          console.warn("Island life did not load; the seascape continues without it.", error);
        });

      if (hideCallout) {
        void import("../webgl/singularity-world.js")
          .then(({ buildSingularityWorld }) => {
            if (disposed) return;
            singularityWorld = buildSingularityWorld(qualityTier);
            threeScene.add(singularityWorld.group);
            singularityWorld.update(0, elapsedSec, latestSeascape);
            syncSingularityHud(singularityWorld.hudSnapshot());
            updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
            if (typeof window !== "undefined") {
              window.__VAPOR_SINGULARITY_DEBUG__ = {
                setBeat: (beatIndex: number, progress = 0.85) => {
                  if (!singularityWorld) return null;
                  const snap = singularityWorld.jumpBeat(beatIndex, progress);
                  singularityWorld.update(0, elapsedSec, latestSeascape);
                  syncSingularityHud(snap);
                  updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
                  needsImmediateRender = true;
                  startLoop();
                  return snap;
                },
                next: () => {
                  if (!singularityWorld) return null;
                  const snap = singularityWorld.nextBeat();
                  singularityWorld.update(0, elapsedSec, latestSeascape);
                  syncSingularityHud(snap);
                  updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
                  needsImmediateRender = true;
                  startLoop();
                  return snap;
                },
                reset: () => {
                  if (!singularityWorld) return null;
                  const snap = singularityWorld.reset();
                  singularityWorld.update(0, elapsedSec, latestSeascape);
                  syncSingularityHud(snap);
                  updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
                  needsImmediateRender = true;
                  startLoop();
                  return snap;
                },
                state: () => singularityWorld?.hudSnapshot() ?? null,
              };
            }
            needsImmediateRender = true;
            startLoop();
          })
          .catch((error: unknown) => {
            console.warn("Singularity world did not load; the seascape continues without it.", error);
          });
      }

      studioEnv.update(elapsedSec, latestSeascape);
      windTree.update(elapsedSec, latestSeascape);
      coastalBirds.update(elapsedSec, latestSeascape);

      renderer.shadowMap.needsUpdate = true;
      sceneAssembled = true;
      startLoop();
    };

    // Stage 2: Diurnal sky, Pacific Ocean, pine-forested vista islands + volumetric vapor
    const runStage2 = (): void => {
      stageRafId = null;
      if (disposed) return;

      oceanDeck = buildOceanDeck(keyDirVec, qualityTier);
      oceanDeck.update(elapsedSec, latestSeascape);
      threeScene.add(oceanDeck.group);

      volumetricVapor = buildVolumetricVapor(keyDirVec, qualityTier);
      volumetricVapor.update(elapsedSec, latestSeascape);
      threeScene.add(volumetricVapor.group);

      if (!softwareRenderer) {
        renderer.shadowMap.needsUpdate = true;
        volumetricVapor.renderPass(renderer, camera);
        renderer.render(threeScene, camera);
      }

      stageRafId = requestAnimationFrame(runStage3);
    };

    // Stage 1: Glasslight water tumbler + GPU dispersive caustics on LEFT bare walnut
    const runStage1 = (): void => {
      stageRafId = null;
      if (disposed) return;

      glass = buildGlassWithCaustics(keyDirVec, qualityTier);
      glass.group.position.set(deskPhone ? -2.18 : -1.94, 0, deskPhone ? 0.55 : -0.15);
      threeScene.add(glass.group);

      if (!softwareRenderer) {
        glass.update(renderer, elapsedSec, 1, latestSeascape);
        renderer.shadowMap.needsUpdate = true;
        renderer.render(threeScene, camera);
      }

      stageRafId = requestAnimationFrame(runStage2);
    };

    stageRafId = requestAnimationFrame(runStage1);

    let fontCancelled = false;
    if (typeof document !== "undefined" && "fonts" in document) {
      void document.fonts.ready.then(() => {
        if (!disposed && !fontCancelled) {
          updateTextureIfNeeded(
            latestSceneRef.current,
            latestThemeRef.current,
            true,
          );
        }
      });
    }

    // OrbitControls user interaction: drag always cancels preset tween immediately
    const onControlsStart = (): void => {
      presetTweenTarget = null;
      needsImmediateRender = true;
      setIsDragging(true);
    };

    const onControlsEnd = (): void => {
      setIsDragging(false);
    };

    const onDoubleClick = (): void => {
      if (spyOn) return;
      const preset = latestPresetRef.current;
      setPreset(preset);
      onPresetChangeRef.current?.(preset);
    };

    const onContextLost = (e: Event): void => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
      setWebglError("WebGL context was lost.");
    };

    controls.addEventListener("start", onControlsStart);
    controls.addEventListener("end", onControlsEnd);
    canvas.addEventListener("dblclick", onDoubleClick);
    canvas.addEventListener("webglcontextlost", onContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      const framing = measureFraming(w, h);
      restoreHeroCamera();
      if (Math.abs(framing.distanceScale - currentDistanceScale) > 1e-4) {
        const offset = camera.position.clone().sub(controls.target);
        offset.multiplyScalar(framing.distanceScale / currentDistanceScale);
        camera.position.copy(controls.target).add(offset);
        if (presetTweenTarget !== null) {
          const tweenOffset = presetTweenTarget.clone().sub(controls.target);
          tweenOffset.multiplyScalar(framing.distanceScale / currentDistanceScale);
          presetTweenTarget = controls.target.clone().add(tweenOffset);
        }
        currentDistanceScale = framing.distanceScale;
        controls.update();
      }
      applyCameraProjection(framing);
      syncSpyCanPan();
      maxDpr = computeMaxDpr(framing.canvasWidth, framing.canvasHeight);
      currentDpr = Math.min(currentDpr, maxDpr);
      renderer.setPixelRatio(currentDpr);
      renderer.setSize(framing.canvasWidth, framing.canvasHeight, false);
      needsImmediateRender = true;
      startLoop();
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry || disposed) return;
        const nextVisible = entry.isIntersecting;
        if (nextVisible === isVisible) return;
        isVisible = nextVisible;
        if (!isVisible) {
          stopLoop();
        } else {
          startLoop();
        }
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(container);

    const dispose = (): void => {
      disposed = true;
      fontCancelled = true;
      if (typeof window !== "undefined") {
        delete window.__VAPOR_SEASCAPE_SET__;
        delete window.__VAPOR_SEASCAPE_DEBUG__;
        delete window.__VAPOR_SINGULARITY_DEBUG__;
      }
      if (stageRafId !== null) {
        cancelAnimationFrame(stageRafId);
        stageRafId = null;
      }
      stopLoop();
      unsubscribeTab();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      controls.removeEventListener("start", onControlsStart);
      controls.removeEventListener("end", onControlsEnd);
      controls.dispose();
      canvas.removeEventListener("wheel", onCanvasWheelCapture, { capture: true });
      canvas.removeEventListener("pointerdown", onSpyPointerDown);
      window.removeEventListener("pointermove", onSpyPointerMove);
      window.removeEventListener("pointerup", onSpyPointerUp);
      window.removeEventListener("pointercancel", onSpyPointerUp);

      window.removeEventListener("storage", onStorage);
      window.clearInterval(weatherTimer);
      canvas.removeEventListener("dblclick", onDoubleClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);

      studioEnv?.dispose();
      oceanDeck?.dispose();
      coastalBirds?.dispose();
      islandLife?.dispose();
      singularityWorld?.dispose();
      windTree?.dispose();
      volumetricVapor?.dispose();
      precipitation?.dispose();
      deskProps.dispose();
      deskPhone?.dispose();
      macbook.dispose();
      glass?.dispose();
      canvasTexture.dispose();
      envRenderTarget.dispose();
      renderer.dispose();
    };

    const setSpyglassControl = (on: boolean, instant = false): void => {
      spyOn = on;
      if (!on) {
        spyDrag = null;
        setSpyDragging(false);
        if (instant) {
          spyYaw = 0;
          spyPitch = 0;
        }
      } else if (spyBlend === 0) {
        spyYaw = 0;
        spyPitch = 0;
      }
      if (instant) spyBlend = on ? 1 : 0;
      syncSpyCanPan();
      controls.enabled = !on && spyBlend === 0;
      townLineClock = 1;
      needsImmediateRender = true;
      startLoop();
    };

    controllerRef.current = {
      updateTextureIfNeeded,
      applyTheme,
      setPreset,
      zoomBy,
      jumpToPreset,
      goLive,
      setSpeed: setSpeedControl,
      setSeaPreset: setSeaPresetControl,
      setSkyPreset: setSkyPresetControl,
      setSpyglass: setSpyglassControl,
      cyclePlaceMode,
      singularityTogglePause: () => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.togglePause());
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
      },
      singularityCycleSpeed: () => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.cycleSpeed());
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
      },
      singularityNextBeat: () => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.nextBeat());
        singularityWorld.update(0, elapsedSec, latestSeascape);
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
        startLoop();
      },
      singularityReset: () => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.reset());
        singularityWorld.update(0, elapsedSec, latestSeascape);
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
        startLoop();
      },
      dispose,
    };

    return () => {
      controllerRef.current = null;
      dispose();
    };
  }, [shouldInit]);

  useEffect(() => {
    controllerRef.current?.updateTextureIfNeeded(scene, theme);
  }, [scene, scene.revisionKey, theme, theme.id]);

  useEffect(() => {
    controllerRef.current?.applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    controllerRef.current?.setPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    controllerRef.current?.setSpyglass(spyglass);
  }, [spyglass]);

  useEffect(() => {
    if (!spyglass || journalOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      setSpyglass(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [spyglass, journalOpen]);

  const handleGoLive = (): void => {
    setLive(true);
    setSpeedIndex(0);
    setActiveTimePresetId(null);
    controllerRef.current?.goLive();
  };

  const handleSelectTimePreset = (id: TimePresetId): void => {
    setLive(false);
    setActiveTimePresetId(id);
    controllerRef.current?.jumpToPreset(id);
  };

  const handleCycleSpeed = (): void => {
    const nextIndex = (speedIndex + 1) % TIME_SPEEDS.length;
    const next = TIME_SPEEDS[nextIndex] ?? TIME_SPEEDS[0]!;
    setSpeedIndex(nextIndex);
    if (next.multiplier !== 1) {
      setLive(false);
      setActiveTimePresetId(null);
    }
    controllerRef.current?.setSpeed(next.multiplier);
  };

  const handleCycleSkyPreset = (): void => {
    const idx = SKY_PRESETS.findIndex((s) => s.id === skyPreset);
    const nextSpec =
      SKY_PRESETS[(idx + 1) % SKY_PRESETS.length] ?? SKY_PRESETS[0]!;
    setSkyPresetState(nextSpec.id);
    controllerRef.current?.setSkyPreset(nextSpec.id);
  };

  const handleCycleSeaPreset = (): void => {
    const idx = SEA_STATE_PRESETS.findIndex((s) => s.id === seaPreset);
    const nextSpec =
      SEA_STATE_PRESETS[(idx + 1) % SEA_STATE_PRESETS.length] ??
      SEA_STATE_PRESETS[0]!;
    setSeaPresetState(nextSpec.id);
    controllerRef.current?.setSeaPreset(nextSpec.id);
  };

  const handleCycleCompactTime = (): void => {
    const curIdx = TIME_OF_DAY_PRESETS.findIndex(
      (p) => p.id === activeTimePresetId,
    );
    const nextPreset =
      TIME_OF_DAY_PRESETS[(curIdx + 1) % TIME_OF_DAY_PRESETS.length] ??
      TIME_OF_DAY_PRESETS[0]!;
    handleSelectTimePreset(nextPreset.id);
  };

  const activeSeaLabel =
    SEA_STATE_PRESETS.find((s) => s.id === seaPreset)?.label ?? "Auto Sea";
  const activeSkyLabel =
    SKY_PRESETS.find((s) => s.id === skyPreset)?.label ?? "Auto Sky";
  const activeSpeed = TIME_SPEEDS[speedIndex] ?? TIME_SPEEDS[0]!;
  // What is showing, which is the island's own whenever no forecast is in use.
  const shownPlaceMode: PlaceMode = placeReadout.active ? placeReadout.mode : "island";
  const clockReadout = `${hud.weekday} ${hud.formattedClock}`;

  const calloutAccent = scene.callout
    ? calloutToneColor(scene.callout.tone, theme)
    : theme.accent;

  return (
    <div
      ref={containerRef}
      className={className}
      aria-busy={!sceneReady && !webglError}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: "360px",
        overflow: "hidden",
        background: hud.backdropCssHex || STUDIO_BG_HEX,
        transition: "background-color 320ms ease",
        userSelect: "none",
      }}
    >
      {webglError ? (
        <div
          role="status"
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            padding: "24px",
            textAlign: "center",
            color: "#2c2822",
          }}
        >
          <div
            style={{
              fontSize: "13px",
              fontWeight: 600,
              color: "#9a5b13",
            }}
          >
            3D WebGL stage unavailable
          </div>
          <div
            style={{
              fontSize: "12px",
              color: "#6b6459",
              maxWidth: "360px",
            }}
          >
            {webglError} {hideCallout
              ? <a href="#workstation-demo">Replay the demo above.</a>
              : "Switch to 2D mode to inspect the live terminal mockup."}
          </div>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label={scene.coastalStep ? "3D MacBook Air terminal mockup with an iPhone" : "3D MacBook Air terminal mockup"}
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            opacity: canvasReady ? 1 : 0,
            transition: "opacity 280ms ease",
            pointerEvents: "auto",
            cursor: spyglass
              ? spyCanPan
                ? spyDragging
                  ? "grabbing"
                  : "grab"
                : "default"
              : isDragging
                ? "grabbing"
                : "grab",
            touchAction: spyglass ? (spyCanPan ? "none" : "pan-y") : "none",
          }}
        />
      )}

      {/* Unobstructed middle band: aligns camera view-offset and keeps HUD clear of overlapping cards/footer. */}
      <div
        ref={safeBandRef}
        style={{
          position: "absolute",
          top: "var(--vt-stage-bleed-top, 0px)",
          bottom: "var(--vt-stage-bleed-bottom, 0px)",
          left: 0,
          right: 0,
          pointerEvents: "none",
          zIndex: 20,
        }}
      >
        {/* Bottom-left island controls: time, rate, sea and sky. Opaque capsule, so text contrast never depends on the scene behind it. */}
        {!webglError ? (
          <div
            ref={hudRef}
            role="group"
            aria-label="Coastal time of day and sea state"
            style={{
              position: "absolute",
              bottom: "14px",
              left: "14px",
              pointerEvents: "auto",
              display: "inline-flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "4px",
            maxWidth: "calc(100% - 28px)",
            padding: "4px 6px",
            // On a phone the controls wrap to two rows, which a full pill cannot hold.
            borderRadius: compactHud ? "16px" : "9999px",
            border: "1px solid rgba(255, 255, 255, 0.20)",
            backgroundColor: "rgba(13, 16, 23, 0.92)",
            boxShadow: "0 4px 16px rgba(0, 0, 0, 0.28)",
            fontFamily: "var(--font-mono)",
            fontSize: "11px",
          }}
        >
          <button
            type="button"
            aria-label={
              live
                ? `Island time is live (${clockReadout} ${hud.phaseLabel})`
                : `Return to live island time (${clockReadout} ${hud.phaseLabel})`
            }
            title={
              live
                ? `Live: the island keeps your local time · ${hud.moonPhaseLabel} · ${hud.weatherLabel}`
                : `${hud.moonPhaseLabel} · ${hud.weatherLabel} — click to return to the present`
            }
            onClick={handleGoLive}
            style={{
              ...HUD_PILL,
              border: live
                ? "1px solid rgba(255, 204, 136, 0.65)"
                : "1px solid rgba(255, 255, 255, 0.16)",
              backgroundColor: live
                ? "rgba(42, 33, 24, 0.94)"
                : "rgba(22, 26, 36, 0.92)",
              color: live ? "#ffe4ba" : "#f1f4f9",
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              padding: "3px 9px",
            }}
          >
            {compactHud ? clockReadout : `${clockReadout} · ${hud.phaseLabel}`}
          </button>

          {compactHud ? (
            <button
              type="button"
              onClick={handleCycleCompactTime}
              aria-label="Cycle time of day preset"
              style={{
                ...HUD_PILL,
                border: "1px solid rgba(255, 255, 255, 0.14)",
                backgroundColor: "rgba(22, 26, 36, 0.92)",
                color: "#f1f4f9",
                padding: "3px 8px",
              }}
            >
              {hud.phaseLabel}
            </button>
          ) : (
            TIME_OF_DAY_PRESETS.map((preset) => {
              const active = activeTimePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  title={`Go to the next ${preset.label.toLowerCase()} on the island`}
                  onClick={() => handleSelectTimePreset(preset.id)}
                  style={{
                    ...HUD_PILL,
                    border: active
                      ? "1px solid rgba(164, 202, 255, 0.72)"
                      : "1px solid transparent",
                    backgroundColor: active
                      ? "rgba(32, 46, 74, 0.95)"
                      : "transparent",
                    color: active ? "#f4f8ff" : "#d8dee9",
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  {preset.label}
                </button>
              );
            })
          )}

          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label={`Change time rate (${activeSpeed.label}, ${activeSpeed.description})`}
            title={`Time rate: ${activeSpeed.description} (click to change)`}
            style={{
              ...HUD_PILL,
              border:
                activeSpeed.multiplier === 1
                  ? "1px solid rgba(255, 255, 255, 0.16)"
                  : "1px solid rgba(255, 204, 136, 0.65)",
              backgroundColor: "rgba(22, 28, 38, 0.92)",
              color: activeSpeed.multiplier === 1 ? "#dbeafe" : "#ffe4ba",
              fontVariantNumeric: "tabular-nums",
              padding: "3px 8px",
            }}
          >
            {activeSpeed.label}
          </button>

          {(
            <>
              <button
                type="button"
                onClick={handleCycleSeaPreset}
                aria-label={`Cycle sea and wind turbulence (${activeSeaLabel}, ${hud.tideLabel})`}
                title={`Wind & wave state: ${activeSeaLabel} · ${hud.tideLabel} (click to cycle)`}
                style={{
                  ...HUD_PILL,
                  border: "1px solid rgba(255, 255, 255, 0.16)",
                  backgroundColor: "rgba(22, 28, 38, 0.92)",
                  color: "#dbeafe",
                  padding: "3px 8px",
                }}
              >
                {compactHud ? activeSeaLabel : `${activeSeaLabel} · ${hud.tideLabel}`}
              </button>
              <button
                type="button"
                onClick={handleCycleSkyPreset}
                aria-label={`Cycle sky and weather (${activeSkyLabel}, ${hud.weatherLabel})`}
                title={`Weather: ${activeSkyLabel} · ${hud.weatherLabel}${
                  skyPreset === "auto" && hud.weatherSource === "local" && placeReadout.attribution
                    ? ` · ${placeReadout.attribution}`
                    : ""
                } (click to cycle)`}
                style={{
                  ...HUD_PILL,
                  border: "1px solid rgba(255, 255, 255, 0.16)",
                  backgroundColor: "rgba(22, 28, 38, 0.92)",
                  color: "#dbeafe",
                  padding: "3px 8px",
                }}
              >
                {skyPreset === "auto"
                  ? `${hud.weatherSource === "local" ? "Local" : "Auto"} · ${hud.weatherLabel}`
                  : activeSkyLabel}
              </button>
              <button
                type="button"
                onClick={() => controllerRef.current?.cyclePlaceMode()}
                aria-label={`Whose sky and weather the island shows: ${PLACE_LABELS[shownPlaceMode].long}. ${PLACE_LABELS[placeReadout.mode].next}`}
                title={
                  placeReadout.note ||
                  `The island's sky and weather follow ${PLACE_LABELS[shownPlaceMode].long}. ${PLACE_LABELS[placeReadout.mode].next}${
                    placeReadout.active && placeReadout.attribution ? ` · ${placeReadout.attribution}` : ""
                  }`
                }
                style={{
                  ...HUD_PILL,
                  border: placeReadout.active
                    ? "1px solid rgba(160, 214, 255, 0.55)"
                    : "1px solid rgba(255, 255, 255, 0.16)",
                  backgroundColor: "rgba(22, 28, 38, 0.92)",
                  color: "#dbeafe",
                  padding: "3px 8px",
                }}
              >
                {PLACE_LABELS[shownPlaceMode].short}
              </button>
              <button
                type="button"
                onClick={() => {
                  setJournalOpen(false);
                  setSpyglass((on) => !on);
                }}
                aria-pressed={spyglass}
                aria-label={spyglass ? "Back to the desk" : "Look closer at Vapor Town"}
                title={
                  spyglass
                    ? "Back to the desk (Esc)"
                    : "Look closer at Vapor Town, the village on the island"
                }
                style={{
                  ...HUD_PILL,
                  border: spyglass
                    ? "1px solid rgba(255, 204, 136, 0.65)"
                    : "1px solid rgba(255, 255, 255, 0.16)",
                  backgroundColor: "rgba(22, 28, 38, 0.92)",
                  color: spyglass ? "#ffe4ba" : "#dbeafe",
                  padding: "3px 8px",
                }}
              >
                Town
              </button>
              {!spyglass ? (
                <>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.zoomBy(0.72)}
                    aria-label="Zoom in toward the laptop"
                    title="Zoom in (or pinch / Ctrl+scroll · double-click to reset)"
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(255, 255, 255, 0.16)",
                      backgroundColor: "rgba(22, 28, 38, 0.92)",
                      color: "#dbeafe",
                      padding: "3px 7px",
                    }}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.zoomBy(1.38)}
                    aria-label="Zoom out to see the island"
                    title="Zoom out (or pinch / Ctrl+scroll · double-click to reset)"
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(255, 255, 255, 0.16)",
                      backgroundColor: "rgba(22, 28, 38, 0.92)",
                      color: "#dbeafe",
                      padding: "3px 7px",
                    }}
                  >
                    −
                  </button>
                </>
              ) : null}
              {journal ? (
                <button
                  type="button"
                  onClick={() => setJournalOpen((open) => !open)}
                  aria-expanded={journalOpen}
                  aria-controls={journalOpen ? journalId : undefined}
                  aria-label={`Island journal (day ${journal.day}, ${journal.sightingCount} sightings)`}
                  title="What has changed on the island since you first came, and what you have seen"
                  style={{
                    ...HUD_PILL,
                    border: journalOpen
                      ? "1px solid rgba(255, 204, 136, 0.65)"
                      : "1px solid rgba(255, 255, 255, 0.16)",
                    backgroundColor: "rgba(22, 28, 38, 0.92)",
                    color: journalOpen ? "#ffe4ba" : "#dbeafe",
                    fontVariantNumeric: "tabular-nums",
                    padding: "3px 8px",
                  }}
                >
                  {`Day ${journal.day}`}
                </button>
              ) : null}
            </>
          )}
          {spyglass && !journalOpen ? (
            <div
              role="status"
              aria-live="polite"
              data-town-caption
              style={{
                position: "absolute",
                left: 0,
                bottom: "calc(100% + 8px)",
                maxWidth: "min(520px, calc(100vw - 28px))",
                padding: "5px 10px",
                borderRadius: "999px",
                border: "1px solid rgba(255, 255, 255, 0.20)",
                backgroundColor: "rgba(13, 16, 23, 0.92)",
                color: "#dbeafe",
                fontSize: "11px",
                lineHeight: 1.4,
                whiteSpace: "normal",
              }}
            >
              {townLine}
            </div>
          ) : null}
          {journal && journalOpen ? (
            <div
              id={journalId}
              role="region"
              aria-label="Island journal"
              style={{
                position: "absolute",
                left: 0,
                bottom: "calc(100% + 8px)",
                width: "min(340px, calc(100vw - 28px))",
                padding: "10px 12px",
                borderRadius: "12px",
                border: "1px solid rgba(255, 255, 255, 0.20)",
                backgroundColor: "rgba(13, 16, 23, 0.94)",
                boxShadow: "0 4px 16px rgba(0, 0, 0, 0.28)",
                color: "#dbeafe",
                fontSize: "11px",
                lineHeight: 1.5,
                whiteSpace: "normal",
              }}
            >
              {journal.lines.map((line, index) => (
                <p key={line} style={{ margin: index === 0 ? 0 : "4px 0 0", fontWeight: index === 0 ? 700 : 400 }}>
                  {line}
                </p>
              ))}
              <p style={{ margin: "4px 0 0", color: "#b8c4d6" }}>
                {`Tonight: ${hud.moonPhaseLabel.toLowerCase()} moon. Kept in this browser only.`}
              </p>
              <p style={{ margin: "4px 0 0", color: "#b8c4d6" }}>
                {placeReadout.active
                  ? `${hud.weatherSource === "local" ? "Sun, Moon and weather" : "Sun and Moon"} follow ${
                      PLACE_LABELS[placeReadout.mode].long
                    }${
                      placeReadout.temperatureC === null ? "" : ` (${Math.round(placeReadout.temperatureC)}° there now)`
                    }${
                      hud.weatherSource === "local" ? "" : ", with the island's own weather"
                    }. Only a grid square about 25 km across is ever sent, and nothing about it is kept.`
                  : placeReadout.note || "Sun, Moon and weather are the island's own."}
              </p>
              {placeReadout.active && placeReadout.attribution ? (
                <p style={{ margin: "4px 0 0", color: "#b8c4d6" }}>
                  {placeReadout.licenseUrl ? (
                    <a
                      href={placeReadout.licenseUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      style={{ color: "#cfe3ff", textDecoration: "underline" }}
                    >
                      {placeReadout.attribution}
                    </a>
                  ) : (
                    placeReadout.attribution
                  )}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
        ) : null}

        {hideCallout && singularityHud && !webglError ? (
          <div
            role="group"
            aria-label="Vapor Town singularity evolution"
            data-singularity-hud
            style={{
              position: "absolute",
              right: compactHud ? "10px" : "14px",
              top: compactHud ? "10px" : "12px",
              zIndex: 5,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "4px 6px",
              maxWidth: compactHud ? "calc(100vw - 20px)" : "min(760px, calc(100vw - 28px))",
              padding: "5px 8px",
              borderRadius: "16px",
              border: "1px solid rgba(246, 196, 106, 0.34)",
              backgroundColor: "rgba(13, 16, 23, 0.92)",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.28)",
              color: "#f3ead8",
              fontSize: "11px",
              lineHeight: 1.35,
              pointerEvents: "auto",
            }}
          >
            <span
              style={{
                padding: "2px 6px",
                color: "#f6c46a",
                fontWeight: 700,
                whiteSpace: "nowrap",
              }}
              title={singularityHud.statusLine}
            >
              {`E${singularityHud.eraId} · K${singularityHud.kardashev}`}
            </span>
            {!compactHud ? (
              <span
                style={{
                  color: "#dce6f5",
                  whiteSpace: "normal",
                  overflowWrap: "anywhere",
                  maxWidth: "430px",
                }}
              >
                {singularityHud.completed
                  ? "Singularity complete · getting a sandwich"
                  : `“${singularityHud.humanPrompt}”`}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => controllerRef.current?.singularityTogglePause()}
              aria-label={singularityHud.paused ? "Resume island evolution" : "Pause island evolution"}
              style={{
                ...HUD_PILL,
                border: "1px solid rgba(255, 255, 255, 0.22)",
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                color: "#f1f5f9",
              }}
            >
              {singularityHud.paused ? "Play" : "Pause"}
            </button>
            <button
              type="button"
              onClick={() => controllerRef.current?.singularityCycleSpeed()}
              aria-label={`Evolution speed ${singularityHud.speed}x`}
              style={{
                ...HUD_PILL,
                border: "1px solid rgba(255, 255, 255, 0.22)",
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                color: "#f1f5f9",
              }}
            >
              {`${singularityHud.speed}×`}
            </button>
            {!singularityHud.completed ? (
              <button
                type="button"
                onClick={() => controllerRef.current?.singularityNextBeat()}
                aria-label="Send next prompt to Vapor Town"
                style={{
                  ...HUD_PILL,
                  border: "1px solid rgba(124, 224, 178, 0.42)",
                  backgroundColor: "rgba(124, 224, 178, 0.14)",
                  color: "#bbf7d0",
                }}
              >
                Next
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => controllerRef.current?.singularityReset()}
              aria-label="Reset island evolution to the beginning"
              style={{
                ...HUD_PILL,
                border: "1px solid rgba(246, 196, 106, 0.42)",
                backgroundColor: singularityHud.completed
                  ? "rgba(246, 196, 106, 0.22)"
                  : "rgba(255, 255, 255, 0.08)",
                color: "#fde68a",
              }}
            >
              {singularityHud.completed ? "Seed New Island" : "Reset"}
            </button>
          </div>
        ) : null}

        {!hideCallout && scene.callout && !webglError ? (
          <div
            style={{
              position: "absolute",
              right: "16px",
              bottom: "16px",
              maxWidth: "320px",
              pointerEvents: "none",
              padding: "10px 14px",
              borderRadius: "10px",
              background: theme.surface,
              border: `1px solid ${theme.border}`,
              borderLeft: `3px solid ${calloutAccent}`,
              boxShadow:
                theme.mode === "dark"
                  ? "0 10px 28px rgba(0, 0, 0, 0.45)"
                  : "0 10px 28px rgba(15, 23, 42, 0.14)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "7px",
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "0.02em",
                color: calloutAccent,
                marginBottom: "3px",
              }}
            >
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "9999px",
                  background: calloutAccent,
                  flexShrink: 0,
                }}
              />
              <span>{scene.callout.title}</span>
            </div>
            <div
              style={{
                fontSize: "11px",
                lineHeight: 1.4,
                color: theme.fg,
              }}
            >
              {scene.callout.detail}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default StageWebGL;
