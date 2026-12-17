import { Suspense } from "react";
import type { Metadata } from "next";

import { getAllBlogs, getBlogBySlug } from "@/data/blogContent";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  SITE_NAME,
  createArticleJsonLd,
  createBreadcrumbJsonLd,
  createMetadata,
} from "@/lib/seo";

import BlogPostClient from "./BlogPostClient";

/**
 * Server wrapper so every post can carry its own metadata.
 *
 * The page itself is a client component — it tracks scroll, reads search
 * params and restores list state — and Next.js cannot export `metadata` from
 * one. Every post therefore fell back to the site-wide title and had no
 * canonical of its own: all of them shared
 * "HNX Solutions | Custom CRM, AI Automation & Digital Solutions", and the
 * blog index links to each post as `?back=%2Fblog`, so each was reachable at
 * two URLs with nothing saying which one counted.
 *
 * Splitting the route is the same change already made for the solution pages:
 * the rendering stays exactly as it was in BlogPostClient, and only the
 * head moves here.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const blog = getBlogBySlug(slug);

  if (!blog) {
    // An unknown slug renders the client's own "not found" state. Say so in the
    // head too rather than inheriting the site title, which would invite Google
    // to index a not-found page under the brand name.
    return {
      ...createMetadata({ title: `Article not found | ${SITE_NAME}`, path: `/blog/${slug}` }),
      robots: { index: false, follow: true },
    };
  }

  // The canonical is the clean path, so `/blog/<slug>?back=%2Fblog` — the form
  // the index links to — folds into this one page instead of competing with it.
  return createMetadata({
    title: blog.seoTitle ?? `${blog.title} | ${SITE_NAME}`,
    description: blog.seoDescription ?? blog.description,
    path: `/blog/${blog.slug}`,
    keywords: blog.tags ?? [],
    image: blog.image,
    type: "article",
  });
}

/** Prerender the posts that exist, so each one ships its own head. */
export function generateStaticParams() {
  return getAllBlogs().map((blog) => ({ slug: blog.slug }));
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const blog = getBlogBySlug(slug);
  /**
   * The Suspense boundary is required, not decorative. BlogPostClient reads
   * `useSearchParams()` to restore the reader's place in the list, and now that
   * `generateStaticParams` prerenders these posts, Next.js refuses to prerender
   * a client subtree that reads search params unless it can suspend around it.
   * Without this the build fails outright on the first post.
   */
  return (
    <>
      {blog ? (
        <JsonLd
          data={[
            createArticleJsonLd({
              title: blog.seoTitle ?? blog.title,
              description: blog.seoDescription ?? blog.description,
              path: `/blog/${blog.slug}`,
              author: blog.author,
              datePublished: blog.createdAt,
              image: blog.image,
            }),
            createBreadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Blog", path: "/blog" },
              { name: blog.title, path: `/blog/${blog.slug}` },
            ]),
          ]}
        />
      ) : null}
      <Suspense fallback={null}>
        <BlogPostClient params={params} />
      </Suspense>
    </>
  );
}
