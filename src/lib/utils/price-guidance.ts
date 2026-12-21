import { retailLiterPrice } from '../content/soda';
import type { ReviewContent } from '../types/bar-review';
import { drinkVolumeMl } from './drink-facts';
import { isValidBeerPriceKr } from './price';

export function priceGuidance(
	price: number | undefined,
	volumeMl: number | undefined,
	venue: boolean,
	reviews: ReviewContent[],
	currentSlug?: string
) {
	const volume = drinkVolumeMl({ volumeMl });
	if (!isValidBeerPriceKr(price) || volume === undefined) return;
	const perLiter = (price * 1000) / volume;
	if (venue) return { perLiter, venue };

	const prices = reviews
		.filter(({ slug }) => slug !== currentSlug)
		.map(retailLiterPrice)
		.filter((value) => value !== undefined);
	if (prices.length < 5) return { perLiter, venue };

	// Rank by price in five bands. Ties share the midpoint of their band.
	const cheaper = prices.filter((value) => value < perLiter).length;
	const tied = prices.filter((value) => value === perLiter).length;
	const rank = (cheaper + tied / 2) / prices.length;
	const suggestion = Math.max(1, 5 - Math.floor(rank * 5));
	return { perLiter, venue, suggestion, count: prices.length };
}
