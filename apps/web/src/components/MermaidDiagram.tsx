import { useEffect, useRef, useState } from "react";
import { detectType, mount } from "pele";
import { CodeBlock } from "./CodeBlock";
import { NerdGlyph } from "./NerdGlyph";

export interface MermaidDiagramProps {
  readonly chart: string;
  readonly title?: string | undefined;
}

export function MermaidDiagram({ chart, title }: MermaidDiagramProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = chart.trim();
  const diagramType = detectType(trimmed) ?? "mermaid";

  useEffect(() => {
    if (showSource) return;
    const el = stageRef.current;
    if (!el) return;

    setError(null);
    let mounted: ReturnType<typeof mount> | null = null;
    try {
      mounted = mount(el, trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }

    return () => {
      mounted?.destroy();
    };
  }, [trimmed, showSource]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <figure className="mermaid-frame">
      <div className="mermaid-head">
        <span className="code-title">
          <NerdGlyph name="graph" className="glyph-accent" />
          <span>{title ?? "Mermaid Diagram"}</span>
          <span className="code-lang-badge">{diagramType} · pele</span>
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
          <CodeBlock code={trimmed} lang="mermaid" lineNumbers />
        </div>
      ) : error ? (
        <div className="mermaid-error">
          <NerdGlyph name="error" /> Pele render error: {error}
        </div>
      ) : (
        <div className="mermaid-stage pele" ref={stageRef} />
      )}
    </figure>
  );
}
