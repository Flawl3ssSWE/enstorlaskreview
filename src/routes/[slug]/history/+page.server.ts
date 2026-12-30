import { reviewSlugs } from '#lib/content/review-slugs.js';
import { error } from '@sveltejs/kit';
import { loadReviews } from '#lib/server/published-reviews.js';
import { reviewHistoryUrl } from '#lib/site.js';
import type { EntryGenerator, PageServerLoad } from './$types';
export const entries: EntryGenerator = async () =>
	(await loadReviews()).flatMap(reviewSlugs).map((slug) => ({ slug }));
export const load: PageServerLoad = async ({ params }) => {
	const review = (await loadReviews()).find((review) => reviewSlugs(review).includes(params.slug));
	if (!review) error(404, 'Recensionen hittades inte.');
	return { historyUrl: reviewHistoryUrl(review.slug), publishOn: review.publishOn };
};
