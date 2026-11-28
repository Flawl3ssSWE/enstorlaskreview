import { createContext, onMount } from 'svelte';
import { publicationDay } from '$lib/content/publication';

export const [usePublicationDay, setPublicationDay] = createContext<() => string>();

export function watchPublicationDay(update: (day: string) => void) {
	onMount(() => {
		const refresh = () => update(publicationDay());
		refresh();
		const timer = window.setInterval(refresh, 60000);
		window.addEventListener('focus', refresh);
		return () => {
			window.clearInterval(timer);
			window.removeEventListener('focus', refresh);
		};
	});
}
