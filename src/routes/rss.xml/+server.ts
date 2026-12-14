import { getBasePath } from '#lib/utils/site-paths.js';
import { serializeReviewsRss } from '#lib/content/rss.js';
import { loadReviews } from '#lib/server/published-reviews.js';
import type { RequestHandler } from './$types';

export const prerender = true;
export const trailingSlash = 'never';

export const GET: RequestHandler = async () =>
	new Response(serializeReviewsRss(await loadReviews(), getBasePath()), {
		headers: { 'content-type': 'application/rss+xml; charset=utf-8' }
	});
