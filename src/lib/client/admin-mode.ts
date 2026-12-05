import { createContext, onMount } from 'svelte';

const storageKey = 'soda-admin-mode';

export const [useAdminMode, setAdminMode] = createContext<{
	enabled: () => boolean;
	toggle: () => void;
}>();

export function watchAdminMode(update: (enabled: boolean) => void) {
	onMount(() => {
		try {
			update(localStorage.getItem(storageKey) === 'true');
		} catch {
			// The mode can still be toggled for the current page session.
		}
		const sync = (event: StorageEvent) => {
			if (event.storageArea === localStorage && (event.key === storageKey || event.key === null))
				update(event.newValue === 'true');
		};
		window.addEventListener('storage', sync);
		return () => window.removeEventListener('storage', sync);
	});
}

export function saveAdminMode(enabled: boolean) {
	try {
		localStorage.setItem(storageKey, String(enabled));
	} catch {
		// The mode can still be toggled for the current page session.
	}
}
