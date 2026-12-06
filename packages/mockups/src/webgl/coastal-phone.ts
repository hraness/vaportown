import { drawIPhone, IPHONE, PHONE_HEIGHT, PHONE_WIDTH } from "@vaportown/phonemock";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import { coastalNotification, type CoastalStep } from "../coastal-story.js";

export { PHONE_HEIGHT, PHONE_WIDTH };

// IOSTasksView and IOSTaskDetailSheet, populated with the same synthetic run as the Mac.
const taskScreens = {
  verify: { url: new URL("../assets/ios-verify.webp", import.meta.url).href, status: "Waiting for sign-in on your Mac." },
  resume: { url: new URL("../assets/ios-resume.webp", import.meta.url).href, status: "Opening the staging dashboard." },
  teach: { url: new URL("../assets/ios-teach.webp", import.meta.url).href, status: "Following your demonstration." },
  done: { url: new URL("../assets/ios-done.webp", import.meta.url).href, status: "All four staging checks passed." },
} as const;

const images = new Map<string, HTMLImageElement>();
const noop = () => {};

function screenImage(url: string): HTMLImageElement {
  let image = images.get(url);
  if (!image) {
    image = new Image();
    images.set(url, image);
    image.addEventListener("error", () => images.delete(url), { once: true });
    image.src = url;
  }
  return image;
}

/** Paint immediately and again when a native view loads. Release the paint subscription on step change or unmount. */
export function paintCoastalPhone(
  canvas: HTMLCanvasElement,
  step: CoastalStep,
  homePage = 0,
  onPaint?: () => void,
): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return noop;
  const screen = step.id === "dispatch" || step.id === "handoff" ? undefined : taskScreens[step.id];
  const image = screen && screenImage(screen.url);
  const notification = step.id === "handoff" ? coastalNotification(step) : undefined;
  const paint = () => {
    const imageReady = image?.complete && image.naturalWidth > 0;
    ctx.save();
    ctx.setTransform(canvas.width / PHONE_WIDTH, 0, 0, canvas.height / PHONE_HEIGHT, 0, 0);
    ctx.clearRect(0, 0, PHONE_WIDTH, PHONE_HEIGHT);
    drawIPhone(ctx, {
      homePage,
      ...(notification && { notification }),
      ...(screen && image && {
        drawApp(appCtx) {
          if (imageReady) {
            drawNativeContent(appCtx, image);
          } else {
            // The current task remains legible on slow or unavailable connections.
            appCtx.fillStyle = "#141414";
            appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);
            appCtx.font = `600 18px ${VAPOR_FONT_FAMILY}`;
            appCtx.fillStyle = "#f2f2f0";
            appCtx.fillText("Staging smoke checks", 22, 118);
            appCtx.font = `400 15px ${VAPOR_FONT_FAMILY}`;
            appCtx.fillStyle = "#c4c4c0";
            appCtx.fillText(screen.status, 22, 158, IPHONE.width - 44);
          }
        },
      }),
    });
    ctx.restore();
    canvas.dataset.phoneScreen = !screen || imageReady ? "ready" : "fallback";
    onPaint?.();
  };

  paint();
  if (!image || image.complete) return noop;
  image.addEventListener("load", paint, { once: true });
  return () => image.removeEventListener("load", paint);
}

function drawNativeContent(ctx: CanvasRenderingContext2D, image: HTMLImageElement): void {
  const { width, height } = IPHONE;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  // Let Phonemock own the status bar and home indicator. Keep the native view's
  // background in those safe areas so the bars stay seamless on a presented sheet.
  const sampleX = Math.round(image.naturalWidth * 0.08);
  const scaleY = image.naturalHeight / height;
  ctx.drawImage(image, sampleX, 0, 1, 49 * scaleY, 0, 0, width, 49);
  ctx.drawImage(image, sampleX, (height - 16) * scaleY, 1, 16 * scaleY, 0, height - 16, width, 16);
}
