import { useEffect, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { VaporPlume } from "../components/VaporMark";
import type { BlogPostDocument, BlogPostMeta } from "../data/blog/types";
import "../styles/blog.css";

function BlogRouteLink({
  to,
  params,
  className,
  children,
}: {
  readonly to: "/blog" | "/blog/$slug";
  readonly params?: { readonly slug: string };
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const linkProps = (params ? { to, params } : { to }) as unknown as {
    readonly to: "/";
  };
  return (
    <Link {...linkProps} className={className}>
      {children}
    </Link>
  );
}

export interface BlogIndexViewProps {
  readonly posts: readonly BlogPostMeta[];
}

export function BlogIndexView({ posts }: BlogIndexViewProps) {
  useEffect(() => {
    document.title = "Engineering Blog · Vapor";
  }, []);

  const visiblePosts = [...posts]
    .filter((post) => post.indexable)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  return (
    <section className="panel t-paper vb-page">
      <div className="vb-shell">
        <header className="vb-masthead">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <span>Engineering</span>
          </div>
          <h1 className="vb-title">Systems notes from the Vapor suite</h1>
          <p className="vb-dek">
            Architecture, formal verification, latency budgets, and design
            trade-offs from building Vapor across Rust, Swift, TypeScript, and
            WebGPU. Every claim links to its source file, commit, or CI run.
          </p>
          <div className="vb-meta-bar">
            <div className="vb-meta-group">
              <span>
                {visiblePosts.length}{" "}
                {visiblePosts.length === 1 ? "published essay" : "published essays"}
              </span>
              <span className="vb-meta-sep">·</span>
              <span>Raw Markdown mirrored at /blog/&lt;slug&gt;.md</span>
            </div>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href="/blog/rss.xml">
                RSS feed
              </a>
              <a className="vb-pill-link" href="/llms.txt">
                /llms.txt
              </a>
            </div>
          </div>
        </header>

        <ol className="vb-index-list">
          {visiblePosts.map((post) => (
            <li key={post.slug} className="vb-index-card">
              <div className="vb-index-card-meta">
                <span className="vb-index-category">{post.category}</span>
                <span className="vb-meta-sep">·</span>
                <time dateTime={post.publishedAt}>{post.publishedAt}</time>
                <span className="vb-meta-sep">·</span>
                <span>{post.readingMinutes} min read</span>
              </div>
              <h2>
                <BlogRouteLink to="/blog/$slug" params={{ slug: post.slug }}>
                  {post.title}
                </BlogRouteLink>
              </h2>
              <p className="vb-index-card-dek">{post.dek}</p>
              {post.highlights.length > 0 && (
                <ul className="vb-highlights" aria-label="Key findings">
                  {post.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
              <div className="vb-index-card-actions">
                <BlogRouteLink
                  to="/blog/$slug"
                  params={{ slug: post.slug }}
                  className="vb-read-link"
                >
                  Read essay
                </BlogRouteLink>
                <a className="vb-pill-link" href={`/blog/${post.slug}.md`}>
                  Raw .md
                </a>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export interface BlogPostViewProps {
  readonly post: BlogPostDocument | undefined;
  readonly allPosts: readonly BlogPostMeta[];
}

export function BlogPostView({ post, allPosts }: BlogPostViewProps) {
  useEffect(() => {
    document.title = post ? `${post.title} · Vapor` : "Essay not found · Vapor";
  }, [post]);

  if (!post) {
    return (
      <section className="panel t-paper vb-page">
        <div className="vb-shell">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <span>Engineering</span>
          </div>
          <h1 className="vb-title">Essay not found.</h1>
          <p className="vb-dek" style={{ marginBottom: 22 }}>
            No essay matches this URL slug. Return to the engineering index to
            read published notes or fetch <code>/llms.txt</code> for
            machine-readable routes.
          </p>
          <div className="vb-meta-group">
            <BlogRouteLink to="/blog" className="vb-pill-link">
              Browse all essays
            </BlogRouteLink>
            <a className="vb-pill-link" href="/llms.txt">
              /llms.txt
            </a>
          </div>
        </div>
      </section>
    );
  }

  const ordered = [...allPosts]
    .filter((entry) => entry.indexable || entry.slug === post.slug)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const currentIdx = ordered.findIndex((entry) => entry.slug === post.slug);
  const prevPost = currentIdx > 0 ? ordered[currentIdx - 1] : undefined;
  const nextPost =
    currentIdx >= 0 && currentIdx < ordered.length - 1
      ? ordered[currentIdx + 1]
      : undefined;
  const otherPosts = ordered.filter((entry) => entry.slug !== post.slug);

  return (
    <article className="panel t-paper vb-page">
      <div className="vb-shell">
        <header className="vb-masthead">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <BlogRouteLink to="/blog" className="vb-read-link">
              Engineering
            </BlogRouteLink>
            <span className="vb-meta-sep">·</span>
            <span>{post.category}</span>
          </div>
          <h1 className="vb-title">{post.title}</h1>
          <p className="vb-dek">{post.dek}</p>
          <div className="vb-meta-bar">
            <div className="vb-meta-group">
              <span>{post.review.author}</span>
              <span className="vb-meta-sep">·</span>
              <time dateTime={post.publishedAt}>{post.publishedAt}</time>
              {post.updatedAt && post.updatedAt !== post.publishedAt && (
                <>
                  <span className="vb-meta-sep">·</span>
                  <span>Updated {post.updatedAt}</span>
                </>
              )}
              <span className="vb-meta-sep">·</span>
              <span>{post.readingMinutes} min read</span>
            </div>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href={`/blog/${post.slug}.md`}>
                Raw Markdown (.md)
              </a>
              <BlogRouteLink to="/blog" className="vb-pill-link">
                All essays
              </BlogRouteLink>
            </div>
          </div>
        </header>

        {post.headings.length > 0 && (
          <nav className="vb-toc" aria-label="On this page">
            <span className="vb-toc-label">Contents:</span>
            {post.headings.map((heading) => (
              <a key={heading.id} href={`#${heading.id}`}>
                {heading.label}
              </a>
            ))}
          </nav>
        )}

        <div className="vb-prose">{post.renderBody()}</div>

        <footer className="vb-provenance" aria-label="Provenance and navigation">
          <div className="vb-provenance-card">
            <p>
              <strong>Provenance:</strong> Drafted with AI from the source code
              and reviewed by {post.review.reviewer} ({post.review.reviewerType}
              ). Sources verified {post.review.sourceCheckedAt}.
            </p>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href={`/blog/${post.slug}.md`}>
                /blog/{post.slug}.md
              </a>
              <a className="vb-pill-link" href="/blog/rss.xml">
                RSS
              </a>
            </div>
          </div>

          {(prevPost || nextPost || otherPosts.length > 0) && (
            <nav className="vb-sibling-nav" aria-label="More engineering essays">
              {prevPost ? (
                <BlogRouteLink
                  to="/blog/$slug"
                  params={{ slug: prevPost.slug }}
                  className="vb-sibling-card"
                >
                  <span className="vb-sibling-dir">Newer essay</span>
                  <span className="vb-sibling-title">{prevPost.title}</span>
                  <span className="vb-sibling-meta">
                    {prevPost.category} · {prevPost.readingMinutes} min read
                  </span>
                </BlogRouteLink>
              ) : (
                <BlogRouteLink to="/blog" className="vb-sibling-card">
                  <span className="vb-sibling-dir">Engineering index</span>
                  <span className="vb-sibling-title">
                    Browse all engineering notes
                  </span>
                  <span className="vb-sibling-meta">
                    RSS feed and machine-readable Markdown
                  </span>
                </BlogRouteLink>
              )}
              {nextPost && (
                <BlogRouteLink
                  to="/blog/$slug"
                  params={{ slug: nextPost.slug }}
                  className="vb-sibling-card"
                >
                  <span className="vb-sibling-dir">Earlier essay</span>
                  <span className="vb-sibling-title">{nextPost.title}</span>
                  <span className="vb-sibling-meta">
                    {nextPost.category} · {nextPost.readingMinutes} min read
                  </span>
                </BlogRouteLink>
              )}
            </nav>
          )}
        </footer>
      </div>
    </article>
  );
}

export default BlogIndexView;
