import type { PublicReview } from '../types/bar-review';
import type { PublicReviewMapData } from '../types/review-map';
import type {
	PublicReviewStatistics,
	ReviewStatisticProduct,
	NutrientStatistic,
	NutrientStatisticProduct
} from '../types/review-statistics';
import { isValidBeerPriceKr } from '../utils/price';
import { drinkVolumeMl, laskPerKrona, nutrientAmounts } from '../utils/drink-facts';
import {
	SODA_RATING_METRICS,
	TASTING_OTHER_METRICS,
	TASTING_PROFILE_METRICS,
	TASTING_SUBRATING_METRICS
} from '../review-metadata';
import { isSodaReview, reviewDisplayName, reviewScore, reviewerKey } from './soda';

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
	const ratingAverage = (read: (review: PublicReview) => number | undefined) => {
		const values = reviews.flatMap((review) => {
			const value = read(review);
			return value === undefined ? [] : [value];
		});
		return { average: average(values), count: values.length };
	};
	const priced = reviews.filter((review) => isValidBeerPriceKr(review.beerPriceKr));
	const sodaReviews = reviews.filter(isSodaReview);
	const repurchases = reviews.flatMap((review) =>
		review.repurchasePotential === undefined ? [] : [review.repurchasePotential]
	);
	const favorites = reviews.filter((review) => review.favorite !== undefined);
	const favoriteCount = favorites.filter((review) => review.favorite).length;
	const scored = sodaReviews.map((review) => ({
		title: reviewDisplayName(review),
		slug: review.slug,
		value: reviewScore(review)
	}));
	const unitPrices = priced.flatMap((review) => {
		const volume = drinkVolumeMl(review);
		return volume === undefined
			? []
			: [
					{
						title: reviewDisplayName(review),
						slug: review.slug,
						value: (review.beerPriceKr! * 1000) / volume
					}
				];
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
			const prices = entries.filter((review) => isValidBeerPriceKr(review.beerPriceKr));
			const comparable = prices.filter((review) => drinkVolumeMl(review) !== undefined);
			return {
				brand,
				reviewCount: entries.length,
				priceReviewCount: prices.length,
				unitPriceReviewCount: comparable.length,
				averagePrice: average(prices.map((review) => review.beerPriceKr!)),
				averagePricePerLiter: average(
					comparable.map((review) => (review.beerPriceKr! * 1000) / drinkVolumeMl(review)!)
				),
				averageClPerKrona: average(comparable.map((review) => laskPerKrona(review)!))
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
		const concentrations: NutrientStatisticProduct[] = [];
		const totals: NutrientStatisticProduct[] = [];
		for (const review of reviews) {
			const amounts = nutrientAmounts(review[per100Ml], review[perContainer], review.volumeMl);
			const product = {
				title: reviewDisplayName(review),
				slug: review.slug,
				author: review.author,
				volumeMl: drinkVolumeMl(review)
			};
			if (
				amounts.per100Ml !== undefined &&
				Number.isFinite(amounts.per100Ml) &&
				amounts.per100Ml >= 0
			)
				concentrations.push({ ...product, value: amounts.per100Ml });
			if (
				amounts.perContainer !== undefined &&
				Number.isFinite(amounts.perContainer) &&
				amounts.perContainer >= 0
			)
				totals.push({ ...product, value: amounts.perContainer });
		}
		return {
			key,
			label,
			unit,
			per100MlCount: concentrations.length,
			perContainerCount: totals.length,
			highestPer100Ml: extremes(concentrations, 'max'),
			highestPerContainer: extremes(totals, 'max')
		};
	});
	return {
		totalReviews: reviews.length,
		productCount: new Set(reviews.map((review) => review.sodaId ?? review.slug)).size,
		brandCount: new Set(
			reviews.flatMap((review) => {
				const brand = review.beerBrand?.trim();
				return brand ? [reviewerKey(brand)] : [];
			})
		).size,
		sodaReviewCount: sodaReviews.length,
		averageSodaScore: average(scored.map((product) => product.value)),
		priceReviewCount: priced.length,
		averagePrice: average(priced.map((review) => review.beerPriceKr!)),
		totalRecordedSpend:
			priced.reduce((sum, review) => sum + Math.round(review.beerPriceKr! * 10), 0) / 10,
		unitPriceReviewCount: unitPrices.length,
		averagePricePerLiter: average(unitPrices.map((product) => product.value)),
		averageClPerKrona: average(priced.flatMap((review) => laskPerKrona(review) ?? [])),
		brands,
		repurchaseReviewCount: repurchases.length,
		averageRepurchasePotential: average(repurchases),
		favoriteReviewCount: favorites.length,
		favoriteCount,
		favoritePercentage: favorites.length ? (favoriteCount / favorites.length) * 100 : null,
		ratingAverages: SODA_RATING_METRICS.map(({ key }) => ({
			key,
			...ratingAverage((review) => review.sodaRatings?.[key])
		})),
		tastingAverages: [
			{
				label: 'Smakprofil',
				metrics: TASTING_PROFILE_METRICS.map((metric) => ({
					...metric,
					...ratingAverage((review) => review.sodaTasting?.profile[metric.key])
				}))
			},
			{
				label: 'Delbetyg',
				metrics: TASTING_SUBRATING_METRICS.map((metric) => ({
					...metric,
					...ratingAverage((review) =>
						metric.key === 'value'
							? review.sodaTasting?.extras.value
							: review.sodaTasting?.ratings[metric.key]
					)
				}))
			},
			{
				label: 'Övriga betyg',
				metrics: TASTING_OTHER_METRICS.map((metric) => ({
					...metric,
					...ratingAverage((review) => review.sodaTasting?.extras[metric.key])
				}))
			}
		],
		topRatedProducts: extremes(scored, 'max'),
		bestValueProducts: extremes(unitPrices, 'min'),
		mostExpensiveProducts: extremes(unitPrices, 'max'),
		nutrients
	};
}
