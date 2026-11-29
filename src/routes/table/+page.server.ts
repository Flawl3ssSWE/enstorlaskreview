import { loadReviews } from '$lib/server/content';
import { reviewOverview } from '$lib/content/review-overview';
import { validateReview } from '$lib/content/validation';
import demo from '$lib/server/demo-lask.json';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const reviews = (await loadReviews()).map(reviewOverview);
	const { version: _version, ...v2Tasting } = demo.sodaTasting;
	return {
		reviews,
		calibrationExamples: {
			v2: reviewOverview(validateReview({ ...demo, sodaTasting: v2Tasting }, 'demo-lask.json')),
			v3: reviewOverview(validateReview(demo, 'demo-lask.json'))
		}
	};
};
