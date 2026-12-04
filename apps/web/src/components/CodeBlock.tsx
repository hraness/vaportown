import { useEffect, useMemo, useState } from "react";
import { escapeFallbackHtml, highlightToHtmlAsync } from "../lib/highlighter";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph";

export interface CodeBlockProps {
  readonly code: string;
  readonly lang?: string | undefined;
  readonly title?: string | undefined;
  readonly lineNumbers?: boolean | undefined;
}

function glyphForLang(lang?: string): NerdGlyphName {
  const normalized = (lang ?? "").trim().toLowerCase();
  switch (normalized) {
    case "rust":
    case "rs":
      return "rust";
    case "bash":
    case "sh":
    case "shell":
    case "zsh":
      return "octTerminal";
    case "md":
    case "markdown":
      return "markdown";
    case "vapor-diagram":
    case "diagram":
      return "code";
    case "toml":
    case "json":
    case "yaml":
    case "yml":
    case "ts":
    case "tsx":
    case "typescript":
    case "sql":
      return "fileCode";
    default:
      return "code";
  }
}

export function CodeBlock({
  code,
  lang = "text",
  title,
  lineNumbers = false,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const trimmed = code.replace(/\n$/, "");
  const fallbackHtml = useMemo(() => escapeFallbackHtml(trimmed), [trimmed]);
  const [html, setHtml] = useState<string>(fallbackHtml);
  const showLines = lineNumbers || trimmed.split("\n").length >= 4;

  useEffect(() => {
    setHtml(fallbackHtml);
    let cancelled = false;
    void highlightToHtmlAsync(trimmed, lang).then((highlighted) => {
      if (!cancelled) setHtml(highlighted);
    });
    return () => {
      cancelled = true;
    };
  }, [trimmed, lang, fallbackHtml]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const label = title || lang.toUpperCase();

  return (
    <div className="code-frame">
      <div className="code-head">
        <span className="code-title">
          <NerdGlyph name={glyphForLang(lang)} className="glyph-accent" />
          <span>{label}</span>
          {title && lang && <span className="code-lang-badge">{lang}</span>}
        </span>
        <div className="code-actions">
          <button type="button" className="frame-btn" onClick={handleCopy}>
            <NerdGlyph name={copied ? "check" : "copy"} />
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>
      <div
        className={showLines ? "code-body has-line-numbers" : "code-body"}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
