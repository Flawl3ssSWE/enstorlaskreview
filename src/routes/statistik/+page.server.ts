import { loadReviews } from '$lib/server/content';
import { buildReviewStatistics } from '$lib/content/derived';
import { isPublished } from '$lib/content/publication';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = async ({ parent }) => {
	const [{ buildDay }, reviews] = await Promise.all([parent(), loadReviews()]);
	const published = reviews.filter((review) => isPublished(review, buildDay));
	return {
		statistics: buildReviewStatistics(published),
		reviews: published.length === reviews.length ? undefined : reviews
	};
};
