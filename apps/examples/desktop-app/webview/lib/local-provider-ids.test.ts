// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import {
	cacheLocalProviderIds,
	collectLocalProviderIds,
	isLocalProviderBaseUrl,
	readCachedLocalProviderIds,
} from "./local-provider-ids";

describe("isLocalProviderBaseUrl", () => {
	it("accepts loopback hosts", () => {
		expect(isLocalProviderBaseUrl("http://localhost:1234/v1")).toBe(true);
		expect(isLocalProviderBaseUrl("http://127.0.0.1:8000/v1")).toBe(true);
		expect(isLocalProviderBaseUrl("http://[::1]:1234/v1")).toBe(true);
	});

	it("rejects remote hosts and junk", () => {
		expect(isLocalProviderBaseUrl("https://api.openai.com/v1")).toBe(false);
		expect(isLocalProviderBaseUrl("http://192.168.1.10:1234")).toBe(false);
		expect(isLocalProviderBaseUrl("")).toBe(false);
		expect(isLocalProviderBaseUrl(undefined)).toBe(false);
		expect(isLocalProviderBaseUrl("not a url")).toBe(false);
	});
});

describe("collectLocalProviderIds", () => {
	it("always includes the managed runtimes plus local-base-URL providers", () => {
		expect(
			collectLocalProviderIds([
				{ id: "openai-compatible", baseUrl: "http://localhost:8080/v1" },
				{ id: "openai", baseUrl: "https://api.openai.com/v1" },
				{ id: "anthropic" },
			]),
		).toEqual(["ollama", "lmstudio", "openai-compatible"]);
	});

	it("tolerates a missing catalog", () => {
		expect(collectLocalProviderIds(undefined)).toEqual(["ollama", "lmstudio"]);
	});
});

describe("cacheLocalProviderIds", () => {
	it("keeps managed runtimes local and reports the first fill as changed", () => {
		expect(cacheLocalProviderIds(["openai-compatible"])).toBe(true);
		expect([...(readCachedLocalProviderIds() ?? [])].sort()).toEqual([
			"lmstudio",
			"ollama",
			"openai-compatible",
		]);
		// Same set again: no change, no event.
		expect(cacheLocalProviderIds(["openai-compatible"])).toBe(false);
	});

	it("drops a BYOK id once it stops pointing at a local server", () => {
		cacheLocalProviderIds(["openai-compatible"]); // ensure the id is cached
		expect(cacheLocalProviderIds(["ollama"])).toBe(true); // BYOK id drops out
		expect(readCachedLocalProviderIds()?.has("openai-compatible")).toBe(false);
	});
});
