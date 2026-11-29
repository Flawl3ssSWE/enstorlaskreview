import { error } from '@sveltejs/kit';
import { loadReviews } from '$lib/server/content';
import { relatedSodaReviews } from '$lib/content/related';
import { reviewDisplayName } from '$lib/content/soda';
import { reviewHistoryUrl } from '$lib/site';
import type { EntryGenerator, PageServerLoad } from './$types';
export const entries: EntryGenerator = async () =>
	(await loadReviews()).map(({ slug }) => ({ slug }));
export const load: PageServerLoad = async ({ params }) => {
	const reviews = await loadReviews();
	const bar = reviews.find((review) => review.slug === params.slug);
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
