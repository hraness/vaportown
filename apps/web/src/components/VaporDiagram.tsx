import { useMemo, useState } from "react";
import {
  DIAGRAM_CATALOG,
  renderDiagram,
  type CatalogDiagramId,
  type DiagramSpec,
  type VaporThemeName,
} from "../lib/vapor-diagrams";
import { CodeBlock } from "./CodeBlock";
import { NerdGlyph } from "./NerdGlyph";
import { VaporPlume } from "./VaporIconLab";

export interface VaporDiagramProps {
  readonly diagram: CatalogDiagramId | DiagramSpec | string;
  readonly title?: string | undefined;
  readonly theme?: VaporThemeName | undefined;
}

type ResolvedDiagram =
  | { readonly ok: true; readonly spec: DiagramSpec; readonly source: string }
  | { readonly ok: false; readonly error: string; readonly source: string };

function isCatalogId(value: string): value is CatalogDiagramId {
  return Object.prototype.hasOwnProperty.call(DIAGRAM_CATALOG, value);
}

function isDiagramSpec(value: unknown): value is DiagramSpec {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.eyebrow === "string" &&
    typeof candidate.ariaLabel === "string" &&
    Array.isArray(candidate.columns)
  );
}

function resolveDiagram(
  diagram: CatalogDiagramId | DiagramSpec | string,
): ResolvedDiagram {
  if (typeof diagram !== "string") {
    return {
      ok: true,
      spec: diagram,
      source: JSON.stringify(diagram, null, 2),
    };
  }

  const trimmed = diagram.trim();
  if (isCatalogId(trimmed)) {
    const spec = DIAGRAM_CATALOG[trimmed];
    return {
      ok: true,
      spec,
      source: JSON.stringify(spec, null, 2),
    };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isDiagramSpec(parsed)) {
      return {
        ok: false,
        error:
          "JSON diagram spec must include string `id`, `eyebrow`, `ariaLabel`, and array `columns`.",
        source: trimmed,
      };
    }
    return {
      ok: true,
      spec: parsed,
      source: JSON.stringify(parsed, null, 2),
    };
  } catch {
    return {
      ok: false,
      error: `Unknown diagram ID "${trimmed}". Use a catalog ID (${Object.keys(DIAGRAM_CATALOG).join(", ")}) or valid DiagramSpec JSON.`,
      source: trimmed,
    };
  }
}

export function VaporDiagram({
  diagram,
  title,
  theme = "dark",
}: VaporDiagramProps) {
  const [showSource, setShowSource] = useState(false);
  const [copied, setCopied] = useState(false);

  const resolved = useMemo(() => resolveDiagram(diagram), [diagram]);

  const svgHtml = useMemo(() => {
    if (!resolved.ok) return null;
    return renderDiagram(resolved.spec, {
      theme,
      iconMode: "nerd-font",
    });
  }, [resolved, theme]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(resolved.source);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const displayTitle =
    title ?? (resolved.ok ? resolved.spec.eyebrow : "Vapor Diagram");

  return (
    <figure className="diagram-frame">
      <div className="diagram-head">
        <span className="code-title">
          <VaporPlume size={15} className="vapor-plume-accent" />
          <span>{displayTitle}</span>
        </span>
        <div className="code-actions">
          <button
            type="button"
            className="frame-btn"
            data-active={showSource}
            onClick={() => setShowSource((v) => !v)}
          >
            <NerdGlyph name={showSource ? "eye" : "code"} />
            <span>{showSource ? "Diagram" : "Source"}</span>
          </button>
          <button type="button" className="frame-btn" onClick={handleCopy}>
            <NerdGlyph name={copied ? "check" : "copy"} />
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>

      {showSource ? (
        <div style={{ padding: 12 }}>
          <CodeBlock code={resolved.source} lang="json" lineNumbers />
        </div>
      ) : !resolved.ok ? (
        <div className="diagram-error">
          <NerdGlyph name="error" />
          <span>{resolved.error}</span>
        </div>
      ) : (
        <div
          className="diagram-stage"
          dangerouslySetInnerHTML={{ __html: svgHtml ?? "" }}
        />
      )}
    </figure>
  );
}
