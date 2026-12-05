import { Fragment, type ReactNode } from "react";
import { marked, type Token, type Tokens } from "marked";
import { CodeBlock } from "./CodeBlock";
import { VaporDiagram } from "./VaporDiagram";
import { NerdGlyph } from "./NerdGlyph";

export interface MarkdownViewProps {
  readonly markdown: string;
  readonly className?: string;
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function renderInline(tokens: readonly Token[] | undefined, keyPrefix: string): ReactNode {
  if (!tokens || tokens.length === 0) return null;

  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "text": {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          return <Fragment key={key}>{renderInline(t.tokens, key)}</Fragment>;
        }
        return <Fragment key={key}>{t.text}</Fragment>;
      }
      case "strong": {
        const t = token as Tokens.Strong;
        return <strong key={key}>{renderInline(t.tokens, key)}</strong>;
      }
      case "em": {
        const t = token as Tokens.Em;
        return <em key={key}>{renderInline(t.tokens, key)}</em>;
      }
      case "del": {
        const t = token as Tokens.Del;
        return <del key={key}>{renderInline(t.tokens, key)}</del>;
      }
      case "codespan": {
        const t = token as Tokens.Codespan;
        return <code key={key}>{t.text}</code>;
      }
      case "link": {
        const t = token as Tokens.Link;
        const isExternal = /^https?:\/\//i.test(t.href);
        return (
          <a
            key={key}
            href={t.href}
            title={t.title ?? undefined}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noreferrer" : undefined}
          >
            {renderInline(t.tokens, key)}
          </a>
        );
      }
      case "br":
        return <br key={key} />;
      case "escape": {
        const t = token as Tokens.Escape;
        return <Fragment key={key}>{t.text}</Fragment>;
      }
      default:
        return <Fragment key={key}>{"raw" in token ? token.raw : ""}</Fragment>;
    }
  });
}

function renderBlocks(tokens: readonly Token[], keyPrefix: string): ReactNode {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "space":
        return null;

      case "heading": {
        const t = token as Tokens.Heading;
        const id = slugifyHeading(t.text);
        const content = renderInline(t.tokens, key);
        if (t.depth === 1) return <h1 key={key} id={id}>{content}</h1>;
        if (t.depth === 2) return <h2 key={key} id={id}>{content}</h2>;
        if (t.depth === 3) return <h3 key={key} id={id}>{content}</h3>;
        if (t.depth === 4) return <h4 key={key} id={id}>{content}</h4>;
        return <h5 key={key} id={id}>{content}</h5>;
      }

      case "paragraph": {
        const t = token as Tokens.Paragraph;
        return <p key={key}>{renderInline(t.tokens, key)}</p>;
      }

      case "code": {
        const t = token as Tokens.Code;
        const info = (t.lang ?? "").trim();
        const [langRaw, ...titleParts] = info.split(/\s+/);
        const lang = (langRaw ?? "").toLowerCase();
        const title = titleParts.length > 0 ? titleParts.join(" ") : undefined;

        if (lang === "vapor-diagram" || lang === "diagram") {
          return <VaporDiagram key={key} diagram={t.text} title={title} />;
        }

        return (
          <CodeBlock
            key={key}
            code={t.text}
            lang={lang || "text"}
            title={title}
          />
        );
      }

      case "blockquote": {
        const t = token as Tokens.Blockquote;
        return (
          <blockquote key={key}>
            {renderBlocks(t.tokens, key)}
          </blockquote>
        );
      }

      case "list": {
        const t = token as Tokens.List;
        const items = t.items.map((item, itemIdx) => {
          const itemKey = `${key}-li-${itemIdx}`;
          const content = renderBlocks(item.tokens, itemKey);
          if (item.task) {
            return (
              <li key={itemKey} className="md-task-item">
                <span className="md-task-box" aria-hidden="true">
                  <NerdGlyph name={item.checked ? "pass" : "symbolEnum"} size="sm" />
                </span>
                <div className="md-task-body">{content}</div>
              </li>
            );
          }
          return <li key={itemKey}>{content}</li>;
        });

        return t.ordered ? (
          <ol key={key} start={t.start || 1}>
            {items}
          </ol>
        ) : (
          <ul key={key}>{items}</ul>
        );
      }

      case "text": {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          return <Fragment key={key}>{renderInline(t.tokens, key)}</Fragment>;
        }
        return <Fragment key={key}>{t.text}</Fragment>;
      }

      case "table": {
        const t = token as Tokens.Table;
        return (
          <div key={key} className="md-table-wrap">
            <table>
              <thead>
                <tr>
                  {t.header.map((cell, cIdx) => (
                    <th
                      key={`${key}-th-${cIdx}`}
                      style={{ textAlign: t.align[cIdx] ?? "left" }}
                    >
                      {renderInline(cell.tokens, `${key}-th-${cIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, rIdx) => (
                  <tr key={`${key}-tr-${rIdx}`}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={`${key}-td-${rIdx}-${cIdx}`}
                        style={{ textAlign: t.align[cIdx] ?? "left" }}
                      >
                        {renderInline(cell.tokens, `${key}-td-${rIdx}-${cIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }

      case "hr":
        return <hr key={key} />;

      default:
        return null;
    }
  });
}

export function MarkdownView({ markdown, className }: MarkdownViewProps) {
  const tokens = marked.lexer(markdown, { gfm: true, breaks: false });
  return (
    <div className={className ? `md-prose ${className}` : "md-prose"}>
      {renderBlocks(tokens, "md")}
    </div>
  );
}
