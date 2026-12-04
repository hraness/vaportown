import { useState } from "react";
import { NerdGlyph } from "./NerdGlyph";

export interface TerminalFrameProps {
  readonly title: string;
  readonly commands: readonly string[];
}

export function TerminalFrame({ title, commands }: TerminalFrameProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(commands.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="term-frame">
      <div className="term-head">
        <span className="term-title">
          <NerdGlyph name="octTerminal" className="glyph-accent" />
          <span>{title}</span>
        </span>
        <button type="button" className="term-copy" onClick={handleCopy}>
          <NerdGlyph name={copied ? "check" : "copy"} />
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="term-body">
        {commands.map((cmd, idx) => {
          const isComment = cmd.trimStart().startsWith("#");
          return (
            <div className="term-line" key={`${idx}-${cmd}`}>
              <span className="term-prompt" aria-hidden="true">
                {isComment ? " " : "$"}
              </span>
              <code style={isComment ? { opacity: 0.55 } : undefined}>{cmd}</code>
            </div>
          );
        })}
      </pre>
    </div>
  );
}
