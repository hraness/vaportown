import type { ReactNode } from "react";

export interface AnchorHeadingProps {
  readonly id: string;
  readonly as?: "h1" | "h2" | "h3";
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * Site-wide convention for linkable section headings.
 * Pairs with global `[id] { scroll-margin-top: var(--anchor-offset); }`
 * and root-level hash autoscroll in AppShell.
 */
export function AnchorHeading({
  id,
  as = "h2",
  className,
  children,
}: AnchorHeadingProps) {
  const Tag = as;

  function handleAnchorClick(e: React.MouseEvent<HTMLAnchorElement>) {
    // Allow modified clicks (open in new tab, etc.) to behave natively
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    const target = document.getElementById(id);
    if (target) {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      window.history.replaceState(null, "", `#${id}`);
      target.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
    }
  }

  return (
    <Tag id={id} className={className ? `anchor-heading ${className}` : "anchor-heading"}>
      <span className="anchor-heading-text">{children}</span>
      <a
        href={`#${id}`}
        className="anchor-link"
        aria-label={`Direct link to ${id}`}
        onClick={handleAnchorClick}
      >
        #
      </a>
    </Tag>
  );
}
