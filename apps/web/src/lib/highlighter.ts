import { createHighlighterCoreSync } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import langBash from "shiki/langs/bash.mjs";
import langDiff from "shiki/langs/diff.mjs";
import langJson from "shiki/langs/json.mjs";
import langMarkdown from "shiki/langs/markdown.mjs";
import langRust from "shiki/langs/rust.mjs";
import langSql from "shiki/langs/sql.mjs";
import langToml from "shiki/langs/toml.mjs";
import langTypescript from "shiki/langs/typescript.mjs";
import langYaml from "shiki/langs/yaml.mjs";
import themeVesper from "shiki/themes/vesper.mjs";

const LANG_ALIASES: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  bash: "bash",
  rs: "rust",
  rust: "rust",
  toml: "toml",
  json: "json",
  jsonc: "json",
  ts: "typescript",
  tsx: "typescript",
  typescript: "typescript",
  js: "typescript",
  md: "markdown",
  markdown: "markdown",
  diff: "diff",
  yaml: "yaml",
  yml: "yaml",
  sql: "sql",
};

const highlighter = createHighlighterCoreSync({
  themes: [themeVesper],
  langs: [
    langBash,
    langRust,
    langToml,
    langJson,
    langTypescript,
    langMarkdown,
    langDiff,
    langYaml,
    langSql,
  ],
  engine: createJavaScriptRegexEngine(),
});

export function normalizeLang(raw?: string): string {
  if (!raw) return "text";
  const cleaned = raw.trim().toLowerCase().split(/\s+/)[0] ?? "";
  return LANG_ALIASES[cleaned] ?? "text";
}

export function highlightToHtml(code: string, rawLang?: string): string {
  const lang = normalizeLang(rawLang);
  return highlighter.codeToHtml(code.replace(/\n$/, ""), {
    lang,
    theme: "vesper",
  });
}
