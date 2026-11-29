import { expect, it } from 'vitest';
import fixture from '../../../tests/fixtures/content/schemalagd-testlask.json';
import { isPublished, publicationDay, publishedAt } from './publication';
import { serializeReviewsRss } from './rss';
import { serializeSitemap } from './seo';
import { validateReview } from './validation';

const filename = `${fixture.slug}.json`;

it.each([
	['2099-06-14T21:59:59Z', '2099-06-14T22:00:00Z', '2099-06-15'],
	['2099-12-14T22:59:59Z', '2099-12-14T23:00:00Z', '2099-12-15']
])('releases the review at Stockholm midnight after %s', (before, midnight, publishOn) => {
	const review = validateReview({ ...fixture, publishOn }, filename);
	expect(isPublished(review, publicationDay(Date.parse(before)))).toBe(false);
	expect(isPublished(review, publicationDay(Date.parse(midnight)))).toBe(true);
	expect(Date.parse(publishedAt(review))).toBe(Date.parse(midnight));
});

it.each(['2099-02-29', '2099-06-31', '2099-6-15', '2099-06-15T00:00:00Z', null])(
	'rejects invalid day %s',
	(publishOn) => {
		expect(() => validateReview({ ...fixture, publishOn }, filename)).toThrow('Publiceringsdatum');
	}
);

it('keeps queued reviews out of build-time files until their scheduled day', () => {
	const review = validateReview(fixture, filename);
	const immediate = { ...review, publishOn: undefined, slug: 'testlask-idag' };
	const reviews = [review, immediate];
	expect(isPublished(immediate, '2099-06-14')).toBe(true);
	expect(publishedAt(immediate)).toBe(immediate.createdAt);
	for (const serialize of [serializeReviewsRss, serializeSitemap]) {
		const before = serialize(reviews, '/enstorlaskreview', '2099-06-14');
		expect(before).toContain('/testlask-idag/');
		expect(before).not.toContain(`/${review.slug}/`);
		expect(serialize(reviews, '/enstorlaskreview', '2099-06-15')).toContain(`/${review.slug}/`);
	}
	expect(serializeReviewsRss(reviews, '', '2099-06-15')).toContain(
		`<pubDate>${new Date('2099-06-14T22:00:00Z').toUTCString()}</pubDate>`
	);
});
