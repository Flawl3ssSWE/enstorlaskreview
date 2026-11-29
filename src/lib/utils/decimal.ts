export function parseDecimalInput(text: string): number | undefined {
	const normalized = text.trim().replace(',', '.');
	if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return undefined;
	const number = Number(normalized);
	return Number.isFinite(number) ? number : undefined;
}
