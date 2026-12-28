import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

import { REVIEW_IMAGE_WIDTHS } from '#lib/review-image-widths.js';

export const REVIEW_IMAGE_VARIANTS = [
	'preview.webp',
	...REVIEW_IMAGE_WIDTHS.map((width) => `${width}.webp`)
];

/** Preserve the entire frame: crop and zoom are shared with the original in the browser. */
export async function createImageVariant(
	bytes: Uint8Array,
	width: number,
	cacheDir?: string
): Promise<Uint8Array> {
	const resize = { width, withoutEnlargement: true };
	const webp = { quality: width <= 32 ? 40 : 78 };
	const encode = () =>
		sharp(bytes, { limitInputPixels: 40_000_000 }).rotate().resize(resize).webp(webp).toBuffer();
	if (!cacheDir) return encode();

	const key = createHash('sha256')
		.update(JSON.stringify(['rotate-v1', sharp.versions, resize, webp]))
		.update(bytes)
		.digest('hex');
	const path = join(cacheDir, key);
	// Bind the checksum to the input key so damaged or misplaced entries are rebuilt.
	const checksum = (data: Uint8Array) => createHash('sha256').update(key).update(data).digest();
	const cached = await readFile(path).catch(() => undefined);
	if (cached) {
		const image = cached.subarray(32);
		if (checksum(image).equals(cached.subarray(0, 32))) return image;
	}

	const image = await encode();
	await mkdir(cacheDir, { recursive: true });
	const temporary = join(cacheDir, randomUUID());
	await writeFile(temporary, Buffer.concat([checksum(image), image]));
	await rename(temporary, path);
	return image;
}
