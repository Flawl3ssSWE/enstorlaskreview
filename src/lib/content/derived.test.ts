import { describe, expect, it } from 'vitest';
import fixture from '../../../tests/fixtures/content/testbaren.json';
import sodaFixture from '../../../tests/fixtures/content/testsoda.json';
import otherSodaFixture from '../../../tests/fixtures/content/testsoda-robin.json';
import { validateReview } from './validation';
import { buildReviewMap, buildReviewStatistics } from './derived';
const review = validateReview(fixture, 'testbaren.json');
const soda = validateReview(sodaFixture, 'testsoda.json');
const otherSoda = validateReview(otherSodaFixture, 'testsoda-robin.json');
describe('public derived content', () => {
	it('handles empty statistics and a map without markers', () => {
		expect(buildReviewStatistics([])).toMatchObject({
			totalReviews: 0,
			productCount: 0,
			totalRecordedSpend: 0,
			totalVolumeMl: 0,
			brands: [],
			topRatedProducts: [],
			bestValueProducts: []
		});
		expect(buildReviewMap([])).toEqual({ totalReviews: 0, markers: [] });
	});
	it('counts one recorded purchase per independent review, including campaign prices and coauthors', () => {
		const statistics = buildReviewStatistics([
			{ ...soda, beerPriceKr: 10.1, coAuthors: ['Robin', 'Kim'], isOnSale: true },
			{ ...otherSoda, beerPriceKr: 20.2, isHappyHourPrice: true },
			{ ...review, beerPriceKr: undefined }
		]);
		expect(statistics.totalRecordedSpend).toBe(30.3);
		expect(statistics.priceReviewCount).toBe(2);
	});
	it('groups brands without case or whitespace differences and keeps missing data out of brand averages', () => {
		const statistics = buildReviewStatistics([
			{ ...soda, beerBrand: ' Pepsi ', beerPriceKr: 10, volumeMl: 250 },
			{ ...otherSoda, beerBrand: 'pepsi', beerPriceKr: 20, volumeMl: 1000 },
			{ ...review, beerBrand: 'PEPSI', beerPriceKr: undefined, volumeMl: 500 },
			{ ...review, slug: 'utan-volym', beerBrand: 'Pepsi', beerPriceKr: 30 },
			{ ...review, slug: 'utan-pris', beerBrand: 'Äpple', beerPriceKr: undefined },
			{ ...review, slug: 'utan-marke', beerBrand: '  ', beerPriceKr: 40 }
		]);
		expect(statistics.brands).toEqual([
			{
				brand: 'Pepsi',
				reviewCount: 4,
				unitPriceReviewCount: 2,
				averagePricePerLiter: 30,
				averageClPerKrona: 3.75
			},
			{
				brand: 'Äpple',
				reviewCount: 1,
				unitPriceReviewCount: 0,
				averagePricePerLiter: null,
				averageClPerKrona: null
			}
		]);
	});
	it('counts products once and uses soda scores without mixing in venue scores', () => {
		const statistics = buildReviewStatistics([
			{ ...soda, beerBrand: ' Pepsi ' },
			{ ...otherSoda, beerBrand: 'pepsi' },
			review
		]);
		expect(statistics).toMatchObject({
			totalReviews: 3,
			productCount: 2,
			totalVolumeMl: 1830,
			favoriteReviewCount: 2,
			favoriteCount: 1,
			priceReviewCount: 3,
			unitPriceReviewCount: 2
		});
		expect(statistics.topRatedProducts).toEqual([
			{ title: 'Pepsi Testläsk', slug: 'testsoda', value: 5 }
		]);
		expect(statistics.bestValueProducts).toEqual([
			{ title: 'pepsi Testläsk', slug: 'testsoda-robin', value: 20 }
		]);
	});
	it('only counts known sugar types and recorded repurchase intent, including zero', () => {
		const statistics = buildReviewStatistics([
			{ ...soda, sugarType: 'sugared', repurchasePotential: undefined },
			{ ...soda, sugarType: 'sugared', repurchasePotential: 3 },
			{ ...soda, sugarType: 'sugared', repurchasePotential: 4 },
			{ ...otherSoda, sugarType: 'sugar-free' },
			{ ...soda, sugarType: undefined },
			soda
		]);
		expect(statistics.repurchases).toEqual([
			{ label: 'Sockrad', count: 2, likely: 1 },
			{ label: 'Sockerfri', count: 2, likely: 1 }
		]);
	});
	it('excludes venue reviews and happy hour from comparisons while counting their spend', () => {
		const statistics = buildReviewStatistics([
			{ ...review, volumeMl: 100, isHappyHourPrice: false },
			{
				...soda,
				beerPriceKr: 45,
				volumeMl: 200,
				venueRatings: { atmosphere: 4, service: 3, selection: 2, cleanliness: 4, soundLevel: 3 }
			},
			{ ...soda, slug: 'happy-hour', beerPriceKr: 1, isHappyHourPrice: true },
			{
				...soda,
				slug: 'butik',
				beerBrand: 'Test',
				location: 'Göteborg',
				beerPriceKr: 20,
				volumeMl: 500,
				isKioskPrice: true
			},
			{ ...soda, slug: 'utan-pris', beerPriceKr: undefined }
		]);
		expect(statistics.totalRecordedSpend).toBe(131);
		expect(statistics.unitPriceReviewCount).toBe(1);
		expect(statistics.bestValueProducts).toEqual(statistics.mostExpensiveProducts);
		expect(statistics.mostExpensiveProducts).toMatchObject([{ slug: 'butik', value: 40 }]);
		expect(statistics.brands.find(({ brand }) => brand === 'Test')?.averagePricePerLiter).toBe(40);
	});
	it('preserves ranking ties in a stable order without changing the input', () => {
		const reviews = [soda, { ...soda, slug: 'andra', title: 'Andra' }];
		const statistics = buildReviewStatistics(reviews);
		expect(statistics.topRatedProducts.map(({ slug }) => slug)).toEqual(['andra', 'testsoda']);
		expect(statistics.bestValueProducts.map(({ slug }) => slug)).toEqual(['andra', 'testsoda']);
		expect(reviews[0].slug).toBe('testsoda');
	});
	it('keeps reviews without coordinates out of the map only', () => {
		const map = buildReviewMap([
			review,
			{ ...review, slug: 'unmapped', latitude: undefined, longitude: undefined }
		]);
		expect(map.totalReviews).toBe(2);
		expect(map.markers).toHaveLength(1);
		expect(map.markers[0]).toMatchObject({
			slug: 'testbaren',
			beerPriceKr: 65,
			isHappyHourPrice: true
		});
	});
	it('keeps kiosk price context on mapped reviews', () => {
		const map = buildReviewMap([{ ...review, isKioskPrice: true, isOnSale: true }]);
		expect(map.markers[0]).toMatchObject({ beerPriceKr: 65, isKioskPrice: true, isOnSale: true });
	});
	it('ranks nutrient concentrations regardless of package size', () => {
		const statistics = buildReviewStatistics([
			{
				...soda,
				slug: 'liten',
				volumeMl: 250,
				caffeineMgPer100Ml: 40,
				proteinGPerContainer: 15,
				carbohydrateGPer100Ml: 12
			},
			{
				...soda,
				slug: 'stor',
				volumeMl: 1000,
				caffeineMgPer100Ml: undefined,
				caffeineMgPerContainer: 200,
				proteinGPerContainer: 30,
				carbohydrateGPer100Ml: undefined,
				carbohydrateGPerContainer: 80
			}
		]);
		const caffeine = statistics.nutrients.find(({ key }) => key === 'caffeine')!;
		expect(caffeine.highestPer100Ml).toMatchObject([{ slug: 'liten', value: 40 }]);
		const protein = statistics.nutrients.find(({ key }) => key === 'protein')!;
		expect(protein.highestPer100Ml).toMatchObject([{ slug: 'liten', value: 6 }]);
		const carbohydrate = statistics.nutrients.find(({ key }) => key === 'carbohydrate')!;
		expect(carbohydrate.highestPer100Ml).toMatchObject([{ slug: 'liten', value: 12 }]);
		for (const nutrient of statistics.nutrients) {
			expect(nutrient.per100MlCount).toBe(2);
		}
	});
	it('keeps unknown nutrient amounts and unknown volumes out of the corresponding comparisons', () => {
		const statistics = buildReviewStatistics([
			{ ...review, slug: 'endast-total', caffeineMgPerContainer: 150 },
			{ ...review, slug: 'endast-koncentration', proteinGPer100Ml: 2 },
			{ ...review, slug: 'noll', carbohydrateGPer100Ml: 0, volumeMl: 330 },
			review
		]);
		expect(statistics.nutrients).toMatchObject([
			{
				key: 'caffeine',
				per100MlCount: 0,
				highestPer100Ml: []
			},
			{
				key: 'protein',
				per100MlCount: 1,
				highestPer100Ml: [{ slug: 'endast-koncentration', value: 2 }]
			},
			{
				key: 'carbohydrate',
				per100MlCount: 1,
				highestPer100Ml: [{ slug: 'noll', value: 0 }]
			}
		]);
	});
	it('preserves nutrient ties across entered bases without rounding comparisons or mutating reviews', () => {
		const reviews = [
			{ ...review, title: 'B', slug: 'b', caffeineMgPerContainer: 160, volumeMl: 500 },
			{ ...review, title: 'A', slug: 'a', caffeineMgPer100Ml: 32, volumeMl: 500 },
			{ ...review, title: 'C', slug: 'c', caffeineMgPer100Ml: 31.999, volumeMl: 500 }
		];
		const before = structuredClone(reviews);
		const caffeine = buildReviewStatistics(reviews).nutrients[0];
		expect(caffeine.highestPer100Ml.map(({ slug }) => slug)).toEqual(['a', 'b']);
		expect(reviews).toEqual(before);
		expect(
			buildReviewStatistics([]).nutrients.every(
				(nutrient) => nutrient.highestPer100Ml.length === 0 && nutrient.per100MlCount === 0
			)
		).toBe(true);
	});
	it('shows both extremes of liter prices and ignores reviews without a usable volume', () => {
		const statistics = buildReviewStatistics([
			{ ...soda, slug: 'billig', beerPriceKr: 10, volumeMl: 1000 },
			{ ...soda, slug: 'dyr', beerPriceKr: 25, volumeMl: 250 },
			{ ...soda, slug: 'utan-volym', beerPriceKr: 999, volumeMl: undefined }
		]);
		expect(statistics.bestValueProducts).toMatchObject([{ slug: 'billig', value: 10 }]);
		expect(statistics.mostExpensiveProducts).toMatchObject([{ slug: 'dyr', value: 100 }]);
		expect(buildReviewStatistics([]).mostExpensiveProducts).toEqual([]);
	});
});
