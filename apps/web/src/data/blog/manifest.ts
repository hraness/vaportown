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
    slug: "formal-verification-and-testing",
    title: "Formal verification and testing under a 40-second CI clock",
    dek: "How Vapor combines property tests, seeded simulation, TLA+, Lean 4, and Kani across eight repositories while keeping local Rust tests under five seconds.",
    category: "Verification & systems",
    publishedAt: "2026-12-06",
    readingMinutes: 14,
    indexable: true,
  },
  {
    slug: "rex-and-the-layer-above-the-harness",
    title: "Rex, PTY monitoring, and the layer above the outer harness",
    dek: "Three hundred agent wrappers shipped in 2026, yet every vendor CLI stops at one account per pane. Vapor pools subscriptions and rotates live sessions inside Rex or any PTY.",
    category: "Systems engineering",
    publishedAt: "2026-12-06",
    readingMinutes: 16,
    indexable: true,
  },
  {
    slug: "agent-browsers-and-vapor-browser",
    title: "Six agent browser architectures and shared WebKit profiles",
    dek: "Concurrent coding agents break Chrome profile locks, MCP token budgets, and cloud proxies. Vapor Browser shares isolated WebKit profiles at 200 to 800 tokens per step.",
    category: "Systems architecture",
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
