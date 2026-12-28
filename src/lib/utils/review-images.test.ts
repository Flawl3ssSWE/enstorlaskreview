import { expect, it, vi } from 'vitest';
vi.mock('$app/paths', () => ({ resolve: () => '/enstorlaskreview/' }));
import { reviewImageVariants } from './review-images';

it('uses the configured repository path for every generated variant', () => {
	expect(reviewImageVariants('/enstorlaskreview/images/test-bar.png')).toEqual({
		preview: '/enstorlaskreview/image-variants/test-bar.png/preview.webp',
		srcset: [360, 480, 720, 960]
			.map((width) => `/enstorlaskreview/image-variants/test-bar.png/${width}.webp ${width}w`)
			.join(', ')
	});
});

it.each([
	'blob:local-editor-preview',
	'/enstorlaskreview/images/../private.png',
	'https://example.com/photo.webp',
	'/images/test-bar.png',
	'/enstorlaskreview/images/a.png?private=true'
])('does not create variant URLs for %s', (src) => {
	expect(reviewImageVariants(src)).toBeUndefined();
});
