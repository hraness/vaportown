import { drawFernhillLandscape, fernhillDeployments } from "../fernhill.js";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import type { CoastalStep } from "../coastal-story.js";

type Context = CanvasRenderingContext2D;
type BrowserStep = Exclude<CoastalStep["id"], "dispatch" | "done">;

// The WKWebView handoff is a titled Mac window with its own footer below the website.
const LEFT = 112;
const TOP = 89;
const WIDTH = 808;
const HEIGHT = 448;
const FOOTER = 394;
const ink = "#182824";
const muted = "#556761";
const green = "#1f5f4a";
const rule = "#d5ded7";

function box(ctx: Context, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, border?: string): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function text(ctx: Context, value: string, x: number, y: number, size: number, color = ink, weight = 400, mono = false): void {
  // Fernhill is the third-party site; the native handoff uses Vapor's own face.
  ctx.font = `${weight} ${size}px ${mono ? VAPOR_FONT_FAMILY : `system-ui, ${VAPOR_FONT_FAMILY}`}`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function button(ctx: Context, title: string, x: number, y: number, w: number, h: number, fill: string, color: string, border?: string, mono = false): void {
  box(ctx, x, y, w, h, 6, fill, border);
  ctx.textAlign = "center";
  text(ctx, title, x + w / 2, y + h / 2, mono ? 11.5 : 13, color, 600, mono);
  ctx.textAlign = "left";
}

function dot(ctx: Context, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function fernhill(ctx: Context, x: number, y: number, light = false): void {
  const paper = light ? "#eaf4dd" : "#fff";
  box(ctx, x, y, 23, 23, 6.5, light ? paper : green);
  dot(ctx, x + 11.5, y + 11.5, 4.3, light ? green : paper);
  text(ctx, "Fernhill", x + 32, y + 11, 18, light ? paper : ink, 700);
}

function authPage(ctx: Context, verify: boolean, beat: number): void {
  box(ctx, 0, 37, WIDTH, FOOTER - 37, 0, "#fafaf6");
  ctx.save();
  ctx.translate(0, 37);
  drawFernhillLandscape(ctx);
  fernhill(ctx, 24, 25, true);
  ctx.restore();
  const x = 374;
  const w = 355;
  const email = "dev@atlas-team.example";
  text(ctx, "Fernhill Console", x, 78, 12, muted, 600);
  text(ctx, verify ? "Two-step verification" : "Sign in to Fernhill", x, 113, 28, ink, 650);
  if (verify) {
    text(ctx, "Enter the six-digit code from your authenticator.", x, 149, 14);
    text(ctx, email, x, 173, 13, muted, 550);
    const digits = "419728".slice(0, beat * 2);
    for (let i = 0; i < 6; i++) {
      const fieldX = x + i * 60;
      const focused = i === digits.length;
      if (focused) box(ctx, fieldX - 2, 205, 54, 57, 8, "#b9d7c8");
      box(ctx, fieldX, 207, 50, 53, 6, "#fff", focused ? green : rule);
      ctx.textAlign = "center";
      text(ctx, digits[i] ?? "", fieldX + 25, 233, 23, ink, 550, true);
      ctx.textAlign = "left";
      if (focused) box(ctx, fieldX + 24, 221, 1.5, 23, 0, green);
    }
    button(ctx, "Verify", x, 279, w, 35, green, "#fff");
    text(ctx, "Use a recovery code", x, 340, 13, green, 600);
    return;
  }
  text(ctx, "Use your work account to open the deployment console.", x, 145, 12.5, muted);
  text(ctx, "Work email", x, 181, 12, ink, 600);
  box(ctx, x, 194, w, 34, 6, "#fff", rule);
  text(ctx, email, x + 12, 211, 13);
  text(ctx, "Password", x, 251, 12, ink, 600);
  box(ctx, x - 2, 262, w + 4, 38, 8, "#bcd6c8");
  box(ctx, x, 264, w, 34, 6, "#fff", green);
  for (let i = 0; i < 11; i++) dot(ctx, x + 14 + i * 7.5, 281, 2.1, ink);
  button(ctx, "Continue", x, 311, w, 35, green, "#fff");
  ctx.textAlign = "center";
  text(ctx, "Sign in with a passkey", x + w / 2, 367, 13, green, 600);
  ctx.textAlign = "left";
}

let pointerArrow: Path2D | null = null;

function pointer(ctx: Context, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.3;
  ctx.fillStyle = "#17201c";
  ctx.strokeStyle = "#fff";
  pointerArrow ??= new Path2D("M0 0 L1 21 L6.7 16.2 L10.9 25 L15.3 22.6 L11 14.7 L19.5 13.8 Z");
  ctx.stroke(pointerArrow);
  ctx.fill(pointerArrow);
  ctx.restore();
}

function dashboard(ctx: Context, teaching: boolean, beat: number): void {
  box(ctx, 0, 37, WIDTH, FOOTER - 37, 0, "#f6f6f3");
  box(ctx, 0, 37, WIDTH, 45, 0, "#fff");
  box(ctx, 0, 81.5, WIDTH, 1, 0, rule);
  fernhill(ctx, 25, 48);
  text(ctx, "/   Atlas workspace", 135, 59, 12.5, muted, 500);
  dot(ctx, WIDTH - 35, 60, 12, "#e6ece2");
  ctx.textAlign = "center";
  text(ctx, "AT", WIDTH - 35, 60, 9.5, green, 700);
  ctx.textAlign = "left";

  const selected = teaching && beat > 0;
  const opened = teaching && beat > 1;
  text(ctx, "Deployments", 35, 114, 26, ink, 650);
  text(ctx, "View recent releases and inspect deployment checks.", 35, 143, 13, muted);
  button(ctx, "All environments", 35, 163, 136, 28, selected ? "#fff" : "#e0eae3", selected ? muted : green, rule);
  button(ctx, "Staging", 179, 163, 86, 28, selected ? "#d8e9df" : "#fff", selected ? green : muted, selected ? "#9bbfab" : rule);
  const visibleRows = selected ? fernhillDeployments.filter(row => row.target === "Staging") : fernhillDeployments;
  if (opened) {
    box(ctx, 35, 210, 738, 155, 9, "#fff", rule);
    text(ctx, "web / main", 54, 234, 17, ink, 650);
    text(ctx, "Deployment #184", 54, 258, 12, muted, 450, true);
    text(ctx, "Smoke checks", 54, 296, 14, ink, 650);
    dot(ctx, 61, 327, 4, "#36976a");
    text(ctx, "4 of 4 passed", 74, 327, 13, green, 600);
    box(ctx, 346, 225, 1, 125, 0, rule);
    for (const [i, title] of ["Dashboard opens", "Work profile signed in", "API responds", "Export completes"].entries()) {
      const y = 242 + i * 28;
      dot(ctx, 370, y, 6.4, "#d9eee1");
      ctx.strokeStyle = green;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(367, y);
      ctx.lineTo(369.3, y + 2.1);
      ctx.lineTo(373, y - 2.8);
      ctx.stroke();
      text(ctx, title, 385, y, 13);
    }
  } else {
    box(ctx, 35, 206, 738, 31 + visibleRows.length * 40, 8, "#fff", rule);
    for (const [title, x] of [["Deployment", 52], ["Branch", 245], ["Environment", 438], ["Updated", 628]] as const) {
      text(ctx, title, x, 223, 12, muted, 600);
    }
    for (const [index, row] of visibleRows.entries()) {
      const y = 237 + index * 40;
      box(ctx, 36, y, 736, 1, 0, rule);
      dot(ctx, 53, y + 20, 3.6, "#428561");
      text(ctx, row.project, 66, y + 20, 14, ink, 650);
      text(ctx, `#${row.id}`, 111, y + 20, 11.5, muted, 400, true);
      text(ctx, row.branch, 245, y + 20, 12.5, ink, 450, true);
      text(ctx, row.target, 438, y + 20, 13);
      text(ctx, row.age, 628, y + 20, 12, muted);
      text(ctx, "›", 748, y + 19, 18, muted);
    }
  }
}

function teachingSheet(ctx: Context): void {
  box(ctx, 0, 37, WIDTH, HEIGHT - 37, 0, "#0c171f55");
  box(ctx, 198, 51, 412, 194, 12, "#272829", "#565856");
  text(ctx, "Teach a workflow", 218, 81, 17, "#f5f5f2", 650, true);
  text(ctx, "staging.checks · work", 218, 109, 12, "#e2e4df", 450, true);
  text(ctx, "console.fernhill.example", 218, 128, 12, "#b6bbb6", 400, true);
  text(ctx, "Demonstrate clicks on this page.", 218, 157, 12, "#e2e4df", 400, true);
  text(ctx, "Field contents are omitted.", 218, 175, 12, "#e2e4df", 400, true);
  button(ctx, "Cancel", 382, 197, 69, 30, "#363739", "#f0f0ef", "#545657", true);
  button(ctx, "Start teaching", 460, 197, 129, 30, "#ce4d20", "#fff", undefined, true);
}

function footer(ctx: Context, stage: BrowserStep): void {
  const returned = stage === "resume";
  const instruction = {
    handoff: "Sign in to Fernhill in your work profile.",
    verify: "Enter the code from your authenticator.",
    resume: "Control returned. Page stays open.",
    teach: "Demonstrate the checks, then return to save.",
  }[stage];
  box(ctx, 0, FOOTER, WIDTH, HEIGHT - FOOTER, 0, "#1e1f22");
  dot(ctx, 17, FOOTER + 20, 3.5, returned ? "#68a57d" : "#e85d2a");
  text(ctx, instruction, 30, FOOTER + 19, 12.5, "#f1f1ef", 600, true);
  text(ctx, "profile: work · console.fernhill.example", 30, FOOTER + 37, 10.5, "#b4b7bc", 400, true);
  button(ctx, returned ? "Hide" : "Cancel", 581, FOOTER + 12, 67, 30, "#313235", "#d9dadd", "#515254", true);
  button(ctx, returned ? "Returned" : "Return to agent", 659, FOOTER + 12, 135, 30, returned ? "#393b3b" : "#cf5123", returned ? "#babcb9" : "#fff", undefined, true);
}

export function drawCoastalBrowser(ctx: Context, stage: BrowserStep, beat: number): void {
  ctx.save();
  ctx.translate(LEFT, TOP);
  box(ctx, -8, 3, WIDTH + 16, HEIGHT + 16, 18, "#070c1426");
  box(ctx, -4, 2, WIDTH + 8, HEIGHT + 10, 14, "#070c143d");
  box(ctx, -1.5, 1, WIDTH + 3, HEIGHT + 5, 12, "#070c1459");
  box(ctx, 0, 0, WIDTH, HEIGHT, 11, "#242526");
  ctx.clip();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  box(ctx, 0, 0, WIDTH, 37, 0, "#28292d");
  for (const [i, color] of ["#ff6058", "#ffbd2d", "#29c841"].entries()) dot(ctx, 18 + i * 16, 18, 5.4, color);
  ctx.textAlign = "center";
  text(ctx, "Fernhill Console — work [tab-1]", WIDTH / 2, 18, 12, "#ececee", 550, true);
  ctx.textAlign = "left";
  if (stage === "handoff" || stage === "verify") authPage(ctx, stage === "verify", beat);
  else dashboard(ctx, stage === "teach", beat);
  footer(ctx, stage);
  if (stage === "teach") {
    if (beat === 0) teachingSheet(ctx);
    // Two recorded clicks in the signed-in document followed by the native save action.
    const locations = [[543, 213], [225, 180], [106, 252], [737, FOOTER + 26]] as const;
    const position = locations[beat];
    if (position) pointer(ctx, position[0], position[1]);
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(LEFT, TOP, WIDTH, HEIGHT, 11);
  ctx.strokeStyle = "#80837f";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}
