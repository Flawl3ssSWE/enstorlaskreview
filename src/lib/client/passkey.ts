const random = () => crypto.getRandomValues(new Uint8Array(32));

export async function supportsPasskeys() {
	if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials)
		return false;
	// Older browsers may support PRF without advertising client capabilities.
	const capabilities = await PublicKeyCredential.getClientCapabilities?.().catch(() => undefined);
	return capabilities?.['extension:prf'] !== false;
}

async function importKey(output: BufferSource | undefined) {
	if (output?.byteLength !== 32) throw new Error('PRF unavailable');
	return crypto.subtle.importKey('raw', output, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function getPasskeyKey(id: BufferSource, salt: BufferSource, signal: AbortSignal) {
	const credential = await navigator.credentials.get({
		signal,
		publicKey: {
			challenge: random(),
			userVerification: 'required',
			allowCredentials: [{ type: 'public-key', id }],
			extensions: { prf: { eval: { first: salt } } }
		}
	});
	if (!(credential instanceof PublicKeyCredential)) throw new Error('Passkey unavailable');
	return importKey(credential.getClientExtensionResults().prf?.results?.first);
}

export async function createPasskey(login: string, salt: BufferSource, signal: AbortSignal) {
	const credential = await navigator.credentials.create({
		signal,
		publicKey: {
			challenge: random(),
			rp: { name: 'En Stor Läsk Review' },
			user: { id: random(), name: login, displayName: login },
			pubKeyCredParams: [
				{ type: 'public-key', alg: -7 },
				{ type: 'public-key', alg: -257 }
			],
			authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
			extensions: { prf: { eval: { first: salt } } }
		}
	});
	if (!(credential instanceof PublicKeyCredential)) throw new Error('Passkey unavailable');
	const prf = credential.getClientExtensionResults().prf;
	if (!prf?.enabled) throw new Error('PRF unavailable');
	// Some providers only evaluate PRF during authentication.
	const key = prf.results
		? await importKey(prf.results.first)
		: await getPasskeyKey(credential.rawId, salt, signal);
	return { key, id: [...new Uint8Array(credential.rawId)] };
}
