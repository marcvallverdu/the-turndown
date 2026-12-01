import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectionLastModified } from '../lib/sitemap-freshness';

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

const routes = [
  'app/page.tsx',
  'app/reviews/page.tsx',
  'app/reviews/[slug]/page.tsx',
  'app/brands/page.tsx',
  'app/brands/[slug]/page.tsx',
  'app/destinations/page.tsx',
  'app/destinations/[slug]/page.tsx',
  'app/the-details/page.tsx',
  'app/the-details/[slug]/page.tsx',
  'app/versus/page.tsx',
  'app/versus/[slug]/page.tsx',
  'app/new-openings/page.tsx',
  'app/new-openings/[slug]/page.tsx'
];

for (const route of routes) {
  assert(!read(route).includes('force-dynamic'), `${route} should not force no-store rendering`);
}

const layout = read('app/layout.tsx');
assert(layout.includes('DEFAULT_OG_IMAGE'), 'layout should expose a default OG image');
assert(layout.includes("'application/rss+xml': '/rss.xml'"), 'root metadata should expose the RSS feed as an alternate discovery surface');
assert(layout.includes('rel="alternate" type="application/rss+xml" href="/rss.xml"'), 'root layout should render a durable RSS alternate link');

const homepage = read('app/page.tsx');
const heroImage = read('components/HeroImage.tsx');
assert((homepage.match(/<h1\b/g) || []).length === 1, 'homepage route should define exactly one primary H1');
assert(!heroImage.includes('<h1'), 'featured homepage review should not introduce a second H1');
assert(heroImage.includes('<h2'), 'featured homepage review should retain a semantic section heading');

const reviewsIndex = read('app/reviews/page.tsx');
assert(reviewsIndex.includes('generateMetadata'), 'reviews index should generate metadata from search params');
assert(reviewsIndex.includes('index: false') && reviewsIndex.includes('follow: true'), 'filtered review URLs should be noindex, follow');

const reviewDetail = read('app/reviews/[slug]/page.tsx');
assert(!reviewDetail.includes('aggregateRating'), 'review detail schema should not use fake aggregateRating');
assert(reviewDetail.includes("'@type': `Review`") || reviewDetail.includes("'@type': 'Review'"), 'review detail should emit editorial Review schema');
assert(reviewDetail.includes('datePublished') && reviewDetail.includes('dateModified'), 'review schema should include dates');
assert(reviewDetail.includes('rel="noopener noreferrer"'), 'official external link should use noopener noreferrer');
assert(reviewDetail.includes('rel="sponsored nofollow noopener noreferrer"'), 'booking link should use sponsored nofollow noopener noreferrer');

for (const [route, category] of [
  ['app/the-details/[slug]/page.tsx', 'the-details'],
  ['app/versus/[slug]/page.tsx', 'versus'],
  ['app/new-openings/[slug]/page.tsx', 'new-openings']
] as const) {
  const source = read(route);
  assert(source.includes('<JsonLd'), `${route} should render JSON-LD`);
  assert(source.includes('articleJsonLd'), `${route} should emit Article schema`);
  assert(source.includes(category), `${route} should keep the expected category`);
}

const dbHelpers = read('lib/db.ts');
for (const scopedDestination of ['lake-como', 'santorini', 'bali', 'italian-riviera', 'caribbean']) {
  assert(dbHelpers.includes(scopedDestination), `destination hotel queries should scope ${scopedDestination} before rendering best-hotel hubs`);
}
assert(dbHelpers.includes('location ILIKE'), 'subdestination hotel queries should match hotel location, not only country');
assert(dbHelpers.includes('region_slug ='), 'regional destination hotel queries should support region-scoped hubs');

const seoHelpers = read('lib/seo.ts');
assert(seoHelpers.includes("'@type': 'Article'"), 'articleJsonLd helper should emit Article schema');
assert(seoHelpers.includes('datePublished') && seoHelpers.includes('dateModified'), 'articleJsonLd helper should include Article dates');

const breadcrumbs = read('components/Breadcrumbs.tsx');
assert(breadcrumbs.includes('breadcrumbJsonLd'), 'Breadcrumbs component should emit BreadcrumbList JSON-LD');
assert(seoHelpers.includes('BreadcrumbList'), 'breadcrumb helper should emit BreadcrumbList schema');

const brandDetail = read('app/brands/[slug]/page.tsx');
assert(brandDetail.includes('rel="noopener noreferrer"'), 'brand external link should use noopener noreferrer');
assert(brandDetail.includes('getHotelsByBrand') && brandDetail.includes('index: false'), 'brand detail pages with no reviewed hotels should be noindex');

const destinationDetail = read('app/destinations/[slug]/page.tsx');
assert(destinationDetail.includes('getHotelsForDestination') && destinationDetail.includes('index: false'), 'destination detail pages with no reviewed hotels should be noindex');
assert(destinationDetail.includes('hasIndexableHotelShortlist(hotels) && ('), 'destination pages should not link to thin noindex best-hotel routes');

// Nested social metadata replaces rather than merges parent fields in Next.js.
// Each entity page must own its URL and Twitter card instead of inheriting the homepage.
for (const [source, routeClass, entity, title] of [
  [brandDetail, 'brands', 'brand', '${brand.name} Hotels: Brand Guide & Best Properties'],
  [destinationDetail, 'destinations', 'destination', '${destination.name} Luxury Hotel Guide']
] as const) {
  const metadata = source.slice(source.indexOf('export async function generateMetadata'), source.indexOf('export default async function'));
  const openGraph = metadata.split('openGraph: {')[1]?.split('twitter: {')[0] || '';
  const twitter = metadata.split('twitter: {')[1] || '';
  assert(openGraph.includes('url: `https://theturndown.co/' + routeClass + '/${' + entity + '.slug}`'), `${routeClass} Open Graph URL should identify the entity route`);
  assert(openGraph.includes("type: 'website'"), `${routeClass} should declare its Open Graph type`);
  assert(twitter.includes("card: 'summary_large_image'"), `${routeClass} should declare a Twitter image card`);
  assert(twitter.includes('title: `' + title + '`'), `${routeClass} Twitter title should identify the entity`);
  assert(twitter.includes(`description: ${entity}.${entity === 'brand' ? 'tagline' : 'intro_md'}`), `${routeClass} Twitter description should use entity content`);
  assert(twitter.includes(`images: [${entity}.hero_image]`), `${routeClass} Twitter image should use entity media`);
}

const sitemap = read('app/sitemap.ts');
assert(!sitemap.includes('const now = new Date()'), 'sitemap should not stamp every hub URL with the current request time');
assert(sitemap.includes('brandsWithReviewedHotels') && sitemap.includes('destinationsWithReviewedHotels'), 'sitemap should exclude brand and destination pages without reviewed hotels');
assert(sitemap.includes('hasIndexableHotelShortlist(hotels)'), 'sitemap should share the shortlist indexability predicate');
assert((sitemap.match(/lastModified: collectionLastModified\(/g) || []).length === 3, 'brand, destination and shortlist dates should include listed hotel freshness');
const parent = { updated_at: '2026-03-05T12:14:12.072Z' };
const refreshedHotel = { updated_at: new Date('2026-11-09T11:11:11.943Z') };
assert(collectionLastModified(parent, [refreshedHotel])?.toISOString() === '2026-11-09T11:11:11.943Z', 'a hotel refresh should advance the containing collection date');
assert(collectionLastModified(refreshedHotel, [parent])?.toISOString() === '2026-11-09T11:11:11.943Z', 'a newer parent date should be preserved');
assert(collectionLastModified({}, []) === undefined, 'undated collections must not invent freshness');
assert(collectionLastModified({ updated_at: 'invalid', created_at: '2026-01-01' }, [{ updated_at: null }])?.toISOString() === '2026-01-01T00:00:00.000Z', 'invalid update dates should fall back to valid source creation dates');
assert(collectionLastModified({ updated_at: 'invalid' }, [{ created_at: '' }]) === undefined, 'invalid dates must not reach XML');
assert(collectionLastModified(parent, [{ updated_at: '2025-01-01' }, refreshedHotel])?.toISOString() === collectionLastModified(parent, [refreshedHotel, { updated_at: '2025-01-01' }])?.toISOString(), 'collection dates must not depend on hotel ordering');

const shortlistIndex = read('app/best-luxury-hotels/page.tsx');
const shortlistDetail = read('app/best-luxury-hotels/[slug]/page.tsx');
assert(shortlistIndex.includes('hasIndexableHotelShortlist(hotels)'), 'shortlist index should share the shortlist indexability predicate');
assert(shortlistDetail.includes('hasIndexableHotelShortlist(hotels)'), 'shortlist metadata should share the shortlist indexability predicate');

const rssRoute = read('app/rss.xml/route.ts');
assert(rssRoute.includes('application/rss+xml'), 'RSS route should return an RSS content type');
assert(rssRoute.includes('getRecentNewsletterArticles'), 'RSS route should be backed by recent published articles');

console.log('SEO regression checks passed');
