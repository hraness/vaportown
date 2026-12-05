import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { circuitParamAt, circuitPoint, createCircuit } from "../src/webgl/circuit.ts";
import { sailboatPose } from "../src/webgl/sailboat-course.ts";
import { buildStarField, starColor } from "../src/webgl/star-catalog.ts";

describe("star catalog", () => {
  const stars = buildStarField(3000);

  it("puts unit vectors on the sphere inside the band of sky the desk can see", () => {
    for (const star of stars) {
      assert.ok(Math.abs(Math.hypot(star.x, star.y, star.z) - 1) < 1e-9);
      const dec = (Math.asin(star.z) * 180) / Math.PI;
      assert.ok(dec >= 3.99 && dec <= 70.01);
      assert.ok(star.magnitude > -1 && star.magnitude <= 7.4);
    }
    assert.ok(stars.length > 3100);
  });

  it("has the real bright stars where they belong", () => {
    // Vega: RA 18h 36.9m, Dec +38.78, magnitude 0.03.
    const ra = (18.616 / 24) * Math.PI * 2;
    const dec = (38.78 * Math.PI) / 180;
    const want = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
    const vega = stars.find((s) => Math.hypot(s.x - want[0]!, s.y - want[1]!, s.z - want[2]!) < 1e-6);
    assert.ok(vega && Math.abs(vega.magnitude - 0.03) < 1e-9);
    // Few bright stars, many faint ones: about three times as many per magnitude.
    const brighterThan = (m: number): number => stars.filter((s) => s.magnitude < m).length;
    assert.ok(brighterThan(2) < 40);
    assert.ok(brighterThan(6.5) > brighterThan(5.5) * 2);
  });

  it("is the same sky every time, and tints by colour index", () => {
    assert.deepEqual(buildStarField(500), buildStarField(500));
    const blue = starColor(-0.2);
    const red = starColor(1.6);
    assert.ok(blue[2] > blue[0] && red[0] > red[2]);
    for (const c of [...blue, ...red, ...starColor(99), ...starColor(-99)]) assert.ok(c > 0 && c <= 1);
  });
});

describe("circuits and the sailboat's course", () => {
  it("moves at constant speed: equal steps of arc are equal steps of distance", () => {
    const circuit = createCircuit(10, -200, 150, 30, 0.2, 0.05);
    const a = { x: 0, z: 0 };
    const b = { x: 0, z: 0 };
    const step = circuit.length / 300;
    for (let i = 0; i < 300; i++) {
      circuitPoint(circuit, circuitParamAt(circuit, i * step), a);
      circuitPoint(circuit, circuitParamAt(circuit, (i + 1) * step), b);
      const moved = Math.hypot(b.x - a.x, b.z - a.z);
      assert.ok(Math.abs(moved - step) < step * 0.03);
    }
    // Wraps: a whole lap, or a negative arc, lands on the same point.
    circuitPoint(circuit, circuitParamAt(circuit, 12.5), a);
    circuitPoint(circuit, circuitParamAt(circuit, 12.5 - circuit.length * 3), b);
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 1e-3);
  });

  it("keeps the sailboat in the channel with a unit heading", () => {
    const pose = { x: 0, z: 0, headingX: 1, headingZ: 0 };
    for (let t = 0; t < 400; t += 1.7) {
      sailboatPose(t, pose);
      assert.ok(Math.abs(Math.hypot(pose.headingX, pose.headingZ) - 1) < 1e-9);
      // Far enough out for the hull to clear the foreground rocks, short of Pine Island.
      const range = Math.hypot(pose.x, pose.z);
      assert.ok(range > 185 && range < 232);
      // Left of Vapor Town's square, in the window beside the laptop.
      assert.ok(pose.x > 45 && pose.x < 105);
    }
    assert.ok(Number.isFinite(sailboatPose(Number.NaN, pose).x));
  });
});
