import type { PublicReview } from '../types/bar-review';
import type { PublicReviewMapData } from '../types/review-map';
import type {
	PublicReviewStatistics,
	ReviewStatisticProduct,
	NutrientStatistic
} from '../types/review-statistics';
import { isValidBeerPriceKr } from '../utils/price';
import { drinkVolumeMl, nutrientAmounts } from '../utils/drink-facts';
import {
	isSodaReview,
	retailLiterPrice,
	reviewDisplayName,
	reviewScore,
	reviewerKey
} from './soda';

export function buildReviewMap(reviews: PublicReview[]): PublicReviewMapData {
	return {
		totalReviews: reviews.length,
		markers: reviews
			.filter((review) => review.latitude !== undefined && review.longitude !== undefined)
			.map((review) => ({
				title: reviewDisplayName(review),
				slug: review.slug,
				location: review.location,
				rating: review.rating,
				latitude: review.latitude!,
				longitude: review.longitude!,
				...(isValidBeerPriceKr(review.beerPriceKr)
					? {
							beerPriceKr: review.beerPriceKr,
							isHappyHourPrice: review.isHappyHourPrice === true,
							...(review.isKioskPrice ? { isKioskPrice: true, isOnSale: review.isOnSale } : {})
						}
					: {})
			}))
	};
}

export function buildReviewStatistics(reviews: PublicReview[]): PublicReviewStatistics {
	const average = (values: number[]): number | null =>
		values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
	const priced = reviews.filter((review) => isValidBeerPriceKr(review.beerPriceKr));
	const sodaReviews = reviews.filter(isSodaReview);
	const repurchases = (['sugared', 'sugar-free'] as const).map((type) => {
		const entries = sodaReviews.filter(
			(review) => review.sugarType === type && review.repurchasePotential !== undefined
		);
		return {
			label: type === 'sugared' ? 'Sockrad' : 'Sockerfri',
			count: entries.length,
			likely: entries.filter((review) => review.repurchasePotential! >= 4).length
		};
	});
	const favorites = reviews.filter((review) => review.favorite !== undefined);
	const favoriteCount = favorites.filter((review) => review.favorite).length;
	const scored = sodaReviews.map((review) => ({
		title: reviewDisplayName(review),
		slug: review.slug,
		value: reviewScore(review)
	}));
	const unitPrices = priced.flatMap((review) => {
		const value = retailLiterPrice(review);
		return value === undefined
			? []
			: [{ title: reviewDisplayName(review), slug: review.slug, value }];
	});
	const brandReviews = new Map<string, { brand: string; reviews: PublicReview[] }>();
	for (const review of reviews) {
		const brand = review.beerBrand?.trim();
		if (!brand) continue;
		const key = reviewerKey(brand);
		const group = brandReviews.get(key);
		if (group) group.reviews.push(review);
		else brandReviews.set(key, { brand, reviews: [review] });
	}
	const brands = [...brandReviews.values()]
		.map(({ brand, reviews: entries }) => {
			const prices = entries.flatMap((review) => retailLiterPrice(review) ?? []);
			return {
				brand,
				reviewCount: entries.length,
				unitPriceReviewCount: prices.length,
				averagePricePerLiter: average(prices),
				averageClPerKrona: average(prices.map((price) => 100 / price))
			};
		})
		.sort((a, b) => a.brand.localeCompare(b.brand, 'sv'));
	const extremes = <T extends ReviewStatisticProduct>(
		products: T[],
		direction: 'min' | 'max'
	): T[] => {
		if (!products.length) return [];
		const value = Math[direction](...products.map((product) => product.value));
		return products
			.filter((product) => product.value === value)
			.sort((a, b) => a.title.localeCompare(b.title, 'sv') || a.slug.localeCompare(b.slug));
	};
	const nutrients: NutrientStatistic[] = [
		{
			key: 'caffeine' as const,
			label: 'Koffein',
			unit: 'mg' as const,
			per100Ml: 'caffeineMgPer100Ml' as const,
			perContainer: 'caffeineMgPerContainer' as const
		},
		{
			key: 'protein' as const,
			label: 'Protein',
			unit: 'g' as const,
			per100Ml: 'proteinGPer100Ml' as const,
			perContainer: 'proteinGPerContainer' as const
		},
		{
			key: 'carbohydrate' as const,
			label: 'Kolhydrater',
			unit: 'g' as const,
			per100Ml: 'carbohydrateGPer100Ml' as const,
			perContainer: 'carbohydrateGPerContainer' as const
		}
	].map(({ key, label, unit, per100Ml, perContainer }) => {
		const concentrations: ReviewStatisticProduct[] = [];
		for (const review of reviews) {
			const amounts = nutrientAmounts(review[per100Ml], review[perContainer], review.volumeMl);
			const value = amounts.per100Ml;
			if (value !== undefined && Number.isFinite(value) && value >= 0)
				concentrations.push({ title: reviewDisplayName(review), slug: review.slug, value });
		}
		return {
			key,
			label,
			unit,
			per100MlCount: concentrations.length,
			highestPer100Ml: extremes(concentrations, 'max')
		};
	});
	return {
		totalReviews: reviews.length,
		productCount: new Set(reviews.map((review) => review.sodaId ?? review.slug)).size,
		priceReviewCount: priced.length,
		totalVolumeMl: sodaReviews.reduce((sum, review) => sum + (drinkVolumeMl(review) ?? 0), 0),
		totalRecordedSpend:
			priced.reduce((sum, review) => sum + Math.round(review.beerPriceKr! * 10), 0) / 10,
		unitPriceReviewCount: unitPrices.length,
		brands,
		repurchases,
		favoriteReviewCount: favorites.length,
		favoriteCount,
		topRatedProducts: extremes(scored, 'max'),
		bestValueProducts: extremes(unitPrices, 'min'),
		mostExpensiveProducts: extremes(unitPrices, 'max'),
		nutrients
	};
}
