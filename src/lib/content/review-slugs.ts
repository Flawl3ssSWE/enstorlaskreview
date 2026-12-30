import type { ReviewContent } from '../types/bar-review';

// Redirects that predate storage of previous URLs in review JSON.
const legacySlugs = new Map([
	['nygarda-lagrad-julmust-humle-anton', 'nygarda-julmust-humle-anton'],
	['jula-julamust-sockerfri-anton', 'jula-humanist-anton']
]);

export function reviewSlugs(review: ReviewContent): string[] {
	const slugs = [review.slug, ...(review.previousSlugs ?? [])];
	for (const slug of [...slugs]) {
		const legacy = legacySlugs.get(slug);
		if (legacy) slugs.push(legacy);
	}
	return slugs;
}

export function previousSlugsForEdit(review: ReviewContent, slug: string) {
	return slug === review.slug
		? review.previousSlugs
		: [...(review.previousSlugs ?? []), review.slug];
}
