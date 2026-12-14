import { loadReviews } from '#lib/server/published-reviews.js';
import { reviewOverview } from '#lib/content/review-overview.js';
import { validateReview } from '#lib/content/validation.js';
import demo from '#lib/server/demo-lask.json';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const reviews = (await loadReviews()).map(reviewOverview);
	return {
		reviews,
		calibrationExample: reviewOverview(validateReview(demo, 'demo-lask.json'))
	};
};
