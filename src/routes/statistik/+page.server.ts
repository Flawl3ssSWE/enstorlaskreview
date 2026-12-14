import { loadReviews } from '#lib/server/published-reviews.js';
import { buildReviewStatistics } from '#lib/content/derived.js';
import { isPublished } from '#lib/content/publication.js';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = async ({ parent }) => {
	const [{ buildDay }, reviews] = await Promise.all([parent(), loadReviews()]);
	const published = reviews.filter((review) => isPublished(review, buildDay));
	return {
		statistics: buildReviewStatistics(published),
		reviews: published.length === reviews.length ? undefined : reviews
	};
};
