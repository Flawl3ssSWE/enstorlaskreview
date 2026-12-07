import { loadReviews } from '#lib/server/content.js';
import { buildReviewMap } from '#lib/content/derived.js';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = async () => {
	const reviews = await loadReviews();
	return {
		map: buildReviewMap(reviews),
		scheduled: reviews.flatMap(({ slug, publishOn }) => (publishOn ? [{ slug, publishOn }] : []))
	};
};
