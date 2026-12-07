import { getBasePath } from '#lib/utils/site-paths.js';
import { serializeRobots } from '#lib/content/seo.js';
import type { RequestHandler } from './$types';

export const prerender = true;
export const trailingSlash = 'never';

export const GET: RequestHandler = () =>
	new Response(serializeRobots(getBasePath()), {
		headers: { 'content-type': 'text/plain; charset=utf-8' }
	});
