import { BlogIndexView, BlogPostView } from "../../routes/BlogPage";
import { POST_AGENT_BROWSERS } from "./post-agent-browsers";
import { POST_REX_AND_VAPOR } from "./post-rex-and-vapor";
import { POST_VAPOR_TRAIL } from "./post-vapor-trail";
import { POST_VERIFICATION } from "./post-verification";
import type { BlogPostDocument } from "./types";

export const BLOG_POSTS: readonly BlogPostDocument[] = [
  POST_VAPOR_TRAIL,
  POST_VERIFICATION,
  POST_REX_AND_VAPOR,
  POST_AGENT_BROWSERS,
];

export function getBlogPostBySlug(slug: string): BlogPostDocument | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}

export function BlogIndexRoutePage() {
  return <BlogIndexView posts={BLOG_POSTS} />;
}

export function BlogPostRoutePage({ slug }: { readonly slug: string }) {
  return <BlogPostView post={getBlogPostBySlug(slug)} allPosts={BLOG_POSTS} />;
}
