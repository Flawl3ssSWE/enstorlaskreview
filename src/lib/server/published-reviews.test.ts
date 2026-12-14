import { expect, it, vi } from 'vitest';
import { loadReviewCollection, loadReviews } from './published-reviews';
import { loadReviewCollection as readCollection } from './content';

const env = vi.hoisted(() => ({ building: false }));
vi.mock('$app/env', () => env);
vi.mock('./content', () => ({
	loadReviewCollection: vi.fn(async () => ({ reviews: [], imageReferences: [] })),
	reviewImageDirectory: vi.fn()
}));

it('shares one validation between prerender requests and reads fresh data in development', async () => {
	env.building = true;
	const [collection, reviews] = await Promise.all([loadReviewCollection(), loadReviews()]);
	expect(reviews).toBe(collection.reviews);
	expect(await loadReviewCollection()).toBe(collection);
	expect(readCollection).toHaveBeenCalledTimes(1);

	env.building = false;
	await loadReviews();
	await loadReviews();
	expect(readCollection).toHaveBeenCalledTimes(3);
});
