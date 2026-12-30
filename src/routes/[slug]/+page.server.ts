import { reviewSlugs } from '#lib/content/review-slugs.js';
import { error } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { loadReviews } from '#lib/server/published-reviews.js';
import { relatedSodaReviews } from '#lib/content/related.js';
import { reviewDisplayName } from '#lib/content/soda.js';
import { reviewHistoryUrl } from '#lib/site.js';
import type { EntryGenerator, PageServerLoad } from './$types';
export const entries: EntryGenerator = async () =>
	(await loadReviews()).flatMap(reviewSlugs).map((slug) => ({ slug }));

export const load: PageServerLoad = async ({ params }) => {
	const reviews = await loadReviews();
	const bar = reviews.find((review) => reviewSlugs(review).includes(params.slug));
	if (bar && bar.slug !== params.slug)
		return { redirectTo: resolve('/[slug]', { slug: bar.slug }) + '/' };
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
