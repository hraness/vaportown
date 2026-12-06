/**
 * Vapor Studio Icon Library catalog.
 *
 * Each Vapor app icon finish has a compact two-word slug (used in filenames and
 * app-icon switcher settings), a poetic display name, and three candidate renders
 * (`a`, `b`, `c`) stored in `apps/web/public/studio-icons/`.
 */

export type CandidateLetter = "a" | "b" | "c";

export interface VaporIconStyleEntry {
  readonly slug: string;
  readonly name: string;
  readonly technique: string;
  readonly promptBrief: string;
  readonly surface: "dark" | "light";
  readonly candidates: readonly {
    readonly id: CandidateLetter;
    readonly label: string;
    readonly src: string;
    readonly note: string;
  }[];
}

export const VAPOR_ICON_STYLES: readonly VaporIconStyleEntry[] = [
  {
    slug: "liquid-chrome",
    name: "Liquid Chrome",
    technique: "Silver raised chrome, rounded, on black",
    promptBrief:
      "Polished liquid silver chrome 3-wisp Euler spiral with rounded pillowed 3D bevels raised over satin obsidian black.",
    surface: "dark",
    candidates: [
      { id: "a", label: "a", src: "/studio-icons/liquid-chrome-a.webp", note: "Mirror chrome · crisp rim" },
      { id: "b", label: "b", src: "/studio-icons/liquid-chrome-b.webp", note: "Sculpted mercury dome" },
      { id: "c", label: "c", src: "/studio-icons/liquid-chrome-c.webp", note: "High-contrast dark chrome" },
    ],
  },
  {
    slug: "vellum-scribe",
    name: "Vellum Scribe",
    technique: "Engraved medieval manuscript on parchment",
    promptBrief:
      "Iron-gall engraved medieval manuscript woodcut and copperplate burin wisps pressed into warm antique calfskin vellum parchment.",
    surface: "light",
    candidates: [
      { id: "a", label: "a", src: "/studio-icons/vellum-scribe-a.webp", note: "Crosshatched iron-gall" },
      { id: "b", label: "b", src: "/studio-icons/vellum-scribe-b.webp", note: "Woodcut · gold glint" },
      { id: "c", label: "c", src: "/studio-icons/vellum-scribe-c.webp", note: "Copperplate blind deboss" },
    ],
  },
  {
    slug: "vesper-glass",
    name: "Vesper Glass",
    technique: "Stained glass on stone wall",
    promptBrief:
      "Luminous leaded cathedral stained-glass wisps inset into a carved dark Gothic limestone wall, backlit by warm late-day sun.",
    surface: "dark",
    candidates: [
      { id: "a", label: "a", src: "/studio-icons/vesper-glass-a.webp", note: "Amber & cobalt lancet" },
      { id: "b", label: "b", src: "/studio-icons/vesper-glass-b.webp", note: "Alabaster sea-glass" },
      { id: "c", label: "c", src: "/studio-icons/vesper-glass-c.webp", note: "Sapphire & ruby rose" },
    ],
  },
  {
    slug: "morning-canopy",
    name: "Morning Canopy",
    technique: "Dappled light through leaves in window on cream wall",
    promptBrief:
      "Sunlit cream plaster studio wall washed in dappled morning window light through botanical leaves, framing the 3 Vapor wisps.",
    surface: "light",
    candidates: [
      { id: "a", label: "a", src: "/studio-icons/morning-canopy-a.webp", note: "Sculpted shadow relief" },
      { id: "b", label: "b", src: "/studio-icons/morning-canopy-b.webp", note: "Olive-leaf golden hour" },
      { id: "c", label: "c", src: "/studio-icons/morning-canopy-c.webp", note: "Embossed plaster & mullion" },
    ],
  },
  {
    slug: "silver-nacre",
    name: "Silver Nacre",
    technique: "Mother of pearl inlaid in silver",
    promptBrief:
      "Iridescent mother-of-pearl (nacre) flush-inlaid into satin-brushed sterling silver with fine hand-chased edges.",
    surface: "light",
    candidates: [
      { id: "a", label: "a", src: "/studio-icons/silver-nacre-a.webp", note: "Pastel white nacre" },
      { id: "b", label: "b", src: "/studio-icons/silver-nacre-b.webp", note: "Dark-patinated sterling" },
      { id: "c", label: "c", src: "/studio-icons/silver-nacre-c.webp", note: "Raden ivory luster" },
    ],
  },
  {
    slug: "black-brilliant",
    name: "Black Brilliant",
    technique: "Diamond on black",
    promptBrief:
      "Precision-cut faceted white diamond sculpting the 3 Vapor wisps with crisp optical refractions on velvet obsidian black.",
    surface: "dark",
    candidates: [
      { id: "a", label: "a", src: "/studio-icons/black-brilliant-a.webp", note: "Brilliant-cut spectral fire" },
      { id: "b", label: "b", src: "/studio-icons/black-brilliant-b.webp", note: "Baguette icy facets" },
      { id: "c", label: "c", src: "/studio-icons/black-brilliant-c.webp", note: "Horology macro crystal" },
    ],
  },
] as const;
