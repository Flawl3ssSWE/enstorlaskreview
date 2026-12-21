import { expect, it } from 'vitest';
import soda from '../../../tests/fixtures/content/testsoda.json';
import { validateReview } from '../content/validation';
import { priceGuidance } from './price-guidance';

const review = validateReview(soda, 'testsoda.json');
const reviews = [10, 20, 30, 40, 50].map((beerPriceKr) => ({
	...review,
	beerPriceKr,
	volumeMl: 1000,
	slug: String(beerPriceKr)
}));

it('suggests a score from the liter price, sharing tied ranks', () => {
	expect(priceGuidance(5, 500, false, reviews)).toMatchObject({ perLiter: 10, suggestion: 5 });
	expect(priceGuidance(15, 500, false, reviews)?.suggestion).toBe(3);
	expect(priceGuidance(15, 250, false, reviews)?.suggestion).toBe(1);
	expect(priceGuidance(15, 500, false, Array(5).fill(reviews[2]))?.suggestion).toBe(3);
});

it('skips missing facts, venue comparisons and samples under five other purchases', () => {
	expect(priceGuidance(0, 500, false, reviews)).toBeUndefined();
	expect(priceGuidance(10, undefined, false, reviews)).toBeUndefined();
	expect(priceGuidance(10, 500, true, reviews)?.suggestion).toBeUndefined();
	expect(
		priceGuidance(10, 500, false, [...reviews, { ...review, isHappyHourPrice: true }], '10')
			?.suggestion
	).toBeUndefined();
});
