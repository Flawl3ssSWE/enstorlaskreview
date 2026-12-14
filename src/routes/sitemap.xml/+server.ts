import { getBasePath } from '#lib/utils/site-paths.js';
import { serializeSitemap } from '#lib/content/seo.js';
import { loadReviews } from '#lib/server/published-reviews.js';
import type { RequestHandler } from './$types';

export const prerender = true;
export const trailingSlash = 'never';

export const GET: RequestHandler = async () =>
	new Response(serializeSitemap(await loadReviews(), getBasePath()), {
		headers: { 'content-type': 'application/xml; charset=utf-8' }
	});
