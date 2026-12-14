import { building } from '$app/env';
import { loadReviewCollection as readCollection } from './content';

export { reviewImageDirectory } from './content';

// Prerender requests can overlap. Share the in-flight validation only within this build.
let snapshot: ReturnType<typeof readCollection> | undefined;

export function loadReviewCollection() {
	if (!building) return readCollection();
	return (snapshot ??= readCollection());
}

export async function loadReviews() {
	return (await loadReviewCollection()).reviews;
}
