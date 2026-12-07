import { resolve } from '$app/paths';

export function getBasePath(): string {
	return resolve('/').slice(0, -1);
}
