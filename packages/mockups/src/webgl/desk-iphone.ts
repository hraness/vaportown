import * as THREE from "three";
import { IPHONE } from "@vaportown/phonemock";
import type { CoastalStep } from "../coastal-story.js";
import { paintCoastalPhone, PHONE_HEIGHT, PHONE_WIDTH } from "./coastal-phone.js";

export function buildDeskIPhone() {
  const canvas = document.createElement("canvas");
  canvas.width = PHONE_WIDTH;
  canvas.height = PHONE_HEIGHT;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;

  const group = new THREE.Group();
  group.position.set(-2, 0, -0.9);
  group.rotation.y = 0.17;

  const height = 1.52;
  const width = height * PHONE_WIDTH / PHONE_HEIGHT;
  const radius = height * (IPHONE.radius + IPHONE.bezel) / PHONE_HEIGHT;
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2 + radius, 0);
  shape.lineTo(width / 2 - radius, 0);
  shape.quadraticCurveTo(width / 2, 0, width / 2, radius);
  shape.lineTo(width / 2, height - radius);
  shape.quadraticCurveTo(width / 2, height, width / 2 - radius, height);
  shape.lineTo(-width / 2 + radius, height);
  shape.quadraticCurveTo(-width / 2, height, -width / 2, height - radius);
  shape.lineTo(-width / 2, radius);
  shape.quadraticCurveTo(-width / 2, 0, -width / 2 + radius, 0);
  const shellGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.075,
    bevelEnabled: false,
    curveSegments: 8,
  });
  const shellMaterial = new THREE.MeshStandardMaterial({
    color: "#89919c",
    metalness: 0.67,
    roughness: 0.32,
  });
  const phone = new THREE.Mesh(shellGeometry, shellMaterial);
  phone.rotation.x = -0.17;
  phone.position.y = 0.045;
  phone.castShadow = true;
  group.add(phone);

  const screenGeometry = new THREE.PlaneGeometry(width, height);
  const screenMaterial = new THREE.MeshBasicMaterial({
    map: texture,
    alphaTest: 0.5,
    toneMapped: false,
  });
  const screen = new THREE.Mesh(screenGeometry, screenMaterial);
  screen.position.set(0, height / 2, 0.076);
  phone.add(screen);

  const standGeometry = new THREE.BoxGeometry(width * 0.8, 0.044, 0.43);
  const standMaterial = new THREE.MeshStandardMaterial({ color: "#343d45", roughness: 0.55 });
  const stand = new THREE.Mesh(standGeometry, standMaterial);
  stand.position.set(0, 0.023, -0.02);
  stand.castShadow = true;
  group.add(stand);

  let lastStep: CoastalStep | undefined;
  let releasePaint: (() => void) | undefined;
  return {
    group,
    update(step: CoastalStep | undefined) {
      group.visible = step !== undefined;
      if (lastStep === step) return;
      releasePaint?.();
      lastStep = step;
      releasePaint = step && paintCoastalPhone(canvas, step, 0, () => {
        texture.needsUpdate = true;
      });
    },
    dispose() {
      releasePaint?.();
      texture.dispose();
      shellGeometry.dispose();
      shellMaterial.dispose();
      screenGeometry.dispose();
      screenMaterial.dispose();
      standGeometry.dispose();
      standMaterial.dispose();
    },
  };
}
