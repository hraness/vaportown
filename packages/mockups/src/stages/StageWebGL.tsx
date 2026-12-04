import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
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
import {
  buildGlassWithCaustics,
  createOakDeskTexture,
} from "../webgl/glass-caustics.js";
import { buildMacBookPro } from "../webgl/macbook-geometry.js";

export interface StageWebGLProps {
  readonly scene: EvaluatedScene;
  readonly theme: TerminalTheme;
  readonly cameraPreset: CameraPreset;
  readonly onCameraPresetChange?: ((preset: CameraPreset) => void) | undefined;
  readonly className?: string | undefined;
}

interface OrbitState {
  azimuth: number;
  elevation: number;
  distance: number;
}

const STUDIO_BG_HEX = "#e9e4da";

const CAMERA_TARGET = new THREE.Vector3(0.14, 0.86, -0.22);

const CAMERA_PRESETS: Record<CameraPreset, OrbitState> = {
  hero: { azimuth: -0.18, elevation: 0.24, distance: 5.65 },
  isometric: { azimuth: -0.52, elevation: 0.44, distance: 6.35 },
  front: { azimuth: 0.0, elevation: 0.11, distance: 5.05 },
  side: { azimuth: 0.56, elevation: 0.22, distance: 5.85 },
};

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
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const maxAnisotropy = Math.min(
      16,
      renderer.capabilities.getMaxAnisotropy(),
    );

    const threeScene = new THREE.Scene();
    const bgColor = new THREE.Color(STUDIO_BG_HEX);
    threeScene.background = bgColor;
    threeScene.fog = new THREE.Fog(bgColor, 12.5, 25.0);

    // Procedural Studio Environment Map for crisp aluminum & glass reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    threeScene.environment = envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Daytime Architectural Lighting Rig
    const sunPos = new THREE.Vector3(-4.8, 5.4, 3.2);
    const sunDir = sunPos.clone().normalize();

    const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.8);
    sunLight.position.copy(sunPos);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 1.0;
    sunLight.shadow.camera.far = 18.0;
    sunLight.shadow.camera.left = -4.2;
    sunLight.shadow.camera.right = 4.6;
    sunLight.shadow.camera.top = 3.8;
    sunLight.shadow.camera.bottom = -3.2;
    sunLight.shadow.bias = -0.0003;
    sunLight.shadow.normalBias = 0.018;
    sunLight.shadow.radius = 2.4;
    threeScene.add(sunLight);

    // Cool sky / warm oak desk hemisphere bounce
    const hemiLight = new THREE.HemisphereLight(0xd9e8ff, 0xb89c7a, 0.9);
    threeScene.add(hemiLight);

    // Subtle warm fill light to sculpt shadow-side aluminum chamfers
    const fillLight = new THREE.DirectionalLight(0xfff3de, 0.36);
    fillLight.position.set(4.8, 3.2, -2.6);
    threeScene.add(fillLight);

    // Camera
    const initialRect = container.getBoundingClientRect();
    const initW = Math.max(1, initialRect.width);
    const initH = Math.max(1, initialRect.height);
    const camera = new THREE.PerspectiveCamera(32, initW / initH, 0.1, 60);
    renderer.setSize(initW, initH, false);

    // Sunlit Oak Wood Desk Plane
    const oakTextures = createOakDeskTexture();
    oakTextures.map.anisotropy = maxAnisotropy;
    oakTextures.roughnessMap.anisotropy = maxAnisotropy;
    oakTextures.bumpMap.anisotropy = maxAnisotropy;

    const deskGeo = new THREE.PlaneGeometry(24, 18);
    deskGeo.rotateX(-Math.PI / 2);
    const deskMat = new THREE.MeshPhysicalMaterial({
      map: oakTextures.map,
      roughnessMap: oakTextures.roughnessMap,
      bumpMap: oakTextures.bumpMap,
      bumpScale: 0.009,
      roughness: 0.58,
      metalness: 0.03,
      clearcoat: 0.18,
      clearcoatRoughness: 0.36,
      envMapIntensity: 0.72,
    });
    const deskMesh = new THREE.Mesh(deskGeo, deskMat);
    deskMesh.receiveShadow = true;
    deskMesh.position.y = 0;
    threeScene.add(deskMesh);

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

    // 1. MacBook Pro 14" centered slightly left on the oak desk
    const macbook = buildMacBookPro(canvasTexture, latestThemeRef.current.mode);
    macbook.group.position.set(-0.35, 0, 0.05);
    threeScene.add(macbook.group);

    // 2. Glass of Water with real-time dispersive caustics placed to the right
    const glass = buildGlassWithCaustics(sunDir);
    glass.group.position.set(2.08, 0, 0.52);
    threeScene.add(glass.group);

    // Orbit & live animation state
    const initialOrbit = CAMERA_PRESETS[latestPresetRef.current];
    const currentOrbit: OrbitState = { ...initialOrbit };
    const targetOrbit: OrbitState = { ...initialOrbit };

    let currentParallaxX = 0;
    let currentParallaxY = 0;
    let targetParallaxX = 0;
    let targetParallaxY = 0;

    let dragging = false;
    let activePointerId: number | null = null;
    let lastPointerX = 0;
    let lastPointerY = 0;

    let isVisible = true;
    let rafId: number | null = null;
    let lastTimeMs = 0;
    let elapsedSec = 0;
    let disposed = false;
    let lastUploadedKey = "";

    const applyCameraTransform = (): void => {
      const az = currentOrbit.azimuth + currentParallaxX;
      const el = clamp(currentOrbit.elevation + currentParallaxY, 0.05, 0.95);
      const dist = currentOrbit.distance;

      const cosEl = Math.cos(el);
      camera.position.set(
        CAMERA_TARGET.x + Math.sin(az) * cosEl * dist,
        CAMERA_TARGET.y + Math.sin(el) * dist,
        CAMERA_TARGET.z + Math.cos(az) * cosEl * dist,
      );
      camera.lookAt(CAMERA_TARGET);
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
      if (disposed || !isVisible) return;

      const dt =
        lastTimeMs === 0
          ? 1 / 60
          : clamp((nowMs - lastTimeMs) / 1000, 0.001, 0.05);
      lastTimeMs = nowMs;
      elapsedSec += dt;

      // Exponential spring damping for orbit & hover parallax
      const damping = 1 - Math.exp(-8.5 * dt);
      currentOrbit.azimuth += (targetOrbit.azimuth - currentOrbit.azimuth) * damping;
      currentOrbit.elevation +=
        (targetOrbit.elevation - currentOrbit.elevation) * damping;
      currentOrbit.distance +=
        (targetOrbit.distance - currentOrbit.distance) * damping;
      currentParallaxX += (targetParallaxX - currentParallaxX) * damping;
      currentParallaxY += (targetParallaxY - currentParallaxY) * damping;

      // Animate water meniscus ripples & GPU-traced dispersive caustics
      glass.update(elapsedSec);

      applyCameraTransform();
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
      const target = CAMERA_PRESETS[preset];
      targetOrbit.azimuth = target.azimuth;
      targetOrbit.elevation = target.elevation;
      targetOrbit.distance = target.distance;
    };

    // Initial texture upload & start animation loop
    updateTextureIfNeeded(
      latestSceneRef.current,
      latestThemeRef.current,
      true,
    );
    applyCameraTransform();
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

    // Pointer interaction: orbit drag + subtle hover parallax + dblclick reset
    const onPointerDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      dragging = true;
      activePointerId = e.pointerId;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      targetParallaxX = 0;
      targetParallaxY = 0;
      canvas.setPointerCapture(e.pointerId);
      setIsDragging(true);
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (dragging && e.pointerId === activePointerId) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;

        targetOrbit.azimuth = clamp(
          targetOrbit.azimuth - dx * 0.0055,
          -1.2,
          1.2,
        );
        targetOrbit.elevation = clamp(
          targetOrbit.elevation + dy * 0.0045,
          0.07,
          0.88,
        );
        return;
      }

      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        targetParallaxX = clamp(nx * 0.048, -0.048, 0.048);
        targetParallaxY = clamp(-ny * 0.028, -0.028, 0.028);
      }
    };

    const endDrag = (e: PointerEvent): void => {
      if (dragging && e.pointerId === activePointerId) {
        dragging = false;
        activePointerId = null;
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
        setIsDragging(false);
      }
    };

    const onPointerLeave = (): void => {
      if (!dragging) {
        targetParallaxX = 0;
        targetParallaxY = 0;
      }
    };

    const onDoubleClick = (): void => {
      const preset = latestPresetRef.current;
      setPreset(preset);
      targetParallaxX = 0;
      targetParallaxY = 0;
      onPresetChangeRef.current?.(preset);
    };

    const onContextLost = (e: Event): void => {
      e.preventDefault();
      stopLoop();
      setWebglError("WebGL context was lost.");
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("pointerleave", onPointerLeave);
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

      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", endDrag);
      canvas.removeEventListener("pointercancel", endDrag);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("dblclick", onDoubleClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);

      macbook.dispose();
      glass.dispose();
      oakTextures.dispose();
      deskGeo.dispose();
      deskMat.dispose();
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
