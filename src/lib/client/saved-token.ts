import { isPublicationDate } from '../content/publication.js';
import { createPasskey, getPasskeyKey } from './passkey.js';
import { getBasePath } from '#lib/utils/site-paths.js';

const storageKey = () => `soda-github-v1:${getBasePath()}`;
const encoder = new TextEncoder();

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
	const material = await crypto.subtle.importKey(
		'raw',
		encoder.encode(passphrase),
		'PBKDF2',
		false,
		['deriveKey']
	);
	return crypto.subtle.deriveKey(
		{ name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' },
		material,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt']
	);
}

type StoredToken = { id?: number[]; bytes: number[]; expiresOn?: string };

function parseRecord(raw: string): StoredToken {
	const record: number[] | StoredToken = JSON.parse(raw);
	// Earlier passphrase records contain just the encrypted byte array.
	return Array.isArray(record) ? { bytes: record } : record;
}

export function savedTokenInfo() {
	try {
		const raw = localStorage.getItem(storageKey());
		if (raw === null) return;
		try {
			const { id, expiresOn } = parseRecord(raw);
			return { passkey: !!id, expiresOn: isPublicationDate(expiresOn) ? expiresOn : '' };
		} catch {
			// Keep the delete control available for unreadable records.
			return { passkey: false, expiresOn: '' };
		}
	} catch {
		// Storage may be disabled.
	}
}

export function updateExpiry(expiresOn: string) {
	const raw = localStorage.getItem(storageKey());
	if (!raw) return;
	const record = parseRecord(raw);
	localStorage.setItem(
		storageKey(),
		JSON.stringify({ ...record, expiresOn: expiresOn || undefined })
	);
}

export function forgetToken() {
	localStorage.removeItem(storageKey());
}

export async function saveToken(
	token: string,
	protection: { login: string } | { passphrase: string },
	signal: AbortSignal,
	expiresOn: string
) {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const previous = localStorage.getItem(storageKey());
	const { key, id } =
		'login' in protection
			? await createPasskey(protection.login, salt, signal)
			: { key: await deriveKey(protection.passphrase, salt), id: undefined };
	const encrypted = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv },
		key,
		encoder.encode(token)
	);
	signal.throwIfAborted();
	if (previous !== localStorage.getItem(storageKey())) throw new Error('Storage changed');
	const bytes = [...salt, ...iv, ...new Uint8Array(encrypted)];
	localStorage.setItem(
		storageKey(),
		JSON.stringify({ id, bytes, expiresOn: expiresOn || undefined })
	);
}

export async function unlockToken(passphrase: string, signal: AbortSignal) {
	const raw = localStorage.getItem(storageKey());
	if (!raw) throw new Error('Missing token');
	const record = parseRecord(raw);
	const bytes = new Uint8Array(record.bytes);
	const salt = bytes.slice(0, 16);
	const key = !record.id
		? await deriveKey(passphrase, salt)
		: await getPasskeyKey(new Uint8Array(record.id), salt, signal);
	const decrypted = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: bytes.slice(16, 28) },
		key,
		bytes.slice(28)
	);
	if (raw !== localStorage.getItem(storageKey())) throw new Error('Storage changed');
	return new TextDecoder().decode(decrypted);
}
