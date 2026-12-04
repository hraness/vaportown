import { Link } from "@tanstack/react-router";
import { Guides } from "../components/Guides";
import { TerminalFrame } from "../components/TerminalFrame";
import {
  DOC_GROUPS,
  DOC_PAGES,
  getAdjacentDocs,
  getDocBySlug,
} from "../data/docs";

export interface DocsPageProps {
  readonly slug?: string;
}

export function DocsPage({ slug = "getting-started" }: DocsPageProps) {
  const doc = getDocBySlug(slug) ?? DOC_PAGES[0];

  if (!doc) {
    return null;
  }

  const { prev, next } = getAdjacentDocs(doc.slug);

  return (
    <section className="panel t-paper">
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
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
              <div className="docs-group-label">Machine Readable</div>
              <a href={doc.mdPath} className="btn">
                View as Markdown (.md)
              </a>
              <a href="/llms.txt" className="btn">
                /llms.txt Index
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
                <a href={doc.mdPath} className="btn btn-primary">
                  View as Markdown (.md)
                </a>
                <a href="/llms.txt" className="btn">
                  /llms.txt
                </a>
                <Link to="/auth" className="btn">
                  Auth Console
                </Link>
              </div>
            </header>

            {doc.sections.map((section, idx) => (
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

                {section.terminal && (
                  <TerminalFrame
                    title={section.terminal.title}
                    commands={section.terminal.commands}
                  />
                )}

                {section.callout && (
                  <aside className="doc-callout">{section.callout}</aside>
                )}
              </section>
            ))}

            <nav className="docs-pager" aria-label="Adjacent documentation">
              {prev ? (
                <Link
                  to="/docs/$slug"
                  params={{ slug: prev.slug }}
                  className="pager-card"
                >
                  <span className="pager-dir">← Previous</span>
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
                  <span className="pager-dir">Next →</span>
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
