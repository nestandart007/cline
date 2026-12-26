"use client";

import { LOCAL_RUNTIMES } from "@cline/shared/browser";
import type { Provider } from "@/lib/provider-schema";

/**
 * Which providers count as "local" for the new-chat default: the managed
 * runtimes (ollama, lmstudio) plus any BYOK provider whose base URL points at
 * a local server (localhost / loopback), e.g. vLLM or a self-hosted
 * OpenAI-compatible endpoint.
 */
const STORAGE_KEY = "cline.code.local-provider-ids.v1";

export const LOCAL_PROVIDER_IDS_CHANGED_EVENT =
	"cline:local-provider-ids-changed";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function isLocalProviderBaseUrl(baseUrl: string | undefined): boolean {
	if (!baseUrl) return false;
	try {
		const url = new URL(baseUrl);
		return LOCAL_HOSTNAMES.has(url.hostname.toLowerCase());
	} catch {
		return false;
	}
}

export function collectLocalProviderIds(
	providers: Provider[] | undefined,
): string[] {
	const ids = new Set<string>(Object.keys(LOCAL_RUNTIMES));
	for (const provider of providers ?? []) {
		if (isLocalProviderBaseUrl(provider.baseUrl)) ids.add(provider.id);
	}
	return [...ids];
}

function readPersisted(): Set<string> | null {
	if (typeof window === "undefined") return null;
	try {
		const raw = window.localStorage?.getItem(STORAGE_KEY);
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return null;
		const ids = parsed.filter(
			(id): id is string => typeof id === "string" && id.length > 0,
		);
		return ids.length > 0 ? new Set(ids) : null;
	} catch {
		return null;
	}
}

let cachedLocalProviderIds: Set<string> | null = readPersisted();

export function readCachedLocalProviderIds(): Set<string> | null {
	return cachedLocalProviderIds;
}

/**
 * Records the local-provider id set computed from a catalog payload. Managed
 * runtimes stay local even when the catalog forgets them. Returns true (and
 * notifies listeners) when the set changed.
 */
export function cacheLocalProviderIds(ids: string[]): boolean {
	const next = new Set(ids);
	for (const id of Object.keys(LOCAL_RUNTIMES)) next.add(id);
	const prev = cachedLocalProviderIds;
	const changed =
		!prev || prev.size !== next.size || [...next].some((id) => !prev.has(id));
	if (!changed) return false;
	cachedLocalProviderIds = next;
	if (typeof window === "undefined") return true;
	try {
		window.localStorage?.setItem(STORAGE_KEY, JSON.stringify([...next]));
	} catch {
		// Storage may be unavailable; the in-memory copy still covers the session.
	}
	window.dispatchEvent(new Event(LOCAL_PROVIDER_IDS_CHANGED_EVENT));
	return true;
}
