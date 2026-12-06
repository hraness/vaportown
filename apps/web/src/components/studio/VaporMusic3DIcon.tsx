import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { MUSIC_FAMILY_HUES, rgbTupleToHex } from "../../lib/music-palette";
import { VaporMusicIconFallback } from "./ProductIcons";

interface NoteWispLane {
  readonly x: number;
  readonly zStart: number;
  readonly length: number;
  readonly color: number;
  readonly baseShape: "bar" | "orb" | "ring" | "diamond" | "pill";
  readonly phase: number;
}

const PIANO_LANES: readonly NoteWispLane[] = [
  { x: -1.65, zStart: 1.05, length: 2.35, color: rgbTupleToHex(MUSIC_FAMILY_HUES.bass), baseShape: "bar", phase: 0.0 },
  { x: -0.82, zStart: 1.25, length: 2.75, color: rgbTupleToHex(MUSIC_FAMILY_HUES.keys), baseShape: "orb", phase: 0.9 },
  { x: 0.0, zStart: 1.32, length: 2.95, color: rgbTupleToHex(MUSIC_FAMILY_HUES.pluck), baseShape: "diamond", phase: 1.8 },
  { x: 0.82, zStart: 1.15, length: 2.55, color: rgbTupleToHex(MUSIC_FAMILY_HUES.pad), baseShape: "ring", phase: 2.6 },
  { x: 1.65, zStart: 1.22, length: 2.68, color: rgbTupleToHex(MUSIC_FAMILY_HUES.lead), baseShape: "pill", phase: 3.4 },
];

function fresnel2D(s: number): { x: number; y: number } {
  if (Math.abs(s) < 1e-6) return { x: 0, y: 0 };
  const n = 20;
  const h = s / n;
  let c = 0;
  let sn = 0;
  for (let i = 0; i <= n; i++) {
    const u = i * h;
    const a = (Math.PI * 0.5) * u * u;
    const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    c += w * Math.cos(a);
    sn += w * Math.sin(a);
  }
  return { x: (h / 3) * c, y: (h / 3) * sn };
}

/**
 * Builds a 2D closed THREE.Shape for an Euler-spiral calligraphic wisp whose bottom
 * terminates in a distinct musical note-head silhouette (mirroring Vapor Music's piano roll).
 */
function buildEulerNoteShape(length: number, halfWidth: number): THREE.Shape {
  const samples = 26;
  const sMax = 1.15;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const s = -sMax + (2 * sMax * i) / samples;
    const f = fresnel2D(s);
    const angle = -Math.PI * 0.28;
    const rx = f.x * Math.cos(angle) - f.y * Math.sin(angle);
    const ry = f.x * Math.sin(angle) + f.y * Math.cos(angle);
    pts.push({ x: rx, y: ry });
  }

  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  for (const p of pts) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
  }
  const dySpan = maxY - minY || 1;
  const dxSpan = maxX - minX || 1;
  const midX = (minX + maxX) * 0.5;

  const spine = pts.map((p) => ({
    x: ((p.x - midX) / dxSpan) * 0.34,
    y: ((p.y - minY) / dySpan) * length,
  }));

  const left: THREE.Vector2[] = [];
  const right: THREE.Vector2[] = [];
  for (let i = 0; i < spine.length; i++) {
    const t = i / (spine.length - 1);
    const prev = spine[Math.max(0, i - 1)]!;
    const curr = spine[i]!;
    const next = spine[Math.min(spine.length - 1, i + 1)]!;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // Fuller head at t = 0 (bottom, crossing the strike line), calligraphic taper toward t = 1
    const env = Math.pow(1 - t, 0.72) * (0.28 + 0.72 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.85 + 0.25));
    const hw = Math.max(0.014, halfWidth * env);
    left.push(new THREE.Vector2(curr.x + nx * hw, curr.y + ny * hw));
    right.push(new THREE.Vector2(curr.x - nx * hw, curr.y - ny * hw));
  }

  const shape = new THREE.Shape();
  shape.moveTo(left[0]!.x, left[0]!.y);
  for (let i = 1; i < left.length; i++) shape.lineTo(left[i]!.x, left[i]!.y);
  for (let i = right.length - 1; i >= 0; i--) shape.lineTo(right[i]!.x, right[i]!.y);
  shape.closePath();
  return shape;
}

/**
 * Interactive 3D Three.js Vapor Music icon sharing Vapor Music's actual `MUSIC_FAMILY_HUES`
 * palette and Fresnel Euler-spiral wisp math, rendered over a perspective piano-roll deck.
 */
export function VaporMusic3DIcon({ size = 160 }: { readonly size?: number }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(size, size, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0f14);
    scene.fog = new THREE.Fog(0x0d0f14, 5.2, 9.5);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 3.35, 4.45);
    camera.lookAt(0, -0.05, 0.05);

    // Studio three-point lighting
    scene.add(new THREE.AmbientLight(0xdbe4ff, 0.65));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(2.4, 5.2, 3.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x63d6ff, 0.85);
    rimLight.position.set(-3.2, 2.2, -2.5);
    scene.add(rimLight);

    const warmBounce = new THREE.PointLight(0xff9c4a, 1.1, 8);
    warmBounce.position.set(0, 0.8, 1.8);
    scene.add(warmBounce);

    const root = new THREE.Group();
    scene.add(root);

    // Recessed piano-roll deck with subtle pitch lane dividers
    const deckGeo = new THREE.PlaneGeometry(6.4, 6.4);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x11131a,
      roughness: 0.72,
      metalness: 0.18,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = -0.18;
    root.add(deck);

    const laneLineMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.08,
    });
    const laneLineGeo = new THREE.BoxGeometry(0.018, 0.01, 5.6);
    for (let i = -2; i <= 2; i++) {
      const rail = new THREE.Mesh(laneLineGeo, laneLineMat);
      rail.position.set(i * 0.82 - 0.41, -0.16, -0.1);
      root.add(rail);
    }

    // Luminous strike / playhead line (matches roll.mjs bright line above the keyboard)
    const strikeGeo = new THREE.BoxGeometry(4.6, 0.045, 0.055);
    const strikeMat = new THREE.MeshStandardMaterial({
      color: 0xf6f6f2,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const strikeLine = new THREE.Mesh(strikeGeo, strikeMat);
    strikeLine.position.set(0, 0.02, 1.24);
    root.add(strikeLine);

    // Subtle keyboard key ticks below the strike line
    const keyTickGeo = new THREE.BoxGeometry(0.32, 0.04, 0.48);
    const keyTickMat = new THREE.MeshStandardMaterial({
      color: 0x262934,
      roughness: 0.5,
      metalness: 0.25,
    });
    for (let k = -4; k <= 4; k++) {
      const tick = new THREE.Mesh(keyTickGeo, keyTickMat);
      tick.position.set(k * 0.44, -0.13, 1.62);
      root.add(tick);
    }

    // Extruded 3D Euler-spiral piano-roll wisps with distinct musical base shapes
    const animatedNotes: { mesh: THREE.Object3D; baseY: number; phase: number }[] = [];
    const disposables: { dispose: () => void }[] = [
      deckGeo,
      deckMat,
      laneLineGeo,
      laneLineMat,
      strikeGeo,
      strikeMat,
      keyTickGeo,
      keyTickMat,
    ];

    for (const lane of PIANO_LANES) {
      const group = new THREE.Group();
      group.position.set(lane.x, 0.04, lane.zStart);

      const noteShape = buildEulerNoteShape(lane.length, 0.175);
      const extrudeGeo = new THREE.ExtrudeGeometry(noteShape, {
        depth: 0.18,
        bevelEnabled: true,
        bevelThickness: 0.055,
        bevelSize: 0.045,
        bevelSegments: 3,
        curveSegments: 16,
      });
      // Lay flat along the piano roll (-Z is future, +Z is strike line)
      extrudeGeo.rotateX(-Math.PI / 2);

      const noteMat = new THREE.MeshPhysicalMaterial({
        color: lane.color,
        emissive: lane.color,
        emissiveIntensity: 0.26,
        roughness: 0.22,
        metalness: 0.12,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
      });

      const wispMesh = new THREE.Mesh(extrudeGeo, noteMat);
      group.add(wispMesh);

      // Distinct sculpted bottom note-head shape evoking Vapor Music's per-effect note heads
      let headGeo: THREE.BufferGeometry;
      if (lane.baseShape === "bar") {
        headGeo = new THREE.BoxGeometry(0.46, 0.26, 0.28);
      } else if (lane.baseShape === "orb") {
        headGeo = new THREE.SphereGeometry(0.22, 20, 16);
      } else if (lane.baseShape === "diamond") {
        headGeo = new THREE.OctahedronGeometry(0.24, 0);
      } else if (lane.baseShape === "ring") {
        headGeo = new THREE.TorusGeometry(0.18, 0.065, 14, 24);
        headGeo.rotateX(Math.PI / 2);
      } else {
        headGeo = new THREE.CapsuleGeometry(0.14, 0.22, 8, 16);
        headGeo.rotateZ(Math.PI / 2);
      }

      const headMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        emissive: lane.color,
        emissiveIntensity: 0.65,
        roughness: 0.14,
        metalness: 0.08,
        clearcoat: 1.0,
      });
      const headMesh = new THREE.Mesh(headGeo, headMat);
      headMesh.position.set(0, 0.12, -0.02);
      group.add(headMesh);

      root.add(group);
      animatedNotes.push({ mesh: group, baseY: 0.04, phase: lane.phase });
      disposables.push(extrudeGeo, noteMat, headGeo, headMat);
    }

    // Two silver-pearl drum pads (matching `drums` familyHue)
    const drumGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.1, 24);
    const drumMat = new THREE.MeshPhysicalMaterial({
      color: rgbTupleToHex(MUSIC_FAMILY_HUES.drums),
      emissive: rgbTupleToHex(MUSIC_FAMILY_HUES.drums),
      emissiveIntensity: 0.18,
      roughness: 0.24,
      metalness: 0.35,
      clearcoat: 0.9,
    });
    const drum1 = new THREE.Mesh(drumGeo, drumMat);
    drum1.position.set(-1.24, -0.02, 0.42);
    const drum2 = new THREE.Mesh(drumGeo, drumMat);
    drum2.position.set(1.24, -0.02, -0.25);
    root.add(drum1, drum2);
    disposables.push(drumGeo, drumMat);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let targetRotX = 0;
    let targetRotY = 0;

    const renderFrame = (timeMs: number) => {
      const t = reducedMotion ? 0 : timeMs * 0.001;
      for (const item of animatedNotes) {
        item.mesh.position.y = item.baseY + Math.sin(t * 1.6 + item.phase) * 0.055;
      }
      root.rotation.y += (targetRotY - root.rotation.y) * 0.08;
      root.rotation.x += (targetRotX - root.rotation.x) * 0.08;
      renderer.render(scene, camera);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      targetRotY = nx * 0.22;
      targetRotX = ny * 0.14;
      if (reducedMotion) renderFrame(0);
    };
    const onPointerLeave = () => {
      targetRotX = 0;
      targetRotY = 0;
      if (reducedMotion) renderFrame(0);
    };

    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerleave", onPointerLeave);
    renderFrame(0);

    return () => {
      window.cancelAnimationFrame(rafId);
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [size]);

  if (webglFailed) {
    return <VaporMusicIconFallback size={size} />;
  }

  return (
    <div
      ref={hostRef}
      className="studio-icon-3d"
      role="img"
      aria-label="Vapor Music interactive 3D Three.js piano roll Euler-spiral icon"
      style={{ width: size, height: size }}
    />
  );
}
