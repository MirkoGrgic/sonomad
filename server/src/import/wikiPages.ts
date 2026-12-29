import { z } from 'zod';
import type { JsonClient } from '../providers/http.ts';
import { chunk, wikimediaUrl } from './wikimedia.ts';

const renameSchema = z.array(z.object({ from: z.string(), to: z.string() })).default([]);

const articleSchema = z.object({
  query: z.object({
    normalized: renameSchema,
    redirects: renameSchema,
    pages: z.array(
      z.object({
        title: z.string(),
        extract: z.string().optional(),
        pageprops: z.object({ disambiguation: z.string().optional() }).optional(),
      }),
    ),
  }),
});

export interface Article {
  text: string;
  url: string;
}

/** Reads the introductions of English Wikipedia articles. The keys are the requested titles. */
export async function fetchArticles(
  get: JsonClient,
  titles: string[],
): Promise<Map<string, Article>> {
  const articles = new Map<string, Article>();
  for (const batch of chunk([...new Set(titles)], 20)) {
    const body = await get(
      wikimediaUrl('en.wikipedia.org', {
        action: 'query',
        prop: 'extracts|pageprops',
        ppprop: 'disambiguation',
        exintro: '1',
        explaintext: '1',
        exlimit: '20',
        redirects: '1',
        titles: batch.join('|'),
      }),
    );
    for (const [title, article] of parseArticles(body, batch)) articles.set(title, article);
  }
  return articles;
}

export function parseArticles(body: unknown, titles: string[]): Map<string, Article> {
  const { normalized, redirects, pages } = articleSchema.parse(body).query;
  const renamed = new Map([...normalized, ...redirects].map(({ from, to }) => [from, to]));
  const byTitle = new Map(pages.map((page) => [page.title, page]));
  const articles = new Map<string, Article>();
  for (const requested of titles) {
    // First the spelling is normalised, and then the redirect is followed.
    const spelled = renamed.get(requested) ?? requested;
    const title = renamed.get(spelled) ?? spelled;
    const page = byTitle.get(title);
    if (!page?.extract || page.pageprops?.disambiguation !== undefined) continue;
    articles.set(requested, {
      text: page.extract,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`,
    });
  }
  return articles;
}

const metadata = z.object({ value: z.string() }).optional();
const imageSchema = z.object({
  query: z.object({
    normalized: renameSchema,
    pages: z.array(
      z.object({
        title: z.string(),
        imageinfo: z
          .array(
            z.object({
              thumburl: z.string().optional(),
              descriptionurl: z.string(),
              extmetadata: z.object({ Artist: metadata, LicenseShortName: metadata }),
            }),
          )
          .optional(),
      }),
    ),
  }),
});

export interface CommonsImage {
  url: string;
  pageUrl: string;
  credit: string;
  license: string;
}

/** Reads address, author and licence of files on Commons. The keys are the file names. */
export async function fetchImages(
  get: JsonClient,
  files: string[],
): Promise<Map<string, CommonsImage>> {
  const images = new Map<string, CommonsImage>();
  for (const batch of chunk([...new Set(files)], 50)) {
    const body = await get(
      wikimediaUrl('commons.wikimedia.org', {
        action: 'query',
        prop: 'imageinfo',
        iiprop: 'url|extmetadata',
        iiextmetadatafilter: 'Artist|LicenseShortName',
        iiurlwidth: '640',
        titles: batch.map((file) => `File:${file}`).join('|'),
      }),
    );
    for (const [file, image] of parseImages(body, batch)) images.set(file, image);
  }
  return images;
}

export function parseImages(body: unknown, files: string[]): Map<string, CommonsImage> {
  const { normalized, pages } = imageSchema.parse(body).query;
  const renamed = new Map(normalized.map(({ from, to }) => [from, to]));
  const byTitle = new Map(pages.map((page) => [page.title, page.imageinfo?.[0]]));
  const images = new Map<string, CommonsImage>();
  for (const file of files) {
    const info = byTitle.get(renamed.get(`File:${file}`) ?? `File:${file}`);
    const license = info?.extmetadata.LicenseShortName?.value;
    // Without a licence the picture cannot be credited correctly.
    if (!info?.thumburl || !license) continue;
    images.set(file, {
      url: info.thumburl,
      pageUrl: info.descriptionurl,
      credit: readCredit(info.extmetadata.Artist?.value ?? ''),
      license,
    });
  }
  return images;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };

/** Commons writes some authors twice, the second time hidden: "Unknown author Unknown author". */
export function readCredit(html: string): string {
  return htmlToText(html).replace(/^(.+) \1$/, '$1') || 'Unknown author';
}

function htmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&(\w+);/g, (match, name: string) => entities[name] ?? match)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}
