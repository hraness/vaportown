import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);

const blogDir = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(blogDir, "..");
const publicBlogDir = path.join(webRoot, "public", "blog");
const publicDocsDir = path.join(webRoot, "public", "docs");
const distClientDir = path.join(webRoot, "dist", "client");
const CANONICAL_ORIGIN = "https://vapor.town";

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeHtmlAttr(value) {
  return escapeXml(value);
}

async function loadBlogBundle() {
  const entry = path.join(webRoot, "src", "data", "blog", "build-entry.ts");
  const bundled = await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    jsx: "automatic",
    external: ["react", "react-dom", "react/jsx-runtime", "@tanstack/react-router", "shiki", "marked"],
  });
  const mod = { exports: {} };
  const fn = new Function("module", "exports", "require", bundled.outputFiles[0].text);
  fn(mod, mod.exports, require);
  return mod.exports;
}

function formatPostMarkdown(post) {
  const header = [
    `# ${post.title}`,
    "",
    `> ${post.dek}`,
    "",
    `- **Category:** ${post.category}`,
    `- **Published:** ${post.publishedAt}`,
    `- **Reading time:** ${post.readingMinutes} min`,
    `- **Canonical URL:** ${CANONICAL_ORIGIN}/blog/${post.slug}`,
    `- **Provenance:** Drafted with AI from the source code and reviewed by ${post.review.reviewer} (${post.review.reviewerType}). Sources verified ${post.review.sourceCheckedAt}.`,
    "",
    "---",
    "",
  ].join("\n");
  return `${header}${post.markdownBody.trim()}\n`;
}

function formatRssXml(posts) {
  const indexable = posts.filter((p) => p.indexable);
  const items = indexable
    .map((post) => {
      const pubDate = new Date(`${post.publishedAt}T12:00:00Z`).toUTCString();
      const url = `${CANONICAL_ORIGIN}/blog/${post.slug}`;
      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <category>${escapeXml(post.category)}</category>`,
        `      <description>${escapeXml(post.dek)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    "    <title>Vapor Engineering Blog</title>",
    `    <link>${CANONICAL_ORIGIN}/blog</link>`,
    "    <description>Deep dives on formal verification, live terminal handoffs, isolated agent browsers, and token economics, linked to shipped Rust, Swift, and TypeScript.</description>",
    "    <language>en-us</language>",
    `    <atom:link href="${CANONICAL_ORIGIN}/blog/rss.xml" rel="self" type="application/rss+xml" />`,
    items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

function injectHeadMetadata(baseHtml, meta) {
  let html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeXml(meta.title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    );

  const extraTags = [
    `    <link rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    `    <link rel="alternate" type="application/rss+xml" title="Vapor Engineering Blog" href="/blog/rss.xml" />`,
    ...(meta.markdownHref
      ? [
          `    <link rel="alternate" type="text/markdown" title="${escapeHtmlAttr(meta.title)} (Markdown)" href="${escapeHtmlAttr(meta.markdownHref)}" />`,
        ]
      : []),
    `    <meta property="og:site_name" content="Vapor" />`,
    `    <meta property="og:type" content="${escapeHtmlAttr(meta.ogType)}" />`,
    `    <meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `    <meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `    <meta property="og:url" content="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
  ];
  if (meta.noindex) {
    extraTags.push('    <meta name="robots" content="noindex" />');
  }

  html = html.replace("</head>", `${extraTags.join("\n")}\n  </head>`);
  return html;
}

let cachedPosts = null;

export async function prepareBlog() {
  const {
    BLOG_POSTS,
    BLOG_NAV_ITEMS,
    DOC_NAV_ITEMS,
    DOC_PAGES,
    SITE_META,
    blogLlmsSection,
    musicLlmsSection,
    renderDocMarkdown,
    renderLlmsTxt,
  } = await loadBlogBundle();

  if (BLOG_NAV_ITEMS.length !== BLOG_POSTS.length) {
    throw new Error(
      `BLOG_NAV_ITEMS (${BLOG_NAV_ITEMS.length}) out of sync with BLOG_POSTS (${BLOG_POSTS.length})`,
    );
  }
  for (let i = 0; i < BLOG_POSTS.length; i++) {
    const post = BLOG_POSTS[i];
    const nav = BLOG_NAV_ITEMS[i];
    for (const key of ["slug", "title", "dek", "category", "publishedAt", "readingMinutes", "indexable"]) {
      if (post[key] !== nav[key]) {
        throw new Error(
          `Blog manifest mismatch on "${post.slug}" field "${key}": "${nav[key]}" !== "${post[key]}"`,
        );
      }
    }
  }

  cachedPosts = BLOG_POSTS;
  await rm(publicBlogDir, { recursive: true, force: true });
  await mkdir(publicBlogDir, { recursive: true });

  for (const post of BLOG_POSTS) {
    await writeFile(
      path.join(publicBlogDir, `${post.slug}.md`),
      formatPostMarkdown(post),
      "utf8",
    );
  }
  await writeFile(path.join(publicBlogDir, "rss.xml"), formatRssXml(BLOG_POSTS), "utf8");

  await rm(publicDocsDir, { recursive: true, force: true });
  await mkdir(publicDocsDir, { recursive: true });
  for (const doc of DOC_PAGES) {
    await writeFile(
      path.join(publicDocsDir, `${doc.slug}.md`),
      renderDocMarkdown(doc, SITE_META),
      "utf8",
    );
  }
  const llmsBody =
    renderLlmsTxt(DOC_NAV_ITEMS, SITE_META) +
    "\n" +
    blogLlmsSection(SITE_META.url) +
    "\n" +
    musicLlmsSection(SITE_META.url);
  await writeFile(path.join(webRoot, "public", "llms.txt"), llmsBody, "utf8");
}

export function emitStaticBlogHtmlPlugin() {
  return {
    name: "vaportown:static-blog-html",
    apply: "build",
    async closeBundle() {
      const indexHtmlPath = path.join(distClientDir, "index.html");
      if (!existsSync(indexHtmlPath)) return;
      const posts = cachedPosts ?? (await loadBlogBundle()).BLOG_POSTS;
      const baseHtml = await readFile(indexHtmlPath, "utf8");

      const blogIndexDir = path.join(distClientDir, "blog");
      await mkdir(blogIndexDir, { recursive: true });
      await writeFile(
        path.join(blogIndexDir, "index.html"),
        injectHeadMetadata(baseHtml, {
          title: "Engineering Blog · Vapor",
          description:
            "Deep dives on formal verification, live terminal handoffs, isolated agent browsers, and token economics, linked to shipped Rust, Swift, and TypeScript.",
          canonicalUrl: `${CANONICAL_ORIGIN}/blog`,
          ogType: "website",
          noindex: false,
        }),
        "utf8",
      );

      for (const post of posts) {
        const postDir = path.join(blogIndexDir, post.slug);
        await mkdir(postDir, { recursive: true });
        await writeFile(
          path.join(postDir, "index.html"),
          injectHeadMetadata(baseHtml, {
            title: `${post.title} · Vapor`,
            description: post.dek,
            canonicalUrl: `${CANONICAL_ORIGIN}/blog/${post.slug}`,
            markdownHref: `/blog/${post.slug}.md`,
            ogType: "article",
            noindex: !post.indexable,
          }),
          "utf8",
        );
      }
    },
  };
}
