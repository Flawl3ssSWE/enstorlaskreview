import { isSodaReview } from './soda';
import { publishedAt } from './publication';
import type { PublicReview } from '../types/bar-review.ts';

/** Only explicitly linked soda reviews belong together; titles are not identifiers. */
export function relatedSodaReviews(review: PublicReview, reviews: PublicReview[]): PublicReview[] {
	if (!review.sodaId || !isSodaReview(review)) return [];
	return reviews
		.filter(
			(candidate) =>
				candidate.slug !== review.slug &&
				isSodaReview(candidate) &&
				candidate.sodaId === review.sodaId
		)
		.sort(
			(a, b) =>
				a.author.localeCompare(b.author, 'sv') ||
				Date.parse(publishedAt(b)) - Date.parse(publishedAt(a)) ||
				a.slug.localeCompare(b.slug)
		);
}
