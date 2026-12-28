import { building } from '$app/env';
import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { loadReviews, reviewImageDirectory } from '#lib/server/published-reviews.js';
import { createImageVariant, REVIEW_IMAGE_VARIANTS } from '#lib/server/image-variants.js';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;
export const trailingSlash = 'never';
export const entries: EntryGenerator = async () => [
	{ filename: 'logo', variant: '80.webp' },
	{ filename: 'favorite', variant: '256.webp' },
	...[...new Set((await loadReviews()).map(({ image }) => image))].flatMap((filename) =>
		REVIEW_IMAGE_VARIANTS.map((variant) => ({ filename, variant }))
	)
];

export const GET: RequestHandler = async ({ params }) => {
	const logo = params.filename === 'logo' && params.variant === '80.webp';
	const favorite = params.filename === 'favorite' && params.variant === '256.webp';
	if (
		!logo &&
		!favorite &&
		(!REVIEW_IMAGE_VARIANTS.some((variant) => variant === params.variant) ||
			!(await loadReviews()).some(({ image }) => image === params.filename))
	)
		error(404, 'Bilden hittades inte.');
	const path = logo
		? resolve(process.env.REVIEW_STATIC_DIR ?? 'static', 'logo.png')
		: favorite
			? resolve('src/lib/images/laskfavorit.png')
			: join(reviewImageDirectory(), params.filename);
	const width = params.variant === 'preview.webp' ? 32 : Number.parseInt(params.variant, 10);
	const cacheDir =
		building && !process.env.REVIEW_CONTENT_DIR ? 'node_modules/.cache/review-variants' : undefined;
	const variant = await createImageVariant(await readFile(path), width, cacheDir);
	return new Response(new Uint8Array(variant), {
		headers: { 'content-type': 'image/webp' }
	});
};
