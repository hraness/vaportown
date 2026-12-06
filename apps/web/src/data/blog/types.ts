import type { ReactNode } from "react";

export interface BlogHeading {
  readonly id: string;
  readonly label: string;
}

export interface BlogReviewRecord {
  readonly author: string;
  readonly reviewer: string;
  readonly reviewerType: "AI editorial review";
  readonly sourceCheckedAt: string;
}

export interface BlogPostMeta {
  readonly slug: string;
  readonly title: string;
  readonly dek: string;
  readonly category: string;
  readonly publishedAt: string;
  readonly updatedAt?: string;
  readonly readingMinutes: number;
  readonly indexable: boolean;
  readonly headings: readonly BlogHeading[];
  readonly highlights: readonly string[];
  readonly review: BlogReviewRecord;
}

export interface BlogPostDocument extends BlogPostMeta {
  readonly renderBody: () => ReactNode;
  readonly markdownBody: string;
}
