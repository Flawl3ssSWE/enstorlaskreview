export interface ReviewStatisticProduct {
	title: string;
	slug: string;
	value: number;
}

export interface NutrientStatistic {
	key: 'caffeine' | 'protein' | 'carbohydrate';
	label: string;
	unit: 'mg' | 'g';
	per100MlCount: number;
	highestPer100Ml: ReviewStatisticProduct[];
}

export interface BrandStatistic {
	brand: string;
	reviewCount: number;
	unitPriceReviewCount: number;
	averagePricePerLiter: number | null;
	averageClPerKrona: number | null;
}

export interface PublicReviewStatistics {
	totalReviews: number;
	productCount: number;
	priceReviewCount: number;
	totalRecordedSpend: number;
	totalVolumeMl: number;
	unitPriceReviewCount: number;
	brands: BrandStatistic[];
	favoriteReviewCount: number;
	favoriteCount: number;
	repurchases: Array<{
		label: string;
		count: number;
		likely: number;
	}>;
	topRatedProducts: ReviewStatisticProduct[];
	bestValueProducts: ReviewStatisticProduct[];
	mostExpensiveProducts: ReviewStatisticProduct[];
	nutrients: NutrientStatistic[];
}
