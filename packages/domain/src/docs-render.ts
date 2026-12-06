import type { DocPage, SiteMeta } from "@vaportown/contracts";

const DOC_GROUP_ORDER: readonly DocPage["group"][] = [
  "Overview",
  "Architecture",
  "Verification",
  "Operations",
];

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return end === value.length ? value : value.slice(0, end);
}

function joinUrl(baseUrl: string, path: string): string {
  const normalizedBase = trimTrailingSlashes(baseUrl);
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeMarkdownCell(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

export function renderDocMarkdown(page: DocPage, site: SiteMeta): string {
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- Site: ${site.name} (${site.url})`,
    `- Canonical: ${joinUrl(site.url, page.path)}`,
    `- Markdown: ${joinUrl(site.url, page.mdPath)}`,
    `- Section: ${page.group}`,
    "",
  ];

  for (const section of page.sections) {
    lines.push(`## ${section.heading}`, "");

    for (const paragraph of section.paragraphs) {
      lines.push(paragraph, "");
    }

    if (section.markdown !== undefined && section.markdown.trim().length > 0) {
      lines.push(section.markdown.trim(), "");
    }

    if (section.bullets !== undefined && section.bullets.length > 0) {
      for (const bullet of section.bullets) {
        lines.push(`- ${bullet}`);
      }
      lines.push("");
    }

    if (section.table !== undefined && section.table.headers.length > 0) {
      const headers = section.table.headers.map(escapeMarkdownCell);
      lines.push(`| ${headers.join(" | ")} |`);
      lines.push(`| ${headers.map(() => "---").join(" | ")} |`);
      for (const row of section.table.rows) {
        lines.push(`| ${row.map(escapeMarkdownCell).join(" | ")} |`);
      }
      lines.push("");
    }

    if (section.diagram !== undefined && section.diagram.chart.trim().length > 0) {
      lines.push(`\`\`\`vapor-diagram ${section.diagram.title}`, section.diagram.chart.trim(), "```", "");
    }

    if (section.codeBlocks !== undefined && section.codeBlocks.length > 0) {
      for (const block of section.codeBlocks) {
        const info = block.title ? `${block.lang} ${block.title}` : block.lang;
        lines.push(`\`\`\`${info}`, block.code.replace(/\n$/, ""), "```", "");
      }
    }

    if (section.terminal !== undefined && section.terminal.commands.length > 0) {
      lines.push("```sh");
      if (section.terminal.title.trim().length > 0) {
        lines.push(`# ${section.terminal.title}`);
      }
      for (const cmd of section.terminal.commands) {
        lines.push(cmd);
      }
      lines.push("```", "");
    }

    if (section.callout !== undefined && section.callout.trim().length > 0) {
      lines.push(`> **Note:** ${section.callout}`, "");
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export type DocNavSummary = Pick<
  DocPage,
  "group" | "title" | "path" | "mdPath" | "description"
>;

export function renderLlmsTxt(pages: readonly DocNavSummary[], site: SiteMeta): string {
  const lines: string[] = [
    `# ${site.name}`,
    "",
    `> ${site.tagline}`,
    "",
    site.description,
    "",
    `- Website: ${site.url}`,
    `- Repository: ${site.repoUrl}`,
    `- License: ${site.licenseLabel}`,
    "",
  ];

  for (const group of DOC_GROUP_ORDER) {
    const groupPages = pages.filter((p) => p.group === group);
    if (groupPages.length === 0) {
      continue;
    }
    lines.push(`## ${group}`, "");
    for (const page of groupPages) {
      lines.push(`- [${page.title}](${joinUrl(site.url, page.mdPath)}): ${page.description}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function renderSitemapXml(
  pages: readonly Pick<DocPage, "path" | "mdPath">[],
  site: SiteMeta,
  extraPaths: readonly string[] = [],
): string {
  const seen = new Set<string>();
  const urls: string[] = [];

  const addPath = (path: string): void => {
    const fullUrl = joinUrl(site.url, path);
    if (!seen.has(fullUrl)) {
      seen.add(fullUrl);
      urls.push(fullUrl);
    }
  };

  for (const extra of extraPaths) {
    addPath(extra);
  }
  for (const page of pages) {
    addPath(page.path);
    addPath(page.mdPath);
  }

  const entries = urls.map((url) => `  <url>\n    <loc>${escapeXml(url)}</loc>\n  </url>`).join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    "</urlset>",
    "",
  ].join("\n");
}
