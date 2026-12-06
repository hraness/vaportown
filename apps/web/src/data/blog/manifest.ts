export interface BlogNavItem {
  readonly slug: string;
  readonly title: string;
  readonly dek: string;
  readonly category: string;
  readonly publishedAt: string;
  readonly readingMinutes: number;
  readonly indexable: boolean;
}

export const BLOG_NAV_ITEMS: readonly BlogNavItem[] = [
  {
    slug: "measuring-ai-subscription-subsidies",
    title: "How to measure your own AI coding subscription subsidy",
    dek: "Flat-rate AI plans can deliver thousands of dollars in API tokens behind opaque percentage bars. Vapor Trail prices local Claude, Codex, and Antigravity logs in cents.",
    category: "Token economics",
    publishedAt: "2026-12-06",
    readingMinutes: 14,
    indexable: true,
  },
  {
    slug: "formal-verification-and-testing",
    title: "How we verify seven agent commits an hour in 40 seconds of CI",
    dek: "At seven merges an hour across eight repositories, manual diff review misses race conditions. A five-layer funnel from types to TLA+ catches them in 40 seconds.",
    category: "Verification",
    publishedAt: "2026-12-06",
    readingMinutes: 14,
    indexable: true,
  },
  {
    slug: "rex-and-the-layer-above-the-harness",
    title: "Swapping rate-limited coding agents live in the same terminal pane",
    dek: "Terminals like Ghostty and Rex made agent status badges native, yet vendor CLIs stop at one login per pane. Vapor pools accounts and swaps stalled sessions in place.",
    category: "Systems",
    publishedAt: "2026-12-06",
    readingMinutes: 16,
    indexable: true,
  },
  {
    slug: "agent-browsers-and-vapor-browser",
    title: "Why Chrome breaks when three coding agents browse at once",
    dek: "Desktop Chrome exposes personal cookies or blocks concurrent agents behind a profile lock, while cloud browsers miss localhost. Vapor Browser shares WebKit profiles.",
    category: "Browser internals",
    publishedAt: "2026-12-06",
    readingMinutes: 16,
    indexable: true,
  },
];

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return end === value.length ? value : value.slice(0, end);
}

export function blogLlmsSection(origin: string): string {
  const base = trimTrailingSlashes(origin);
  const lines = ["## Engineering Blog", ""];
  for (const post of BLOG_NAV_ITEMS) {
    if (!post.indexable) continue;
    lines.push(`- [${post.title}](${base}/blog/${post.slug}.md): ${post.dek}`);
  }
  lines.push(`- [RSS feed](${base}/blog/rss.xml): Machine-readable feed of published Vapor engineering essays.`);
  return lines.join("\n") + "\n";
}

export function blogSitemapPaths(): readonly string[] {
  const paths: string[] = ["/blog", "/blog/rss.xml"];
  for (const post of BLOG_NAV_ITEMS) {
    if (!post.indexable) continue;
    paths.push(`/blog/${post.slug}`, `/blog/${post.slug}.md`);
  }
  return paths;
}
