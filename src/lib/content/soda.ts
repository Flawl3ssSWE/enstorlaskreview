import { SODA_RATING_METRICS, TASTING_SUBRATING_METRICS } from '../review-metadata.ts';
import type {
	PublicReview,
	ReviewContent,
	SodaRatingValues,
	SodaTasting
} from '../types/bar-review.ts';
import { drinkVolumeMl } from '../utils/drink-facts.ts';
import { isValidBeerPriceKr } from '../utils/price.ts';
import { fullSodaName } from '../utils/review-name.ts';

export const reviewerKey = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase('sv');

export function sweetnessBalance(value: number): number {
	return value <= 3 ? (value / 3) * 5 : ((5 - value) / 2) * 5;
}

export function sodaScore(ratings: SodaRatingValues): number {
	// The first published soda model predates the suitability rating.
	if (ratings.mouthfeelMatch === undefined) {
		return (
			(ratings.taste +
				ratings.carbonation +
				ratings.drinkability +
				ratings.matchesName +
				ratings.value) /
			5
		);
	}
	return SODA_RATING_METRICS.reduce((sum, { key, weight }) => {
		const value = key === 'sweetness' ? sweetnessBalance(ratings.sweetness) : (ratings[key] ?? 0);
		return sum + value * weight;
	}, 0);
}

export function tastingScore(ratings: SodaTasting['ratings'], value: number): number {
	const values = { ...ratings, value };
	return (
		TASTING_SUBRATING_METRICS.reduce((sum, { key, weight }) => sum + values[key] * weight, 0) / 100
	);
}

export function isSodaReview(review: Pick<ReviewContent, 'sodaRatings' | 'sodaTasting'>): boolean {
	return review.sodaTasting !== undefined || review.sodaRatings !== undefined;
}

/** A location alone can also be a shop. Only explicit venue reviews and happy hour indicate bar pricing. */
export function retailLiterPrice(review: ReviewContent): number | undefined {
	if (!isSodaReview(review) || review.venueRatings || review.isHappyHourPrice) return;
	const volume = drinkVolumeMl(review);
	if (volume !== undefined && isValidBeerPriceKr(review.beerPriceKr))
		return (review.beerPriceKr * 1000) / volume;
}

export function reviewDisplayName(
	review: Pick<ReviewContent, 'title' | 'beerBrand' | 'sodaRatings' | 'sodaTasting'>
): string {
	return isSodaReview(review) ? fullSodaName(review.title, review.beerBrand) : review.title;
}

export function sodaReviewScore(
	review: Pick<ReviewContent, 'sodaRatings' | 'sodaTasting'>
): number | undefined {
	if (review.sodaTasting) {
		const { ratings, extras } = review.sodaTasting;
		return tastingScore(ratings, extras.value);
	}
	if (review.sodaRatings) return sodaScore(review.sodaRatings);
}

export function reviewScore(review: PublicReview): number {
	return sodaReviewScore(review) ?? review.rating;
}

export function selectReviewer(review: PublicReview, author: string): PublicReview | undefined {
	if (!author) return review;
	return [review.author, ...(review.coAuthors ?? [])].some((name) => reviewerKey(name) === author)
		? review
		: undefined;
}

export function favoriteLabel(review: PublicReview): string | undefined {
	return review.favorite ? 'Läskfavorit' : undefined;
}
