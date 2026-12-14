import { error } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { loadReviews } from '#lib/server/published-reviews.js';
import { relatedSodaReviews } from '#lib/content/related.js';
import { reviewDisplayName } from '#lib/content/soda.js';
import { reviewHistoryUrl } from '#lib/site.js';
import type { EntryGenerator, PageServerLoad } from './$types';
const previousSlug = 'nygarda-julmust-humle-anton';
const currentSlug = 'nygarda-lagrad-julmust-humle-anton';

export const entries: EntryGenerator = async () => {
	const slugs = new Set((await loadReviews()).map(({ slug }) => slug));
	if (slugs.has(currentSlug)) slugs.add(previousSlug);
	return [...slugs].map((slug) => ({ slug }));
};

export const load: PageServerLoad = async ({ params }) => {
	const reviews = await loadReviews();
	const bar = reviews.find((review) => review.slug === params.slug);
	if (!bar && params.slug === previousSlug && reviews.some(({ slug }) => slug === currentSlug)) {
		return { redirectTo: resolve('/[slug]', { slug: currentSlug }) + '/' };
	}
	if (!bar) error(404, 'Recensionen hittades inte.');
	return {
		bar,
		relatedReviews: relatedSodaReviews(bar, reviews).map((review) => ({
			slug: review.slug,
			title: reviewDisplayName(review),
			author: review.author,
			rating: review.rating,
			createdAt: review.createdAt,
			publishOn: review.publishOn
		})),
		historyUrl: reviewHistoryUrl(bar.slug)
	};
};
