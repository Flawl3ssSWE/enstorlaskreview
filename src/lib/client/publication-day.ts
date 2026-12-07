import { createContext, onMount } from 'svelte';
import { publicationDay } from '#lib/content/publication.js';

export const [usePublicationDay, setPublicationDay] = createContext<() => string>();

export function watchPublicationDay(update: (day: string) => void) {
	onMount(() => {
		let timer: number;
		const refresh = () => {
			const now = Date.now();
			update(publicationDay(now));
			window.clearTimeout(timer);
			timer = window.setTimeout(refresh, 60000 - (now % 60000));
		};
		refresh();
		window.addEventListener('focus', refresh);
		return () => {
			window.clearTimeout(timer);
			window.removeEventListener('focus', refresh);
		};
	});
}
