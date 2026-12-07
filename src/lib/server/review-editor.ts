import { isSodaReview } from '#lib/content/soda.js';
import { loadReviews } from '#lib/server/content.js';
import type { ReviewEditorData } from '#lib/types/review-editor.js';

export async function loadReviewEditor(): Promise<ReviewEditorData> {
	const reviews = await loadReviews();
	return {
		existingSlugs: reviews.map((review) => review.slug.toLowerCase()),
		reviews: reviews.filter(isSodaReview).map(({ rating: _rating, ...review }) => review)
	};
}
