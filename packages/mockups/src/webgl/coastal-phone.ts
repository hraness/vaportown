import { drawIPhone, PHONE_HEIGHT, PHONE_WIDTH, type PhoneScreen } from "@vaportown/phonemock";
import { coastalNotification, type CoastalStep } from "../coastal-story.js";

export { PHONE_HEIGHT, PHONE_WIDTH };

const homeApps = [
  { name: "Vapor", symbol: "◌", color: "#293749" },
  { name: "Notes", symbol: "≡", color: "#a57531" },
  { name: "Weather", symbol: "☁", color: "#356d8a" },
  { name: "Mail", symbol: "✉", color: "#345485" },
  { name: "Calendar", symbol: "5", color: "#a5454e" },
  { name: "Camera", symbol: "⊙", color: "#484964" },
  { name: "Maps", symbol: "↗", color: "#2b6d61" },
  { name: "Music", symbol: "♪", color: "#81476c" },
] as const;

export function paintCoastalPhone(canvas: HTMLCanvasElement, step: CoastalStep): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, PHONE_WIDTH, PHONE_HEIGHT);
  const screen: PhoneScreen = { homeApps };
  const notification = coastalNotification(step);
  drawIPhone(ctx, {
    ...screen,
    ...(notification ? { notification } : {}),
    ...(step.id === "resume" ? { drawApp: paintCompanion } : {}),
  });
}

function paintCompanion(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#0c121a";
  ctx.fillRect(0, 0, 402, 874);
  ctx.fillStyle = "#9cabbb";
  ctx.font = "600 14px system-ui";
  ctx.fillText("VAPOR   /   MAC STUDIO", 25, 99);
  ctx.fillStyle = "#f2f5f7";
  ctx.font = "700 38px system-ui";
  ctx.fillText("Tasks", 25, 152);

  const tasks = [
    ["Staging smoke checks", "WORKING · Codex", "#83d7ae"],
    ["Refresh icon exports", "DONE · Claude", "#9cabbb"],
  ];
  tasks.forEach(([title, status, color], index) => {
    const y = 188 + index * 112;
    ctx.fillStyle = "#172330";
    ctx.beginPath();
    ctx.roundRect(24, y, 354, 94, 17);
    ctx.fill();
    ctx.font = "600 14px system-ui";
    ctx.fillStyle = color!;
    ctx.fillText(status!, 42, y + 31);
    ctx.font = "600 22px system-ui";
    ctx.fillStyle = "#f2f5f7";
    ctx.fillText(title!, 42, y + 65);
  });

  ctx.font = "600 16px system-ui";
  for (const [index, label] of ["Tasks", "Pool", "Hosts", "Settings"].entries()) {
    ctx.fillStyle = index === 0 ? "#f2f5f7" : "#9cabbb";
    ctx.fillText(label, 30 + index * 95, 821);
  }
}
