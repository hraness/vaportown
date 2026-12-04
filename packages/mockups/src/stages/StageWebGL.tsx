import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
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
  readonly className?: string | undefined;
}

interface PresetSpherical {
  readonly azimuth: number;
  readonly elevation: number;
  readonly distance: number;
}

const STUDIO_BG_HEX = "#e8d5be";

const CAMERA_TARGET = new THREE.Vector3(-0.04, 0.78, -0.15);

const CAMERA_PRESETS: Record<CameraPreset, PresetSpherical> = {
  hero: { azimuth: -0.18, elevation: 0.22, distance: 6.25 },
  isometric: { azimuth: -0.44, elevation: 0.38, distance: 7.05 },
  front: { azimuth: 0.0, elevation: 0.14, distance: 5.45 },
  side: { azimuth: 0.34, elevation: 0.21, distance: 6.15 },
};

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
  readonly dispose: () => void;
}

export function StageWebGL({
  scene,
  theme,
  cameraPreset,
  onCameraPresetChange,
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

  const [webglError, setWebglError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Mount Three.js Daytime Architectural Studio Scene once
  useEffect(() => {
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

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const maxAnisotropy = Math.min(
      16,
      renderer.capabilities.getMaxAnisotropy(),
    );

    const threeScene = new THREE.Scene();
    threeScene.background = null;
    threeScene.fog = new THREE.FogExp2(0xe8d5be, 0.0042);

    // Procedural Studio Environment Map for crisp aluminum & glass reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    threeScene.environment = envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Golden-Hour California Sunlight positioned behind the 3D wind-swaying tree (x = +7.4)
    // casting real, crisp, moving dappled shadows through the picture window
    const sunPos = new THREE.Vector3(12.5, 6.2, 3.2);
    const sunDir = sunPos.clone().normalize();

    const sunLight = new THREE.DirectionalLight(0xffe7c4, 2.85);
    sunLight.position.copy(sunPos);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 1.0;
    sunLight.shadow.camera.far = 28.0;
    sunLight.shadow.camera.left = -8.5;
    sunLight.shadow.camera.right = 8.5;
    sunLight.shadow.camera.top = 7.5;
    sunLight.shadow.camera.bottom = -5.5;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.02;
    sunLight.shadow.radius = 2.6;
    threeScene.add(sunLight);

    // Warm afternoon sky / honed limestone bounce hemisphere light
    const hemiLight = new THREE.HemisphereLight(0xfff2de, 0x9c8e7c, 0.85);
    threeScene.add(hemiLight);

    // Soft coastal sky fill from the open left ocean deck
    const fillLight = new THREE.DirectionalLight(0xdce8f8, 0.36);
    fillLight.position.set(-5.6, 3.6, 3.0);
    threeScene.add(fillLight);

    // Camera + Official Three.js OrbitControls
    const initialRect = container.getBoundingClientRect();
    const initW = Math.max(1, initialRect.width);
    const initH = Math.max(1, initialRect.height);
    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 350);
    camera.position.copy(computePresetPosition(latestPresetRef.current));
    renderer.setSize(initW, initH, false);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.minDistance = 2.6;
    controls.maxDistance = 12.5;
    controls.minPolarAngle = 0.14;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minAzimuthAngle = -Math.PI * 0.85;
    controls.maxAzimuthAngle = Math.PI * 0.42;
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

    // 1. Open-Air Off-White Limewash Plaster Studio + Honed Stone Floor + Persian Rug
    const studioEnv = buildDappledStudioEnvironment(sunDir);
    threeScene.add(studioEnv.group);

    // 2. 360° Golden-Hour Sky Dome + Coastal Teak Ocean Deck Easter Egg (x < -5.8)
    const oceanDeck = buildOceanDeck(sunDir);
    threeScene.add(oceanDeck.group);

    // 3. Real 3D Wind-Swaying California Tree outside the picture window casting live shadows
    const windTree = buildWindTree(sunDir);
    threeScene.add(windTree.group);

    // 4. Dark Walnut MCM Desk + 4 Stationary House Plants + Tactile Desk Props
    const deskProps = buildCozyDeskProps();
    threeScene.add(deskProps.group);

    // 5. Ultra-Thin MacBook resting flush on the wool felt desk mat (top y = 0.012)
    const macbook = buildMacBookPro(canvasTexture, latestThemeRef.current.mode);
    macbook.group.position.set(-0.32, 0.012, 0.1);
    threeScene.add(macbook.group);

    // 6. Glasslight-Physics Water Tumbler + GPU Photon-Splatted Dispersive Caustics on bare walnut
    const glass = buildGlassWithCaustics(sunDir);
    glass.group.position.set(2.02, 0, 0.48);
    threeScene.add(glass.group);

    // 7. Ray-Marched Physically Modeled Volumetric Vapor (coastal mist + sunlit window shafts)
    const volumetricVapor = buildVolumetricVapor(sunDir);
    threeScene.add(volumetricVapor.group);

    // Pre-allocated world-space water glass position for live canopy transmission sampling
    const glassWorldPos = new THREE.Vector3(2.02, 0.42, 0.48);

    // Preset camera tween & live animation state
    let presetTweenTarget: THREE.Vector3 | null = null;
    let isVisible = true;
    let rafId: number | null = null;
    let lastTimeMs = 0;
    let elapsedSec = 0;
    let disposed = false;
    let lastUploadedKey = "";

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

      const dt =
        lastTimeMs === 0
          ? 1 / 60
          : clamp((nowMs - lastTimeMs) / 1000, 0.001, 0.05);
      lastTimeMs = nowMs;
      elapsedSec += dt;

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

      // Animate studio, ocean waves, 3D wind-swaying tree, volumetric vapor, and canopy-modulated caustics
      studioEnv.update(elapsedSec);
      oceanDeck.update(elapsedSec);
      windTree.update(elapsedSec);
      volumetricVapor.update(elapsedSec);
      deskProps.update(elapsedSec);
      const sunTrans = windTree.sampleSunTransmission(
        glassWorldPos,
        sunDir,
        elapsedSec,
      );
      glass.update(renderer, elapsedSec, sunTrans);

      renderer.render(threeScene, camera);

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

    // Initial texture upload & start animation loop
    updateTextureIfNeeded(
      latestSceneRef.current,
      latestThemeRef.current,
      true,
    );
    startLoop();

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
    const onControlsStart = (): void => {
      presetTweenTarget = null;
      setIsDragging(true);
    };

    const onControlsEnd = (): void => {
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

    controls.addEventListener("start", onControlsStart);
    controls.addEventListener("end", onControlsEnd);
    canvas.addEventListener("dblclick", onDoubleClick);
    canvas.addEventListener("webglcontextlost", onContextLost);

    // ResizeObserver with capped DPR (<= 2)
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      controls.removeEventListener("start", onControlsStart);
      controls.removeEventListener("end", onControlsEnd);
      controls.dispose();

      canvas.removeEventListener("dblclick", onDoubleClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);

      studioEnv.dispose();
      oceanDeck.dispose();
      windTree.dispose();
      volumetricVapor.dispose();
      deskProps.dispose();
      macbook.dispose();
      glass.dispose();
      canvasTexture.dispose();
      envRenderTarget.dispose();
      renderer.dispose();
    };

    controllerRef.current = {
      updateTextureIfNeeded,
      applyTheme,
      setPreset,
      dispose,
    };

    return () => {
      controllerRef.current = null;
      dispose();
    };
  }, []);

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

  const calloutAccent = scene.callout
    ? calloutToneColor(scene.callout.tone, theme)
    : theme.accent;

  return (
    <div
      ref={containerRef}
      className={className}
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
            fontFamily: "'OpenMono Nerd', ui-monospace, monospace",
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
          aria-label={`3D MacBook Pro terminal mockup — ${scene.phaseLabel}`}
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            cursor: isDragging ? "grabbing" : "grab",
            touchAction: "none",
          }}
        />
      )}

      {scene.callout && !webglError ? (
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
            fontFamily: "'OpenMono Nerd', ui-monospace, monospace",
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
