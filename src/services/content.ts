/**
 * Content service — typed read-side wrapper over Contentful for the public
 * site. When Contentful is not configured or its model is not ready, it
 * returns nothing, so the site shows empty states and never invented content.
 *
 * Read-only. Authoring lives in Contentful Studio + the existing
 * `contentful-management.ts` service used by the admin tree.
 */

import { getAppConfig } from '../utils/env';
import { ContentfulClient } from './contentful';

// --- DTOs --------------------------------------------------------------

import type { Document as RichTextDocument } from '@contentful/rich-text-types';

export type BlogProgram = 'stepup' | 'dynamerge' | 'general';
export type BlogTopic = 'research' | 'stories' | 'news';

export interface BlogPost {
  slug: string;
  title: string;
  dek: string;
  hero: string;
  body: RichTextDocument | null; // Contentful rich-text doc; renderer is page-side
  program: BlogProgram;
  topic: BlogTopic;
  author: string;
  publishedAt: string; // ISO
  readingTime?: string;
}

export interface EventItem {
  slug: string;
  title: string;
  dek: string;
  hero?: string;
  datetime: string; // ISO
  timezone: string;
  location: string;
  isVirtual: boolean;
  type: string;
  capacity?: number;
  registrationDeadline?: string;
}

// --- Contentful entry shape (minimal) ---------------------------------

interface ContentfulEntry<F> {
  sys: { id: string; createdAt: string; updatedAt: string };
  fields: F;
}

export type ContentfulIncludesFieldValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | { [key: string]: ContentfulIncludesFieldValue }
  | ContentfulIncludesFieldValue[];

export interface ContentfulIncludes {
  Asset?: Array<{ sys: { id: string }; fields: { file: { url: string } } }>;
  Entry?: Array<{
    sys: { id: string; contentType?: { sys: { id: string } } };
    fields: Record<string, ContentfulIncludesFieldValue>;
  }>;
}

interface ContentfulCollection<F> {
  total: number;
  skip: number;
  limit: number;
  items: ContentfulEntry<F>[];
  includes?: ContentfulIncludes;
}

// Field shapes match the Contentful content model in space `zcw0qx1phkan`.
// If the editorial team adds or renames fields in Contentful, update these
// interfaces and the corresponding mapper(s) below — the public BlogPost /
// EventItem types in this file are the contract the rest of the app
// depends on, and shouldn't change without ripple-effect refactors.
interface BlogPostFields {
  slug: string;
  title: string;
  excerpt?: string;
  content: RichTextDocument; // Contentful RichText document
  coverImage?: { sys: { id: string } };
  author: { sys: { id: string } }; // Link to an Author entry
  category?: { sys: { id: string } }; // Link to a Category entry
  tags?: string[];
  publishDate: string;
  status?: string;
}

interface EventFields {
  slug: string;
  title: string;
  description?: string;
  startsAt: string;
  endsAt?: string;
  location?: string;
  coverImage?: { sys: { id: string } };
  registrationUrl?: string;
  status?: string;
}

interface AuthorFields {
  name: string;
  slug: string;
}

interface CategoryFields {
  name: string;
  slug: string;
}

// --- Mappers -----------------------------------------------------------

function resolveAssetUrl(
  assetRef: { sys: { id: string } } | undefined,
  includes: ContentfulIncludes | undefined,
): string | undefined {
  if (!assetRef || !includes?.Asset) return undefined;
  const asset = includes.Asset.find((a) => a.sys.id === assetRef.sys.id);
  if (!asset) return undefined;
  const url = asset.fields.file.url;
  return url.startsWith('//') ? `https:${url}` : url;
}

function resolveLinkedEntry<F>(
  entryRef: { sys: { id: string } } | undefined,
  includes: ContentfulIncludes | undefined,
): F | null {
  if (!entryRef || !includes?.Entry) return null;
  const entry = includes.Entry.find((e) => e.sys.id === entryRef.sys.id);
  return (entry?.fields as F | undefined) ?? null;
}

// Map a Category entry's `slug` (e.g. "stepup", "dynamerge") to the app's
// BlogProgram enum. Anything unrecognized lands as 'general' — that keeps
// editors from blocking publish if they coin a new category we haven't
// taught the UI to handle.
function programFromCategorySlug(slug: string | undefined): BlogProgram {
  if (slug === 'stepup' || slug === 'stepup-scholars') return 'stepup';
  if (slug === 'dynamerge') return 'dynamerge';
  return 'general';
}

// Same for BlogTopic, derived from the post's tags array.
function topicFromTags(tags: string[] | undefined): BlogTopic {
  if (!tags || tags.length === 0) return 'stories';
  const norm = tags.map((t) => t.toLowerCase());
  if (norm.includes('research')) return 'research';
  if (norm.includes('news')) return 'news';
  return 'stories';
}

// Heuristic: an event with "virtual"/"online"/"zoom" in its location string
// counts as virtual. The content model has no isVirtual flag, and asking
// editors to add one doubles the cognitive load when the location field
// already says it.
function inferIsVirtual(location: string | undefined): boolean {
  if (!location) return false;
  return /\b(virtual|online|zoom|remote)\b/i.test(location);
}

function mapBlogPost(
  entry: ContentfulEntry<BlogPostFields>,
  includes: ContentfulIncludes | undefined,
): BlogPost {
  const f = entry.fields;
  const author = resolveLinkedEntry<AuthorFields>(f.author, includes);
  const category = resolveLinkedEntry<CategoryFields>(f.category, includes);
  return {
    slug: f.slug,
    title: f.title,
    dek: f.excerpt ?? '',
    hero: resolveAssetUrl(f.coverImage, includes) ?? '',
    body: f.content,
    program: programFromCategorySlug(category?.slug),
    topic: topicFromTags(f.tags),
    author: author?.name ?? 'STAIJA',
    publishedAt: f.publishDate ?? entry.sys.createdAt,
  };
}

function mapEvent(
  entry: ContentfulEntry<EventFields>,
  includes: ContentfulIncludes | undefined,
): EventItem {
  const f = entry.fields;
  const location = f.location ?? 'TBD';
  return {
    slug: f.slug,
    title: f.title,
    dek: f.description ?? '',
    hero: resolveAssetUrl(f.coverImage, includes),
    datetime: f.startsAt,
    timezone: 'Africa/Lagos',
    location,
    isVirtual: inferIsVirtual(f.location),
    type: 'Event',
  };
}

// --- Public API --------------------------------------------------------

function isContentfulConfigured(): boolean {
  return !!getAppConfig().contentful;
}

export interface BlogQuery {
  program?: BlogProgram | 'all';
  topic?: BlogTopic | 'all';
  search?: string;
  limit?: number;
  skip?: number;
}

export async function getBlogPosts(
  q: BlogQuery = {},
): Promise<{ items: BlogPost[]; total: number }> {
  if (!isContentfulConfigured()) {
    return { items: [], total: 0 };
  }

  const client = new ContentfulClient();
  // Over-fetch when filtering by program — that filter resolves through a
  // linked Category entry, which Contentful's query API can't filter on
  // directly without forcing editors to a single content type. Easier to
  // pull a wider page and post-filter in-process. The site's content
  // volume stays small enough that this is cheap.
  const programFilterActive = q.program && q.program !== 'all';
  const limit = q.limit ?? 9;
  const skip = q.skip ?? 0;
  const query: Record<string, string | number | boolean> = {
    content_type: 'blogPost',
    order: '-fields.publishDate',
    limit: programFilterActive ? Math.min(100, (limit + skip) * 3) : limit,
    skip: programFilterActive ? 0 : skip,
    include: 2,
  };
  // Topic maps to the post's `tags` array — Contentful supports `[in]`
  // operators on Symbol arrays, so this filter happens server-side.
  if (q.topic && q.topic !== 'all') query['fields.tags[in]'] = q.topic;
  if (q.search) query['query'] = q.search;

  try {
    const res = await client.getEntries<ContentfulCollection<BlogPostFields>>(query);
    let items = res.items.map((e) => mapBlogPost(e, res.includes));
    let total = res.total;
    if (programFilterActive) {
      items = items.filter((p) => p.program === q.program);
      total = items.length;
      items = items.slice(skip, skip + limit);
    }
    return { items, total };
  } catch (err) {
    if (isUnknownFieldOrType(err)) {
      console.warn('[content] Contentful blogPost model not ready; showing no posts.', err);
      return { items: [], total: 0 };
    }
    throw err;
  }
}

export async function getBlogPost(slug: string): Promise<BlogPost | null> {
  if (!isContentfulConfigured()) {
    return null;
  }

  const client = new ContentfulClient();
  try {
    const res = await client.getEntries<ContentfulCollection<BlogPostFields>>({
      content_type: 'blogPost',
      'fields.slug': slug,
      limit: 1,
      include: 2,
    });
    if (res.items.length === 0) return null;
    return mapBlogPost(res.items[0], res.includes);
  } catch (err) {
    if (isUnknownFieldOrType(err)) {
      console.warn('[content] Contentful blogPost model not ready; showing no post.', err);
      return null;
    }
    throw err;
  }
}

export async function getEvents(
  opts: { upcoming?: boolean; limit?: number } = {},
): Promise<EventItem[]> {
  if (!isContentfulConfigured()) {
    return [];
  }

  const client = new ContentfulClient();
  const now = new Date().toISOString();
  const query: Record<string, string | number | boolean> = {
    content_type: 'event',
    order: opts.upcoming === false ? '-fields.startsAt' : 'fields.startsAt',
    limit: opts.limit ?? 20,
    include: 2,
  };
  if (opts.upcoming === true) query['fields.startsAt[gte]'] = now;
  if (opts.upcoming === false) query['fields.startsAt[lt]'] = now;

  try {
    const res = await client.getEntries<ContentfulCollection<EventFields>>(query);
    return res.items.map((e) => mapEvent(e, res.includes));
  } catch (err) {
    if (isUnknownFieldOrType(err)) {
      console.warn('[content] Contentful event model not ready; showing no events.', err);
      return [];
    }
    throw err;
  }
}

export async function getEvent(slug: string): Promise<EventItem | null> {
  if (!isContentfulConfigured()) {
    return null;
  }

  const client = new ContentfulClient();
  try {
    const res = await client.getEntries<ContentfulCollection<EventFields>>({
      content_type: 'event',
      'fields.slug': slug,
      limit: 1,
      include: 2,
    });
    if (res.items.length === 0) return null;
    return mapEvent(res.items[0], res.includes);
  } catch (err) {
    if (isUnknownFieldOrType(err)) {
      console.warn('[content] Contentful event model not ready; showing no event.', err);
      return null;
    }
    throw err;
  }
}

/**
 * Treat Contentful schema-mismatch errors (unknown content type, unknown field,
 * unknown sort attribute) as "model not ready yet" and show nothing rather
 * than blocking the whole page. Other errors (auth, network, 5xx) still throw.
 */
// eslint-disable-next-line no-restricted-syntax -- Contentful failures have provider-specific shapes.
function isUnknownFieldOrType(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const m = err.message;
  return (
    m.includes('UnknownField') ||
    m.includes('UnknownContentType') ||
    m.includes('UnknownAttribute') ||
    m.includes('InvalidQuery')
  );
}
