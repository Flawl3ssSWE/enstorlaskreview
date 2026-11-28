export const normalizeSodaName = (value: string) =>
	value
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLocaleLowerCase('sv')
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();

export function fullSodaName(title: string, brand = ''): string {
	const name = normalizeSodaName(title);
	const prefix = normalizeSodaName(brand);
	return !name || !prefix || name === prefix || name.startsWith(`${prefix} `)
		? title.trim()
		: `${brand.trim()} ${title.trim()}`;
}
