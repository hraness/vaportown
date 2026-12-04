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

const CAMERA_PRESETS: Record<CameraPreset, OrbitState> = {
  hero: { azimuth: -0.34, elevation: 0.14, distance: 6.15 },
  isometric: { azimuth: -0.62, elevation: 0.36, distance: 6.75 },
  front: { azimuth: 0.0, elevation: 0.03, distance: 5.75 },
  side: { azimuth: 0.58, elevation: 0.12, distance: 6.35 },
};

const SCREEN_W = 4.8;
const SCREEN_H = SCREEN_W * (CANVAS_HEIGHT / CANVAS_WIDTH);
const GLASS_W = SCREEN_W + 0.24;
const GLASS_H = SCREEN_H + 0.24;
const CHASSIS_W = GLASS_W + 0.2;
const CHASSIS_H = GLASS_H + 0.2;
const CHASSIS_DEPTH = 0.13;

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.scale(1.0, 0.62);
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, size * 0.48);
    grad.addColorStop(0.0, "rgba(0, 0, 0, 0.56)");
    grad.addColorStop(0.32, "rgba(0, 0, 0, 0.34)");
    grad.addColorStop(0.66, "rgba(0, 0, 0, 0.11)");
    grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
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

  // Mount Three.js engine once
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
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
    renderer.toneMappingExposure =
      latestThemeRef.current.mode === "dark" ? 1.08 : 1.02;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const threeScene = new THREE.Scene();

    // Procedural Studio Environment Map (zero external HDRI requests)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    threeScene.environment = envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Subtle studio lighting to sculpt aluminum chamfers
    const hemiLight = new THREE.HemisphereLight(0xf4f7ff, 0x1b2030, 0.55);
    threeScene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.05);
    keyLight.position.set(4.5, 6.2, 5.8);
    threeScene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b4ff, 0.5);
    rimLight.position.set(-5.2, 2.8, -3.6);
    threeScene.add(rimLight);

    // Camera
    const initialRect = container.getBoundingClientRect();
    const initW = Math.max(1, initialRect.width);
    const initH = Math.max(1, initialRect.height);
    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 100);
    renderer.setSize(initW, initH, false);

    // Offscreen 2D canvas + WebGL CanvasTexture
    const offscreenCanvas = document.createElement("canvas");
    offscreenCanvas.width = CANVAS_WIDTH;
    offscreenCanvas.height = CANVAS_HEIGHT;

    const canvasTexture = new THREE.CanvasTexture(offscreenCanvas);
    canvasTexture.colorSpace = THREE.SRGBColorSpace;
    canvasTexture.minFilter = THREE.LinearMipmapLinearFilter;
    canvasTexture.magFilter = THREE.LinearFilter;
    canvasTexture.generateMipmaps = true;
    canvasTexture.anisotropy = Math.min(
      16,
      renderer.capabilities.getMaxAnisotropy(),
    );

    // Hardware Display Assembly
    const displayGroup = new THREE.Group();
    displayGroup.position.set(0, 0.12, 0);
    threeScene.add(displayGroup);

    // 1. Machined-aluminum beveled chassis
    const chassisShape = createRoundedRectShape(CHASSIS_W, CHASSIS_H, 0.18);
    const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
      depth: CHASSIS_DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.032,
      bevelSegments: 5,
      curveSegments: 16,
    });
    chassisGeo.translate(0, 0, -CHASSIS_DEPTH);

    const chassisMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(latestThemeRef.current.bezel),
      metalness: 0.72,
      roughness: 0.28,
      envMapIntensity: 1.15,
    });
    const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
    displayGroup.add(chassisMesh);

    // 2. Dark inner glass bezel
    const glassShape = createRoundedRectShape(GLASS_W, GLASS_H, 0.11);
    const glassGeo = new THREE.ShapeGeometry(glassShape, 14);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x090b10),
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.9,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.z = 0.033;
    displayGroup.add(glassMesh);

    // 3. Recessed physical display plane
    const screenGeo = new THREE.PlaneGeometry(SCREEN_W, SCREEN_H);
    const screenMat = new THREE.MeshPhysicalMaterial({
      map: canvasTexture,
      emissiveMap: canvasTexture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: latestThemeRef.current.mode === "dark" ? 0.22 : 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.09,
      roughness: 0.18,
      metalness: 0.02,
      envMapIntensity: 0.65,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = 0.036;
    displayGroup.add(screenMesh);

    // 4. Soft procedural radial-gradient ground shadow plane
    const shadowTexture = createShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(7.2, 4.4);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: latestThemeRef.current.mode === "dark" ? 0.78 : 0.42,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, -CHASSIS_H / 2 - 0.34, 0.05);
    threeScene.add(shadowMesh);

    // Orbit & demand-driven animation state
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
    let dirty = true;
    let rafId: number | null = null;
    let lastTimeMs = 0;
    let disposed = false;
    let lastUploadedKey = "";

    const applyCameraTransform = (): void => {
      const az = currentOrbit.azimuth + currentParallaxX;
      const el = clamp(currentOrbit.elevation + currentParallaxY, -0.55, 0.85);
      const dist = currentOrbit.distance;

      const cosEl = Math.cos(el);
      camera.position.set(
        Math.sin(az) * cosEl * dist,
        Math.sin(el) * dist + 0.08,
        Math.cos(az) * cosEl * dist,
      );
      camera.lookAt(0, 0.06, 0);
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

      // Exponential spring damping
      const damping = 1 - Math.exp(-9.0 * dt);
      const dAz = targetOrbit.azimuth - currentOrbit.azimuth;
      const dEl = targetOrbit.elevation - currentOrbit.elevation;
      const dDist = targetOrbit.distance - currentOrbit.distance;
      const dPx = targetParallaxX - currentParallaxX;
      const dPy = targetParallaxY - currentParallaxY;

      currentOrbit.azimuth += dAz * damping;
      currentOrbit.elevation += dEl * damping;
      currentOrbit.distance += dDist * damping;
      currentParallaxX += dPx * damping;
      currentParallaxY += dPy * damping;

      const settled =
        Math.abs(dAz) < 0.00025 &&
        Math.abs(dEl) < 0.00025 &&
        Math.abs(dDist) < 0.0005 &&
        Math.abs(dPx) < 0.0002 &&
        Math.abs(dPy) < 0.0002;

      if (settled) {
        currentOrbit.azimuth = targetOrbit.azimuth;
        currentOrbit.elevation = targetOrbit.elevation;
        currentOrbit.distance = targetOrbit.distance;
        currentParallaxX = targetParallaxX;
        currentParallaxY = targetParallaxY;
      }

      applyCameraTransform();
      renderer.render(threeScene, camera);
      dirty = false;

      if (!settled || dragging) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTimeMs = 0;
      }
    };

    const scheduleFrame = (): void => {
      if (disposed || !isVisible) return;
      dirty = true;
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
      scheduleFrame();
    };

    const applyTheme = (nextTheme: TerminalTheme): void => {
      chassisMat.color.set(nextTheme.bezel);
      screenMat.emissiveIntensity = nextTheme.mode === "dark" ? 0.22 : 0.08;
      shadowMat.opacity = nextTheme.mode === "dark" ? 0.78 : 0.42;
      renderer.toneMappingExposure = nextTheme.mode === "dark" ? 1.08 : 1.02;
      scheduleFrame();
    };

    const setPreset = (preset: CameraPreset): void => {
      const target = CAMERA_PRESETS[preset];
      targetOrbit.azimuth = target.azimuth;
      targetOrbit.elevation = target.elevation;
      targetOrbit.distance = target.distance;
      scheduleFrame();
    };

    // Initial texture upload & render
    updateTextureIfNeeded(
      latestSceneRef.current,
      latestThemeRef.current,
      true,
    );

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
      scheduleFrame();
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (dragging && e.pointerId === activePointerId) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;

        targetOrbit.azimuth = clamp(
          targetOrbit.azimuth - dx * 0.0055,
          -1.15,
          1.15,
        );
        targetOrbit.elevation = clamp(
          targetOrbit.elevation + dy * 0.0045,
          -0.42,
          0.72,
        );
        scheduleFrame();
        return;
      }

      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        targetParallaxX = clamp(nx * 0.055, -0.055, 0.055);
        targetParallaxY = clamp(-ny * 0.032, -0.032, 0.032);
        scheduleFrame();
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
        scheduleFrame();
      }
    };

    const onPointerLeave = (): void => {
      if (!dragging) {
        targetParallaxX = 0;
        targetParallaxY = 0;
        scheduleFrame();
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

    // ResizeObserver with capped DPR
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      scheduleFrame();
    });
    resizeObserver.observe(container);

    // IntersectionObserver to pause rendering when scrolled offscreen
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry || disposed) return;
        const nextVisible = entry.isIntersecting;
        if (nextVisible === isVisible) return;
        isVisible = nextVisible;
        if (!isVisible) {
          stopLoop();
        } else if (dirty || rafId === null) {
          scheduleFrame();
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

      chassisGeo.dispose();
      chassisMat.dispose();
      glassGeo.dispose();
      glassMat.dispose();
      screenGeo.dispose();
      screenMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();

      canvasTexture.dispose();
      shadowTexture.dispose();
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

  // Update physical materials & lighting exposure when theme changes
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
        background: theme.stageBg,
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
            color: theme.fg,
            fontFamily: "'OpenMono Nerd', ui-monospace, monospace",
          }}
        >
          <div
            style={{
              fontSize: "13px",
              fontWeight: 600,
              color: theme.warn,
            }}
          >
            3D WebGL stage unavailable
          </div>
          <div
            style={{
              fontSize: "12px",
              color: theme.muted,
              maxWidth: "360px",
            }}
          >
            {webglError} Switch to 2D mode to inspect the live terminal mockup.
          </div>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label={`3D Rex terminal mockup — ${scene.phaseLabel}`}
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
