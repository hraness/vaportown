import { type Ctx, fill, gradient, lettering, line, oval, rect, shape } from "./icon-drawing.js";
import { drawVaporMark } from "./vapor-mark.js";

type Artwork = (ctx: Ctx) => void;
const white = "#fff";
const paper = ["#ffffff", "#f6f7fa"];
const green = ["#70f487", "#08b936"];
const blue = ["#65d5ff", "#1183fb", "#0758da"];
const black = ["#252931", "#08090b"];
const pink = ["#ff728d", "#ff375e", "#e72450"];

function icon(label: string, background: string[], paint: Artwork) {
  return { label, background, paint };
}

function cloud(c: Ctx) {
  oval(c, 41, 26, 11, 11, gradient(c, ["#fff37b", "#ffc132"], 38, 15, 44, 38));
  fill(
    c,
    "M17 47C7 47 7 33 16 32C17 20 35 17 40 30C52 27 58 46 45 47Z",
    gradient(c, ["#fff", "#d7f2ff"], 25, 24, 26, 48),
  );
}

function lens(c: Ctx) {
  oval(c, 32, 34, 13, 13, "#747982");
  oval(c, 32, 34, 10.8, 10.8, "#22262b");
  oval(c, 32, 34, 8, 8, gradient(c, ["#53637d", "#131b24", "#475463"], 27, 27, 38, 41));
  oval(c, 29.5, 30, 2.5, 1.6, "#8ea6c5", -0.6);
}

function compassNeedle(c: Ctx) {
  fill(c, "M45 16L36 36L19 48L28 28Z", "#e84044");
  fill(c, "M45 16L36 36L28 28Z", "#ff6759");
  fill(c, "M19 48L28 28L36 36Z", "#fafcff");
  fill(c, "M19 48L32 32L36 36Z", "#b9d5e8");
}

function dial(c: Ctx, count: number, outer: number, major: number, color: string) {
  c.save();
  c.translate(32, 32);
  for (let n = 0; n < count; n++) {
    const length = n % major === 0 ? 4.2 : 2.2;
    line(c, `M0 ${-outer}v${length}`, color, n % major === 0 ? 1.2 : 0.65);
    c.rotate(2 * Math.PI / count);
  }
  c.restore();
}

function gear(c: Ctx, count: number, radius: number, inner: number, ink: string) {
  c.save();
  c.translate(32, 32);
  for (let n = 0; n < count; n++) {
    fill(c, `M-1.8 ${-inner}l-.6 ${inner - radius}h4.8l-.6 ${radius - inner}Z`, ink);
    c.rotate(2 * Math.PI / count);
  }
  c.restore();
}

function ring(c: Ctx, r: number, ink: string, width: number) {
  c.beginPath();
  c.arc(32, 32, r, 0, 2 * Math.PI);
  c.lineWidth = width;
  c.strokeStyle = ink;
  c.stroke();
}

// Each illustration has its own silhouette and palette. The shared tile applies only the
// continuous-corner clipping and a subtle edge light.
export const APP_ICONS = {
  facetime: icon("FaceTime", green, (c) => {
    rect(c, 10, 19, 30, 26, 7.2, white);
    fill(c, "M42 26L52 20Q54 19 54 22V42Q54 45 52 44L42 38Z", white);
  }),
  calendar: icon("Calendar", paper, (c) => {
    lettering(c, "FRI", 32, 16, "650 10px", "#e83440");
    lettering(c, "4", 32, 53, "300 43px", "#202125");
  }),
  photos: icon("Photos", paper, (c) => {
    const petals = ["#ffb020", "#fbd326", "#9ccc3c", "#30ad79", "#37aadd", "#6d73cf", "#c76bb5", "#ef5266"];
    c.save();
    c.translate(32, 32);
    c.globalAlpha = 0.88;
    for (const color of petals) {
      oval(c, 0, -12, 7.8, 13, color);
      c.rotate(Math.PI / 4);
    }
    c.restore();
  }),
  camera: icon("Camera", ["#f7f8fa", "#b3bac2"], (c) => {
    fill(c, "M12 19H22L25 15H39L42 19H51Q55 19 55 24V44Q55 49 50 49H14Q9 49 9 44V24Q9 19 12 19Z", "#34383d");
    lens(c);
    oval(c, 47.5, 24, 2.2, 2.2, "#ffe79d");
  }),
  mail: icon("Mail", ["#1678fa", "#48c9ff"], (c) => {
    rect(c, 8, 17, 48, 32, 4, white);
    line(c, "M9.5 20L29 35Q32 38 35 35L54.5 20M10 47L23 34M54 47L41 34", "#4ea9f4", 1.8);
  }),
  clock: icon("Clock", black, (c) => {
    oval(c, 32, 32, 28.6, 28.6, "#fffefa");
    for (let n = 1; n <= 12; n++) {
      const a = n * Math.PI / 6;
      lettering(c, String(n), 32 + 22 * Math.sin(a), 35.4 - 22 * Math.cos(a), "600 8.4px", "#17181b");
    }
    line(c, "M32 32L18.5 28.5M32 32L16 40.5", "#18181a", 2.8);
    line(c, "M32 11V36", "#ff892d", 0.9);
    oval(c, 32, 32, 1.8, 1.8, "#fd9235");
  }),
  maps: icon("Maps", ["#bee3a6", "#b6d9ec"], (c) => {
    fill(c, "M0 32L20 27L43 49L37 64H0Z", "#e3ead6");
    fill(c, "M45 0L64 0V64H45Q48 48 53 39Q60 24 45 0Z", "#87d8f4");
    line(c, "M-5 25L23 21L40 -5M10 68Q21 49 27 36", "#fffdf6", 7);
    line(c, "M-5 52Q19 39 25 31T63 2", "#fcfcf5", 9);
    line(c, "M-5 52Q19 39 25 31T63 2", "#f3c457", 4.2);
    line(c, "M-6 9Q25 18 43 49L53 69", "#fff", 12);
    line(c, "M-6 9Q25 18 43 49L53 69", "#8da1b1", 3.5);
    oval(c, 31, 31, 12, 12, white);
    oval(c, 31, 31, 9.5, 9.5, "#2588fc");
    fill(c, "M31 23L37 38L31 34L25 38Z", white);
  }),
  weather: icon("Weather", ["#1460c7", "#39b4f3"], cloud),
  reminders: icon("Reminders", paper, (c) => {
    ["#f05454", "#3684f4", "#f2ae28"].forEach((paint, n) => {
      const y = 16 + n * 16;
      oval(c, 14, y, 5.1, 5.1, paint);
      oval(c, 14, y, 3.9, 3.9, white);
      oval(c, 14, y, 3, 3, paint);
      rect(c, 25, y - 0.7, 34, 1.4, 0.7, "#c6c7cb");
    });
  }),
  notes: icon("Notes", paper, (c) => {
    rect(c, 0, 0, 64, 19, 0, gradient(c, ["#fff176", "#fbc62f"], 0, 0, 0, 20));
    for (const y of [25, 35, 45, 55]) rect(c, 0, y, 64, 1, 0, "#d7d8dd");
    for (let x = 0; x < 64; x += 3) rect(c, x, 16, 1.5, 1, 0, "#cda64b");
  }),
  "app-store": icon("App Store", blue, (c) => {
    line(c, "M27 14L49 51M38 14L16 51M12 40H29M39 40H52", white, 5.6);
  }),
  books: icon("Books", ["#ffd251", "#ff7913"], (c) => {
    fill(
      c,
      "M31 48C25 41 14 41 8 43V18C16 15 25 16 31 21ZM33 48C39 41 50 41 56 43V18C48 15 39 16 33 21Z",
      white,
    );
  }),
  settings: icon("Settings", ["#ebeced", "#9599a0"], (c) => {
    oval(c, 32, 32, 27, 27, "#555963");
    ring(c, 25, "#d6d8dd", 1.8);
    gear(c, 24, 23.5, 18, "#c4c7ce");
    ring(c, 17.8, "#c4c7ce", 3);
    gear(c, 15, 14.6, 11, "#9ea2ac");
    ring(c, 10, "#c8cbd2", 3.6);
    oval(c, 32, 32, 6.8, 6.8, "#50545b");
  }),
  vapor: icon("Vapor", ["#35373a", "#18191a", "#0c0c0d"], drawVaporMark),
  health: icon("Health", paper, (c) => {
    fill(
      c,
      "M43 33C40 30 29 24 29 17C29 9 38 7 43 14C48 7 57 9 57 17C57 24 47 30 43 33Z",
      gradient(c, ["#ff7b7b", "#e72a43"], 33, 11, 45, 35),
    );
  }),
  wallet: icon("Wallet", black, (c) => {
    rect(c, 8, 14, 48, 38, 6, "#858381");
    for (const [i, ink] of ["#4eb2ce", "#f4b154", "#79b38d", "#e77957"].entries()) {
      rect(c, 11, 17 + 4 * i, 42, 14, 3, ink);
    }
    fill(c, "M8 32H22Q25 37 32 37Q39 37 42 32H56V47Q56 52 51 52H13Q8 52 8 47Z", "#3e4345");
    line(c, "M10 33H22Q25 38 32 38Q39 38 42 33H54", "#686a67", 1.4);
  }),
  phone: icon("Phone", green, (c) => {
    fill(
      c,
      "M17 10Q12 11 11 18C10 33 31 54 46 54Q52 54 55 47Q56 45 53 43L43 37Q41 36 39 38L35 42C28 39 23 33 20 27L24 23Q26 21 24 18L20 11Q19 9 17 10Z",
      white,
    );
  }),
  safari: icon("Safari", paper, (c) => {
    oval(c, 32, 32, 26.8, 26.8, gradient(c, ["#44d8ef", "#168df7", "#245bd4"], 11, 9, 53, 55));
    dial(c, 60, 24.3, 5, "#fff");
    compassNeedle(c);
  }),
  messages: icon("Messages", green, (c) => {
    fill(
      c,
      "M32 11C45 11 55 19 55 30C55 41 45 50 32 50Q26 50 22 48Q17 53 11 53Q16 48 16 44C2 32 9 11 32 11Z",
      white,
    );
  }),
  music: icon("Music", pink, (c) => {
    fill(c, "M25 18L48 13V43C48 51 34 54 34 47Q34 42 44 41V23L29 26V47C29 55 15 57 15 50Q15 45 25 44Z", white);
  }),
  files: icon("Files", paper, (c) => {
    fill(c, "M9 20Q9 16 14 16H25L30 20H50Q55 20 55 25V45H9Z", "#178cdf");
    rect(c, 9, 24, 46, 25, 4, gradient(c, ["#5bd7ff", "#158deb"], 0, 24, 0, 49));
  }),
  "find-my": icon("Find My", paper, (c) => {
    oval(c, 32, 32, 26, 26, "#48c96e");
    fill(c, "M32 32L48 11A26 26 0 0 1 57.8 34Z", "#99eaa3");
    for (const r of [9, 18, 25]) ring(c, r, "#f4fff780", 1.8);
    oval(c, 32, 32, 5.2, 5.2, white);
    oval(c, 32, 32, 3.7, 3.7, "#2e9dfa");
  }),
  shortcuts: icon("Shortcuts", ["#242c4f", "#101525"], (c) => {
    for (const [i, colors] of [["#3ee2d2", "#0075c8"], ["#ff466c", "#a035ae"]].entries()) {
      c.save();
      c.translate(0, i === 0 ? 8 : -5);
      fill(
        c,
        "M9 29L28 17Q32 14 36 17L55 29Q59 32 55 35L36 47Q32 50 28 47L9 35Q5 32 9 29Z",
        gradient(c, colors),
      );
      c.restore();
    }
  }),
  contacts: icon("Contacts", ["#e5e2db", "#c6c4bb"], (c) => {
    ["#db6f68", "#dca644", "#4ca8cc", "#8296c7"].forEach((v, i) => rect(c, 58, 8 + 12 * i, 6, 10, 1.2, v));
    oval(c, 30, 23, 10, 11, "#93948e");
    fill(c, "M11 50Q12 34 30 34Q48 34 49 50Z", "#93948e");
  }),
  home: icon("Home", paper, (c) => {
    fill(c, "M5 30L29 9Q32 6 35 9L59 30L54 35L51 32V53H13V32L10 35Z", gradient(c, ["#ffda25", "#f79016"]));
    fill(c, "M22 33L32 24L42 33V46H35V37H29V46H22Z", "#ffcb39");
  }),
  fitness: icon("Fitness", black, (c) => {
    c.save();
    c.translate(32, 32);
    c.rotate(-Math.PI / 2);
    for (
      const [i, colors] of [["#562538", "#ff3a70"], ["#34421b", "#b1f63d"], ["#17434b", "#38e6e4"]].entries()
    ) {
      const r = 22 - 7 * i;
      c.lineWidth = 5.7;
      c.beginPath();
      c.arc(0, 0, r, 0, 2 * Math.PI);
      c.strokeStyle = colors[0]!;
      c.stroke();
      c.beginPath();
      c.arc(0, 0, r, 0, (1.77 - i * 0.21) * Math.PI);
      c.strokeStyle = colors[1]!;
      c.stroke();
    }
    c.restore();
  }),
  podcasts: icon("Podcasts", ["#db84fc", "#8a30d2"], (c) => {
    line(c, "M22 51C1 40 10 11 32 11S63 40 42 51M24 42C10 33 18 19 32 19S54 33 40 42", white, 3.8);
    oval(c, 32, 28, 5.3, 5.3, white);
    fill(c, "M25 39Q25 34 32 34Q39 34 39 39L36 52Q35 55 32 55Q29 55 28 52Z", white);
  }),
  tv: icon("TV", black, (c) => {
    fill(
      c,
      "M23 20Q24 13 30 12Q31 18 23 20ZM30 25C25 19 23 23 21 23C17 20 11 21 10 29C9 36 16 46 20 44Q22 42 24 44Q28 46 31 38C25 35 25 29 30 25Z",
      white,
    );
    lettering(c, "tv", 44, 44, "650 29px");
  }),
  news: icon("News", paper, (c) => {
    fill(
      c,
      "M11 15L22 22V49H11ZM22 12L53 39V52L22 25ZM42 15H53V35L42 26Z",
      gradient(c, ["#ff7069", "#e62748"]),
    );
  }),
  stocks: icon("Stocks", black, (c) => {
    for (const x of [15, 32, 49]) rect(c, x, 0, 0.8, 64, 0, "#444b54");
    line(c, "M-2 43L7 36L14 39L20 29L28 33L35 22L41 30L48 19L57 25L66 18", white, 1.8);
    line(c, "M35 18V64", "#56a9ff", 1);
    oval(c, 35, 22, 3.2, 3.2, "#58b1ff");
  }),
  freeform: icon("Freeform", paper, (c) => {
    for (const x of [10, 20, 30, 40, 50]) {
      for (const y of [10, 20, 30, 40, 50]) oval(c, x, y, 0.7, 0.7, "#c3c8d4");
    }
    rect(c, 11, 14, 23, 17, 2, "#ffa844");
    oval(c, 43, 39, 12, 12, "#77caff");
    line(c, "M12 44Q22 27 19 41T29 41Q34 35 33 43", "#733fd5", 2.8);
  }),
  journal: icon("Journal", ["#fb9bbe", "#b35ae9", "#6744b7"], (c) => {
    fill(c, "M10 38Q25 31 51 13Q48 25 16 42Z", "#ffe7ef");
    fill(c, "M13 45Q32 37 54 20Q49 33 19 48Z", "#ffd2ee");
    fill(c, "M21 50Q39 43 54 33Q47 44 27 52Z", "#fff3fb");
  }),
  tips: icon("Tips", ["#fff06d", "#f8b510"], (c) => {
    line(c, "M25 41Q25 37 21 32C10 15 34 6 43 19Q48 26 41 33Q37 37 37 41ZM26 45H36M29 49H34", white, 3);
  }),
  watch: icon("Watch", black, (c) => {
    fill(c, "M24 6H40L42 19H22ZM22 45H42L40 58H24Z", "#dee1e5");
    rect(c, 16, 15, 32, 34, 8, "#f1f1f2");
    rect(c, 19, 18, 26, 28, 6, "#17191b");
    rect(c, 48, 21, 3, 8, 1.5, "#c8c9cb");
  }),
  translate: icon("Translate", black, (c) => {
    rect(c, 8, 26, 29, 26, 5, "#298bf5");
    rect(c, 28, 11, 29, 27, 5, "#f5f8fc");
    lettering(c, "A", 22.5, 46, "600 19px");
    line(c, "M36 21H49M42.5 17V21M38 23Q40 29 48 32M47 21Q45 29 36 32", "#26292d", 1.8);
  }),
  passwords: icon("Passwords", paper, (c) => {
    for (const [i, ink] of ["#e2ac32", "#4fc0a9", "#3c69cb"].entries()) {
      c.save();
      c.translate(27 + i * 4, 32);
      c.rotate((i - 1) * 0.5 + 0.6);
      oval(c, 0, -10, 7.2, 8, ink);
      oval(c, 0, -11, 3.8, 4.5, "#fff");
      fill(c, "M-2.5 -5H2.5V10H6V14H2.5V18H-2.5Z", ink);
      c.restore();
    }
  }),
  calculator: icon("Calculator", ["#58595b", "#25272a"], (c) => {
    rect(c, 12, 9, 40, 12, 3, "#929395");
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        oval(c, 15.5 + col * 11, 29 + row * 10, 4, 4, col === 3 ? "#ff9c27" : "#d2d3d5");
      }
    }
  }),
  "voice-memos": icon("Voice Memos", black, (c) => {
    line(c, "M4 32H60", "#55595f", 1);
    [4, 8, 6, 18, 28, 12, 22, 42, 21, 9, 32, 17, 7, 11, 4].forEach((height, i) => {
      rect(c, 6 + i * 3.6, 32 - height / 2, 2.3, height, 1.1, i >= 7 ? "#fb4949" : white);
    });
  }),
  compass: icon("Compass", black, (c) => {
    dial(c, 72, 26.4, 6, white);
    for (const [label, x, y] of [["N", 32, 18], ["E", 49, 35], ["S", 32, 51], ["W", 15, 35]] as const) {
      lettering(c, label, x, y, "600 7px");
    }
    line(c, "M24 32H40M32 24V40", "#fff", 1.2);
    fill(c, "M32 4L35 10H29Z", "#ff554c");
  }),
  measure: icon("Measure", black, (c) => {
    line(c, "M12 49L49 12", "#fff", 2);
    for (let i = 0; i < 9; i++) {
      line(c, `M${14 + i * 4} ${47 - i * 4}l${i % 2 ? 3 : 6} ${i % 2 ? 3 : 6}`, "#fff", 1.3);
    }
    for (const [x, y] of [[12, 49], [49, 12]] as const) {
      oval(c, x, y, 4, 4, "#f8c33e");
      oval(c, x, y, 2, 2, "#27292a");
    }
  }),
  magnifier: icon("Magnifier", black, (c) => {
    line(c, "M38 38L51 51", "#d5e4ed", 5);
    oval(c, 26.5, 26.5, 15, 15, gradient(c, ["#c6ebfc", "#6891ad"]));
    oval(c, 26.5, 26.5, 12.5, 12.5, "#1c2734");
    line(c, "M20 25Q20 19 26 19", "#486678", 1.8);
  }),
  "itunes-store": icon("iTunes Store", ["#ed6fdf", "#be32bd", "#9651dd"], (c) => {
    fill(c, "M32 9L38 24L55 25L42 36L46 53L32 44L18 53L22 36L9 25L26 24Z", white);
  }),
  games: icon("Games", ["#ff877e", "#fa4a5a", "#ed324b"], (c) => {
    fill(c, "M11 28Q13 20 21 20H43Q51 20 53 28L56 41Q57 49 51 48L39 40H25L13 48Q7 49 8 42Z", white);
    line(c, "M17 30H27M22 25V35", "#f25462", 3);
    oval(c, 43, 28, 2, 2, "#f25462");
    oval(c, 48, 33, 2, 2, "#f25462");
  }),
  preview: icon("Preview", ["#92dbef", "#3899cf"], (c) => {
    c.save();
    c.rotate(-0.1);
    rect(c, 6, 18, 40, 37, 2, "#e8f4f9");
    rect(c, 9, 21, 34, 27, 1, "#78bfe5");
    fill(c, "M9 47L21 29L30 40L35 34L43 47Z", "#4689a1");
    c.restore();
    line(c, "M37 35L51 49", "#42495a", 4.5);
    oval(c, 32, 29, 10, 10, "#e8f5fa");
    oval(c, 32, 29, 8, 8, "#90c8e0");
  }),
  playground: icon("Image Playground", ["#d9f6ff", "#cfccfa", "#e2afdf"], (c) => {
    oval(c, 32, 32, 23, 23, gradient(c, ["#6bc7ee", "#9785dd", "#f4bdc2"]));
    fill(c, "M12 40L25 24L35 36L41 28L52 41Q46 55 31 55Q19 54 12 40Z", "#faf0fa");
    oval(c, 40, 22, 4, 4, "#fff9de");
  }),
  pages: icon("Pages", ["#ffbc36", "#ff7a09"], (c) => {
    fill(c, "M14 44L18 34L41 11L49 19L26 42ZM13 47L23 44L14 52Z", white);
    line(c, "M31 49H52", "#fff", 2);
  }),
  numbers: icon("Numbers", ["#80e981", "#15b53b"], (c) => {
    [[12, 35, 8, 15], [23, 24, 8, 26], [34, 29, 8, 21], [45, 14, 8, 36]].forEach(([x, y, w, h]) =>
      rect(c, x!, y!, w!, h!, 2, white)
    );
    line(c, "M10 53H55", "#fff", 1.2);
  }),
  keynote: icon("Keynote", ["#75d5ff", "#1279e9"], (c) => {
    rect(c, 13, 13, 38, 26, 2, white);
    line(c, "M32 39V49M23 52L32 48L41 52", white, 3);
    line(c, "M19 32L26 25L32 28L42 19", "#53a9ee", 2);
  }),
  imovie: icon("iMovie", ["#a978f2", "#6b3ab5"], (c) => {
    fill(c, "M32 5L39 23L59 24L44 37L49 56L32 46L15 56L20 37L5 24L25 23Z", white);
    rect(c, 23, 26, 13, 12, 2, "#8e65ce");
    fill(c, "M36 30L42 27V37L36 34Z", "#8e65ce");
  }),
  garageband: icon("GarageBand", ["#ffb233", "#ee5c24", "#bd343d"], (c) => {
    fill(
      c,
      "M15 36Q9 40 12 47Q16 55 25 51Q30 49 32 43Q38 40 34 35L47 21L50 21L54 13L50 10L43 16L44 19L30 32Q22 27 21 34Q20 36 15 36Z",
      white,
    );
    oval(c, 26, 39, 3, 3, "#e16f30");
  }),
} as const;

export type AppIconId = keyof typeof APP_ICONS;

const tile =
  "M32 0C48 0 55 0 60 6S64 19 64 32S64 53 59 59S46 64 32 64S11 64 5 58S0 46 0 32S0 11 5 6S17 0 32 0Z";

export function drawAppIcon(
  ctx: Ctx,
  id: AppIconId,
  x: number,
  y: number,
  size: number,
  options: { mask?: boolean } = {},
): void {
  const artwork = APP_ICONS[id];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 64, size / 64);
  if (options.mask !== false) ctx.clip(shape(tile));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.fillStyle = gradient(ctx, artwork.background);
  ctx.fillRect(0, 0, 64, 64);
  artwork.paint(ctx);
  if (options.mask !== false) line(ctx, tile, "#ffffff32", 1.2);
  ctx.restore();
}
