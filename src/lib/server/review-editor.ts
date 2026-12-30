import { reviewSlugs } from '#lib/content/review-slugs.js';
import { isSodaReview } from '#lib/content/soda.js';
import { loadReviewCollection } from '#lib/server/published-reviews.js';
import type { ReviewEditorData } from '#lib/types/review-editor.js';

export async function loadReviewEditor(): Promise<ReviewEditorData> {
	const { reviews, imageReferences } = await loadReviewCollection();
	return {
		existingSlugs: reviews.flatMap(reviewSlugs).map((slug) => slug.toLowerCase()),
		reviews: reviews.filter(isSodaReview).map(({ rating: _rating, ...review }) => review),
		imageReferences
	};
}
