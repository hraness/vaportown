import { useEffect, useReducer, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  MIN_ORBIT_DRAG_DISTANCE_PX,
  createOrbitControlState,
  getOrbitButtonAction,
  stepOrbitControlState,
} from "../orbit-control-machine.js";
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
import { buildDappledStudioEnvironment } from "../webgl/dappled-light.js";
import { buildCozyDeskProps } from "../webgl/desk-props.js";
import { buildGlassWithCaustics } from "../webgl/glass-caustics.js";
import { buildMacBookPro } from "../webgl/macbook-geometry.js";
import { buildOceanDeck } from "../webgl/ocean-deck.js";
import { buildVolumetricVapor } from "../webgl/volumetric-vapor.js";
import { buildWindTree } from "../webgl/wind-tree.js";

export interface StageWebGLProps {
  readonly scene: EvaluatedScene;
  readonly theme: TerminalTheme;
  readonly cameraPreset: CameraPreset;
  readonly onCameraPresetChange?: ((preset: CameraPreset) => void) | undefined;
  readonly requireDragToggle?: boolean | undefined;
  readonly hideCallout?: boolean | undefined;
  readonly className?: string | undefined;
}

interface PresetSpherical {
  readonly azimuth: number;
  readonly elevation: number;
  readonly distance: number;
}

type QualityTier = "low" | "high";

const STUDIO_BG_HEX = "#e6b88e";
// Leave touch and short viewports scrollable; roomy mouse/trackpad layouts
// reveal the draggable scene immediately. Zoom is disabled, so wheels scroll.
const ROOMY_DESKTOP_ORBIT =
  "(min-width: 1100px) and (min-height: 800px) and (pointer: fine)";

const CAMERA_TARGET = new THREE.Vector3(0.0, 1.02, -0.58);

const CAMERA_PRESETS: Record<CameraPreset, PresetSpherical> = {
  hero: { azimuth: 0.0, elevation: 0.14, distance: 3.88 },
  isometric: { azimuth: 0.24, elevation: 0.22, distance: 4.35 },
  front: { azimuth: 0.0, elevation: 0.08, distance: 3.72 },
  side: { azimuth: -0.26, elevation: 0.16, distance: 4.25 },
};

function detectQualityTier(): QualityTier {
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

function computePresetPosition(preset: CameraPreset): THREE.Vector3 {
  const { azimuth, elevation, distance } = CAMERA_PRESETS[preset];
  const cosEl = Math.cos(elevation);
  return new THREE.Vector3(
    CAMERA_TARGET.x + Math.sin(azimuth) * cosEl * distance,
    CAMERA_TARGET.y + Math.sin(elevation) * distance,
    CAMERA_TARGET.z + Math.cos(azimuth) * cosEl * distance,
  );
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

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

interface WebGLController {
  readonly updateTextureIfNeeded: (
    scene: EvaluatedScene,
    theme: TerminalTheme,
    force?: boolean,
  ) => void;
  readonly applyTheme: (theme: TerminalTheme) => void;
  readonly setPreset: (preset: CameraPreset) => void;
  readonly setDragEnabled: (enabled: boolean) => void;
  readonly dispose: () => void;
}

export function StageWebGL({
  scene,
  theme,
  cameraPreset,
  onCameraPresetChange,
  requireDragToggle = false,
  hideCallout = false,
  className,
}: StageWebGLProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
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
  const [orbitState, dispatchOrbit] = useReducer(
    stepOrbitControlState,
    undefined,
    () =>
      createOrbitControlState(
        requireDragToggle,
        typeof window !== "undefined" &&
          window.matchMedia(ROOMY_DESKTOP_ORBIT).matches,
      ),
  );
  const dragEnabled = orbitState.dragEnabled;
  const orbitAction = getOrbitButtonAction(orbitState);
  const dragEnabledRef = useRef<boolean>(dragEnabled);
  dragEnabledRef.current = dragEnabled;

  useEffect(() => {
    const roomyDesktop = window.matchMedia(ROOMY_DESKTOP_ORBIT);
    dispatchOrbit({
      type: "config-changed",
      requireDragToggle,
      isRoomyDesktop: roomyDesktop.matches,
    });
    if (!requireDragToggle) {
      return;
    }
    const onViewportChange = () => {
      dispatchOrbit({
        type: "viewport-changed",
        isRoomyDesktop: roomyDesktop.matches,
      });
    };
    roomyDesktop.addEventListener("change", onViewportChange);
    return () => roomyDesktop.removeEventListener("change", onViewportChange);
  }, [requireDragToggle]);

  // Viewport-proximity deferred mount: avoid blocking main thread until user scrolls near stage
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
  }, [shouldInit]);

  // Mount Three.js Sunset Coastal Vista Scene incrementally across RAF stages once near viewport
  useEffect(() => {
    if (!shouldInit) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
      if (!renderer.getContext()) {
        setWebglError("WebGL context could not be initialized.");
        return;
      }
    } catch {
      setWebglError("WebGL is unavailable in this browser environment.");
      return;
    }

    setWebglError(null);

    const qualityTier = detectQualityTier();
    const dprCap = qualityTier === "low" ? 1.5 : 2;
    const shadowMapSize = qualityTier === "low" ? 1024 : 2048;
    const shadowIntervalSec = qualityTier === "low" ? 0.083 : 0.05;
    let maxDpr = Math.min(window.devicePixelRatio || 1, dprCap);
    let currentDpr = maxDpr;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(currentDpr);

    const maxAnisotropy = Math.min(
      16,
      renderer.capabilities.getMaxAnisotropy(),
    );

    const threeScene = new THREE.Scene();
    threeScene.background = null;
    threeScene.fog = new THREE.FogExp2(0xe6b88e, 0.00095);

    // Procedural Studio Environment Map for crisp aluminum & glass reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    threeScene.environment = envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // True-scale (1 unit = 10 cm) low ~9° blazing California sunset over the front-left Pacific bay
    const sunPos = new THREE.Vector3(-135, 24, -145);
    const sunDir = sunPos.clone().normalize();

    const sunLight = new THREE.DirectionalLight(0xffbe76, 3.2);
    sunLight.position.copy(sunDir.clone().multiplyScalar(110));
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

    // Coastal twilight blue-lavender / warm coastal earth-cedar bounce hemisphere light
    const hemiLight = new THREE.HemisphereLight(0xa8bfe6, 0x7a573e, 0.95);
    threeScene.add(hemiLight);

    // Subtle cool sky rim fill from the east
    const fillLight = new THREE.DirectionalLight(0xdce9ff, 0.34);
    fillLight.position.set(60, 28, 35);
    threeScene.add(fillLight);

    // Camera + Curated Locked-Zoom OrbitControls
    const initialRect = container.getBoundingClientRect();
    const initW = Math.max(1, initialRect.width);
    const initH = Math.max(1, initialRect.height);
    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.15, 2200);
    camera.position.copy(computePresetPosition(latestPresetRef.current));
    renderer.setSize(initW, initH, false);

    const controls = new OrbitControls(camera, canvas);
    controls.enabled = dragEnabledRef.current;
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minAzimuthAngle = -0.32;
    controls.maxAzimuthAngle = 0.32;
    controls.minPolarAngle = Math.PI * 0.35;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.copy(CAMERA_TARGET);
    controls.update();

    // Offscreen 2D terminal canvas + high-anisotropy WebGL CanvasTexture
    const offscreenCanvas = document.createElement("canvas");
    offscreenCanvas.width = CANVAS_WIDTH;
    offscreenCanvas.height = CANVAS_HEIGHT;

    const canvasTexture = new THREE.CanvasTexture(offscreenCanvas);
    canvasTexture.colorSpace = THREE.SRGBColorSpace;
    canvasTexture.minFilter = THREE.LinearMipmapLinearFilter;
    canvasTexture.magFilter = THREE.LinearFilter;
    canvasTexture.generateMipmaps = true;
    canvasTexture.anisotropy = maxAnisotropy;

    // Stage 0 (Mount): Desk + centered MacBook Air 13.6" on the merino felt desk mat
    const deskProps = buildCozyDeskProps();
    threeScene.add(deskProps.group);

    const macbook = buildMacBookPro(canvasTexture, latestThemeRef.current.mode);
    macbook.group.position.set(0, 0.04, 0.15);
    threeScene.add(macbook.group);

    // Incrementally constructed scene modules (Stages 1-3)
    let glass: ReturnType<typeof buildGlassWithCaustics> | null = null;
    let oceanDeck: ReturnType<typeof buildOceanDeck> | null = null;
    let volumetricVapor: ReturnType<typeof buildVolumetricVapor> | null = null;
    let studioEnv: ReturnType<typeof buildDappledStudioEnvironment> | null =
      null;
    let windTree: ReturnType<typeof buildWindTree> | null = null;

    // Pre-allocated world-space water glass position for live canopy transmission sampling
    const glassWorldPos = new THREE.Vector3(-1.94, 0.42, -0.15);

    // Preset camera tween, GPU budget & dynamic frame-time governor state
    let presetTweenTarget: THREE.Vector3 | null = null;
    let isVisible = true;
    let rafId: number | null = null;
    let stageRafId: number | null = null;
    let lastTimeMs = 0;
    let elapsedSec = 0;
    let shadowElapsed = 0;
    let emaFrameMs = 16.6;
    let dprEvalElapsed = 0;
    let disposed = false;
    let lastUploadedKey = "";
    let sceneAssembled = false;
    let completeFrameRendered = false;

    const stopLoop = (): void => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTimeMs = 0;
    };

    const tick = (nowMs: number): void => {
      rafId = null;
      if (disposed || !isVisible) return;

      const hasPrev = lastTimeMs !== 0;
      const rawDeltaMs = hasPrev ? nowMs - lastTimeMs : 16.6;
      const dt = hasPrev ? clamp(rawDeltaMs / 1000, 0.001, 0.05) : 1 / 60;
      lastTimeMs = nowMs;
      elapsedSec += dt;

      // Dynamic frame-time governor (adaptive DPR scaler)
      if (hasPrev) {
        const frameMs = clamp(rawDeltaMs, 4, 100);
        emaFrameMs = emaFrameMs * 0.92 + frameMs * 0.08;
        dprEvalElapsed += dt;
        if (dprEvalElapsed >= 1.2) {
          dprEvalElapsed = 0;
          if (emaFrameMs > 23.0 && currentDpr > 1.0) {
            currentDpr = Math.max(1.0, +(currentDpr - 0.25).toFixed(2));
            renderer.setPixelRatio(currentDpr);
          } else if (emaFrameMs < 15.5 && currentDpr < maxDpr) {
            currentDpr = Math.min(maxDpr, +(currentDpr + 0.15).toFixed(2));
            renderer.setPixelRatio(currentDpr);
          }
        }
      }

      // Smoothly lerp toward camera preset until reached or cancelled by user drag
      if (presetTweenTarget !== null) {
        const alpha = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(presetTweenTarget, alpha);
        if (camera.position.distanceToSquared(presetTweenTarget) < 0.0001) {
          camera.position.copy(presetTweenTarget);
          presetTweenTarget = null;
        }
      }

      controls.update();

      // Animate initialized studio, ocean, trees, volumetric vapor, desk, and caustics
      studioEnv?.update(elapsedSec);
      oceanDeck?.update(elapsedSec);
      windTree?.update(elapsedSec);
      volumetricVapor?.update(elapsedSec);
      deskProps.update(elapsedSec);
      if (glass) {
        const sunTrans = windTree
          ? windTree.sampleSunTransmission(glassWorldPos, sunDir, elapsedSec)
          : 1;
        glass.update(renderer, elapsedSec, sunTrans);
      }

      // 20Hz ("high") / 12Hz ("low") shadow map budget
      shadowElapsed += dt;
      if (shadowElapsed >= shadowIntervalSec) {
        shadowElapsed -= shadowIntervalSec;
        if (shadowElapsed >= shadowIntervalSec) shadowElapsed = 0;
        renderer.shadowMap.needsUpdate = true;
      }

      volumetricVapor?.renderPass(renderer, camera);
      renderer.render(threeScene, camera);
      if (sceneAssembled && !completeFrameRendered) {
        completeFrameRendered = true;
        setSceneReady(true);
      }

      rafId = requestAnimationFrame(tick);
    };

    const startLoop = (): void => {
      if (disposed || !isVisible) return;
      if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const updateTextureIfNeeded = (
      nextScene: EvaluatedScene,
      nextTheme: TerminalTheme,
      force = false,
    ): void => {
      const nextKey = `${nextScene.revisionKey}:${nextTheme.id}`;
      if (!force && nextKey === lastUploadedKey) return;
      lastUploadedKey = nextKey;
      renderSceneToCanvas(offscreenCanvas, nextScene, nextTheme);
      canvasTexture.needsUpdate = true;
    };

    const applyTheme = (nextTheme: TerminalTheme): void => {
      macbook.setThemeMode(nextTheme.mode);
    };

    const setPreset = (preset: CameraPreset): void => {
      presetTweenTarget = computePresetPosition(preset);
    };

    // Stage 0 first-frame render & fade-in
    updateTextureIfNeeded(
      latestSceneRef.current,
      latestThemeRef.current,
      true,
    );
    renderer.shadowMap.needsUpdate = true;
    renderer.render(threeScene, camera);
    setCanvasReady(true);

    // Stage 3: Timber platform & dock + rocky island shoreline
    const runStage3 = (): void => {
      stageRafId = null;
      if (disposed) return;

      studioEnv = buildDappledStudioEnvironment(sunDir);
      threeScene.add(studioEnv.group);

      windTree = buildWindTree(sunDir, qualityTier);
      threeScene.add(windTree.group);

      renderer.shadowMap.needsUpdate = true;
      sceneAssembled = true;
      startLoop();
    };

    // Stage 2: Sunset sky, Pacific Ocean, pine-forested vista islands + volumetric vapor
    const runStage2 = (): void => {
      stageRafId = null;
      if (disposed) return;

      oceanDeck = buildOceanDeck(sunDir, qualityTier);
      threeScene.add(oceanDeck.group);

      volumetricVapor = buildVolumetricVapor(sunDir, qualityTier);
      threeScene.add(volumetricVapor.group);

      renderer.shadowMap.needsUpdate = true;
      volumetricVapor.renderPass(renderer, camera);
      renderer.render(threeScene, camera);

      stageRafId = requestAnimationFrame(runStage3);
    };

    // Stage 1: Glasslight water tumbler + GPU dispersive caustics on LEFT bare walnut
    const runStage1 = (): void => {
      stageRafId = null;
      if (disposed) return;

      glass = buildGlassWithCaustics(sunDir, qualityTier);
      glass.group.position.set(-1.94, 0, -0.15);
      threeScene.add(glass.group);

      glass.update(renderer, elapsedSec, 1);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(threeScene, camera);

      stageRafId = requestAnimationFrame(runStage2);
    };

    stageRafId = requestAnimationFrame(runStage1);

    // Re-draw once custom web fonts finish loading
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
    let activeOrbitGesture = false;
    const pointerStarts = new Map<number, { x: number; y: number }>();

    const onCanvasPointerDown = (e: PointerEvent): void => {
      if (!dragEnabledRef.current) return;
      pointerStarts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    const onWindowPointerMove = (e: PointerEvent): void => {
      if (!activeOrbitGesture || !dragEnabledRef.current) return;
      const start = pointerStarts.get(e.pointerId);
      if (
        start &&
        Math.hypot(e.clientX - start.x, e.clientY - start.y) >=
          MIN_ORBIT_DRAG_DISTANCE_PX
      ) {
        dispatchOrbit({ type: "dragged" });
      }
    };

    const onWindowPointerEnd = (e: PointerEvent): void => {
      pointerStarts.delete(e.pointerId);
    };

    const onControlsStart = (): void => {
      presetTweenTarget = null;
      activeOrbitGesture = true;
      setIsDragging(true);
    };

    const onControlsEnd = (): void => {
      activeOrbitGesture = false;
      pointerStarts.clear();
      setIsDragging(false);
    };

    const onDoubleClick = (): void => {
      const preset = latestPresetRef.current;
      setPreset(preset);
      onPresetChangeRef.current?.(preset);
    };

    const onContextLost = (e: Event): void => {
      e.preventDefault();
      stopLoop();
      setWebglError("WebGL context was lost.");
    };

    canvas.addEventListener("pointerdown", onCanvasPointerDown, {
      capture: true,
    });
    window.addEventListener("pointermove", onWindowPointerMove, {
      passive: true,
    });
    window.addEventListener("pointerup", onWindowPointerEnd, {
      passive: true,
    });
    window.addEventListener("pointercancel", onWindowPointerEnd, {
      passive: true,
    });
    controls.addEventListener("start", onControlsStart);
    controls.addEventListener("end", onControlsEnd);
    canvas.addEventListener("dblclick", onDoubleClick);
    canvas.addEventListener("webglcontextlost", onContextLost);

    // ResizeObserver with quality-tier capped DPR (respecting dynamic DPR governor)
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      maxDpr = Math.min(window.devicePixelRatio || 1, dprCap);
      currentDpr = Math.min(currentDpr, maxDpr);
      renderer.setPixelRatio(currentDpr);
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // IntersectionObserver to automatically pause rendering when offscreen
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
      if (stageRafId !== null) {
        cancelAnimationFrame(stageRafId);
        stageRafId = null;
      }
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      controls.removeEventListener("start", onControlsStart);
      controls.removeEventListener("end", onControlsEnd);
      controls.dispose();

      canvas.removeEventListener("pointerdown", onCanvasPointerDown, {
        capture: true,
      });
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("pointerup", onWindowPointerEnd);
      window.removeEventListener("pointercancel", onWindowPointerEnd);
      canvas.removeEventListener("dblclick", onDoubleClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);

      studioEnv?.dispose();
      oceanDeck?.dispose();
      windTree?.dispose();
      volumetricVapor?.dispose();
      deskProps.dispose();
      macbook.dispose();
      glass?.dispose();
      canvasTexture.dispose();
      envRenderTarget.dispose();
      renderer.dispose();
    };

    const setDragEnabledControl = (enabled: boolean): void => {
      controls.enabled = enabled;
      if (!enabled) {
        activeOrbitGesture = false;
        pointerStarts.clear();
        setIsDragging(false);
      }
    };

    controllerRef.current = {
      updateTextureIfNeeded,
      applyTheme,
      setPreset,
      setDragEnabled: setDragEnabledControl,
      dispose,
    };

    return () => {
      controllerRef.current = null;
      dispose();
    };
  }, [shouldInit]);

  // Dirty-flag texture upload on scene.revisionKey or theme.id change
  useEffect(() => {
    controllerRef.current?.updateTextureIfNeeded(scene, theme);
  }, [scene, scene.revisionKey, theme, theme.id]);

  // Update MacBook anodized aluminum finish when theme changes
  useEffect(() => {
    controllerRef.current?.applyTheme(theme);
  }, [theme]);

  // Smoothly animate camera when cameraPreset prop changes
  useEffect(() => {
    controllerRef.current?.setPreset(cameraPreset);
  }, [cameraPreset]);

  // Sync OrbitControls drag lock with toggle button
  useEffect(() => {
    controllerRef.current?.setDragEnabled(dragEnabled);
  }, [dragEnabled]);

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
        background: STUDIO_BG_HEX,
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
            {webglError} Switch to 2D mode to inspect the live terminal mockup.
          </div>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label={`3D MacBook Air terminal mockup — ${scene.phaseLabel}`}
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            opacity: canvasReady ? 1 : 0,
            transition: "opacity 280ms ease",
            pointerEvents: dragEnabled ? "auto" : "none",
            cursor: dragEnabled ? (isDragging ? "grabbing" : "grab") : "default",
            touchAction: dragEnabled ? "none" : "pan-y",
          }}
        />
      )}

      {orbitAction !== "hidden" && !webglError ? (
        <button
          type="button"
          aria-label={
            orbitAction === "lock"
              ? "Lock 3D drag orbit"
              : "Enable 3D drag orbit"
          }
          title={
            orbitAction === "lock"
              ? "Lock 3D orbit"
              : "Drag to orbit 3D view"
          }
          onClick={() => dispatchOrbit({ type: "toggle" })}
          style={{
            position: "absolute",
            top: "14px",
            right: "14px",
            zIndex: 20,
            display: "inline-flex",
            alignItems: "center",
            gap: "7px",
            padding: "7px 12px",
            borderRadius: "9999px",
            border:
              orbitAction === "lock"
                ? "1px solid rgba(255, 200, 128, 0.72)"
                : "1px solid rgba(255, 255, 255, 0.22)",
            background:
              orbitAction === "lock"
                ? "rgba(24, 28, 40, 0.86)"
                : "rgba(15, 18, 26, 0.64)",
            color:
              orbitAction === "lock"
                ? "#ffe3b8"
                : "rgba(255, 255, 255, 0.92)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            boxShadow: "0 4px 16px rgba(0, 0, 0, 0.24)",
            fontSize: "11px",
            fontWeight: 600,
            letterSpacing: "0.02em",
            cursor: "pointer",
            transition:
              "background 160ms ease, border-color 160ms ease, color 160ms ease",
          }}
        >
          {orbitAction === "lock" ? (
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          ) : (
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" strokeDasharray="3 2.5" />
              <path d="M5 12h14" />
              <path d="m16 9 3 3-3 3" />
              <path d="m8 9-3 3 3 3" />
            </svg>
          )}
          <span>{orbitAction === "lock" ? "Lock" : "Orbit"}</span>
        </button>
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
            backdropFilter: "blur(10px)",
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
  );
}

export default StageWebGL;
