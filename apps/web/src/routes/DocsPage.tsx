import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { renderDocMarkdown } from "@vaportown/domain";
import { CodeBlock } from "../components/CodeBlock";
import { Guides } from "../components/Guides";
import { MarkdownView } from "../components/MarkdownView";
import { VaporDiagram } from "../components/VaporDiagram";
import { NerdGlyph } from "../components/NerdGlyph";
import { TerminalFrame } from "../components/TerminalFrame";
import {
  DOC_GROUPS,
  DOC_PAGES,
  SITE_META,
  getAdjacentDocs,
  getDocBySlug,
} from "../data/docs";

export interface DocsPageProps {
  readonly slug?: string;
}

export function DocsPage({ slug = "getting-started" }: DocsPageProps) {
  const doc = getDocBySlug(slug) ?? DOC_PAGES[0];
  const [viewMode, setViewMode] = useState<"editorial" | "markdown">("editorial");

  if (!doc) {
    return null;
  }

  const { prev, next } = getAdjacentDocs(doc.slug);
  const fullMarkdown = renderDocMarkdown(doc, SITE_META);

  return (
    <section className="panel t-paper">
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <NerdGlyph name="book" />{" "}
            <strong>DOCS // {doc.group.toUpperCase()}</strong>
          </span>
          <span>PATH: {doc.path}</span>
          <span>RAW: {doc.mdPath}</span>
        </div>

        <div className="docs-shell">
          <aside className="docs-sidebar" aria-label="Documentation navigation">
            {DOC_GROUPS.map((group) => {
              const items = DOC_PAGES.filter((page) => page.group === group);
              if (items.length === 0) return null;
              return (
                <div className="docs-group" key={group}>
                  <h2 className="docs-group-label">
                    <NerdGlyph name="layers" />
                    <span>{group}</span>
                  </h2>
                  <ul className="docs-nav-list">
                    {items.map((item) => (
                      <li key={item.slug}>
                        <Link
                          to="/docs/$slug"
                          params={{ slug: item.slug }}
                          className="docs-nav-link"
                          data-active={item.slug === doc.slug}
                        >
                          <span>{item.navLabel}</span>
                          {item.slug === doc.slug && (
                            <NerdGlyph name="arrowRight" />
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}

            <div className="docs-machine-box">
              <div className="docs-group-label">
                <NerdGlyph name="markdown" />
                <span>Machine Readable</span>
              </div>
              <a href={doc.mdPath} className="btn">
                <NerdGlyph name="fileCode" />
                <span>Raw .md</span>
              </a>
              <a href="/llms.txt" className="btn">
                <NerdGlyph name="markdown" />
                <span>/llms.txt</span>
              </a>
            </div>
          </aside>

          <article className="docs-article">
            <header className="docs-header">
              <div className="idx">
                <span className="idx-num">{doc.eyebrow}</span>
              </div>
              <h1 className="docs-title">{doc.title}</h1>
              <p className="docs-desc">{doc.description}</p>
              <div className="docs-actions">
                <button
                  type="button"
                  className={
                    viewMode === "editorial" ? "btn btn-primary" : "btn"
                  }
                  onClick={() => setViewMode("editorial")}
                >
                  <NerdGlyph name="book" />
                  <span>Structured</span>
                </button>
                <button
                  type="button"
                  className={
                    viewMode === "markdown" ? "btn btn-primary" : "btn"
                  }
                  onClick={() => setViewMode("markdown")}
                >
                  <NerdGlyph name="markdown" />
                  <span>Full Markdown Render</span>
                </button>
                <a href={doc.mdPath} className="btn">
                  <NerdGlyph name="fileCode" />
                  <span>Raw .md</span>
                </a>
                <a href="/llms.txt" className="btn">
                  <NerdGlyph name="globe" />
                  <span>/llms.txt</span>
                </a>
              </div>
            </header>

            {viewMode === "markdown" ? (
              <MarkdownView markdown={fullMarkdown} />
            ) : (
              doc.sections.map((section, idx) => (
                <section
                  className="doc-section"
                  id={section.id}
                  key={section.id}
                >
                  <div className="idx" style={{ marginBottom: 8 }}>
                    <span className="idx-num">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span>#{section.id}</span>
                  </div>
                  <h2>{section.heading}</h2>

                  {section.paragraphs.map((paragraph, pIdx) => (
                    <p key={pIdx}>{paragraph}</p>
                  ))}

                  {section.markdown && (
                    <MarkdownView markdown={section.markdown} />
                  )}

                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="doc-bullets">
                      {section.bullets.map((bullet, bIdx) => (
                        <li key={bIdx}>{bullet}</li>
                      ))}
                    </ul>
                  )}

                  {section.table && (
                    <div className="doc-table-wrap">
                      <table className="doc-table">
                        <thead>
                          <tr>
                            {section.table.headers.map((header) => (
                              <th key={header}>{header}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {section.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx}>{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {section.diagram && (
                    <VaporDiagram
                      title={section.diagram.title}
                      diagram={section.diagram.chart}
                      theme="light"
                    />
                  )}

                  {section.codeBlocks &&
                    section.codeBlocks.map((block, cbIdx) => (
                      <CodeBlock
                        key={cbIdx}
                        title={block.title}
                        lang={block.lang}
                        code={block.code}
                      />
                    ))}

                  {section.terminal && (
                    <TerminalFrame
                      title={section.terminal.title}
                      commands={section.terminal.commands}
                    />
                  )}

                  {section.callout && (
                    <aside className="doc-callout">
                      <NerdGlyph name="info" className="glyph-accent" />
                      <span>{section.callout}</span>
                    </aside>
                  )}
                </section>
              ))
            )}

            <nav className="docs-pager" aria-label="Adjacent documentation">
              {prev ? (
                <Link
                  to="/docs/$slug"
                  params={{ slug: prev.slug }}
                  className="pager-card"
                >
                  <span className="pager-dir">
                    <NerdGlyph name="arrowLeft" />
                    <span>Previous</span>
                  </span>
                  <span className="pager-title">{prev.navLabel}</span>
                </Link>
              ) : (
                <div />
              )}

              {next && (
                <Link
                  to="/docs/$slug"
                  params={{ slug: next.slug }}
                  className="pager-card pager-card-next"
                >
                  <span className="pager-dir">
                    <span>Next</span>
                    <NerdGlyph name="arrowRight" />
                  </span>
                  <span className="pager-title">{next.navLabel}</span>
                </Link>
              )}
            </nav>
          </article>
        </div>
      </div>
    </section>
  );
}
