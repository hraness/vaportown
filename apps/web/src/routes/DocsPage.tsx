import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { renderDocMarkdown } from "@vaportown/domain";
import { CodeBlock } from "../components/CodeBlock";
import { MarkdownView } from "../components/MarkdownView";
import { NerdGlyph } from "../components/NerdGlyph";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { VaporWatermark } from "../components/VaporWatermark";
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
  const doc = getDocBySlug(slug);
  const [viewMode, setViewMode] = useState<"editorial" | "markdown">("editorial");

  if (!doc) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">Guide not found.</h1>
          <p className="docs-desc">Choose a guide from the documentation index.</p>
          <Link to="/docs/$slug" params={{ slug: "getting-started" }} className="btn btn-primary">
            Browse documentation
          </Link>
        </div>
      </section>
    );
  }

  const { prev, next } = getAdjacentDocs(doc.slug);
  const fullMarkdown = renderDocMarkdown(doc, SITE_META);

  return (
    <section className="panel t-paper">
      <VaporWatermark variant="docs" />
      <div className="panel-inner">
        <div className="docs-shell" style={{ marginTop: 0 }}>
          <aside className="docs-sidebar" aria-label="Documentation navigation">
            {DOC_GROUPS.map((group) => {
              const items = DOC_PAGES.filter((page) => page.group === group);
              if (items.length === 0) return null;
              return (
                <div className="docs-group" key={group}>
                  <h2 className="docs-group-label">{group}</h2>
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
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}

            <div className="docs-machine-box">
              <div className="docs-group-label">Machine-readable</div>
              <a href={doc.mdPath} className="btn">
                <span>Raw .md</span>
              </a>
              <a href="/llms.txt" className="btn">
                <span>/llms.txt</span>
              </a>
            </div>
          </aside>

          <article className="docs-article">
            <header className="docs-header">
              <div className="eyebrow-quiet">
                {doc.eyebrow} · {doc.path}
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
                  <span>Structured view</span>
                </button>
                <button
                  type="button"
                  className={
                    viewMode === "markdown" ? "btn btn-primary" : "btn"
                  }
                  onClick={() => setViewMode("markdown")}
                >
                  <span>Markdown view</span>
                </button>
                <a href={doc.mdPath} className="btn">
                  <span>Raw .md</span>
                </a>
              </div>
            </header>

            {viewMode === "markdown" ? (
              <MarkdownView markdown={fullMarkdown} />
            ) : (
              doc.sections.map((section) => (
                <section
                  className="doc-section"
                  id={section.id}
                  key={section.id}
                >
                  <h2 className="anchor-heading">
                    <span className="anchor-heading-text">{section.heading}</span>
                    <a
                      href={`#${section.id}`}
                      className="anchor-link"
                      aria-label={`Direct link to ${section.heading}`}
                    >
                      #
                    </a>
                  </h2>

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
                      diagram={section.diagram.chart}
                      theme="light"
                      title={section.diagram.title}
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
                      <NerdGlyph name="info" size="lg" className="glyph-accent" />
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
                    <NerdGlyph name="arrowLeft" size="sm" />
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
                    <NerdGlyph name="arrowRight" size="sm" />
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
