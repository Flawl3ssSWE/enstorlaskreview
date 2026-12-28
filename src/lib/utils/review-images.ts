import { REVIEW_IMAGE_WIDTHS } from '#lib/review-image-widths.js';
import { getBasePath } from '#lib/utils/site-paths.js';

/** Only published images have build-generated variants; editor blob URLs keep working. */
export function reviewImageVariants(src: string): { preview: string; srcset: string } | undefined {
	const prefix = `${getBasePath()}/images/`;
	if (!src.startsWith(prefix)) return;
	const filename = src.slice(prefix.length);
	if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*\.(?:jpg|jpeg|png|webp)$/.test(filename)) return;
	const path = `${getBasePath()}/image-variants/${filename}`;
	return {
		preview: `${path}/preview.webp`,
		srcset: REVIEW_IMAGE_WIDTHS.map((width) => `${path}/${width}.webp ${width}w`).join(', ')
	};
}
