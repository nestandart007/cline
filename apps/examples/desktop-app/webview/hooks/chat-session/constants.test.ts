// @vitest-environment jsdom

import { GENERATED_CLINE_RECOMMENDED_MODELS } from "@cline/llms/browser";
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/lib/desktop-client", () => ({ desktopClient: { invoke } }));

async function load() {
	vi.resetModules();
	return await import("./constants");
}

describe("live Cline default model", () => {
	beforeEach(() => {
		invoke.mockReset();
		window.localStorage.clear();
	});

	it("starts on the bundled free model and never waits on the feed", async () => {
		invoke.mockReturnValue(new Promise(() => {}));
		const c = await load();
		void c.loadLiveClineDefaultModelId();
		expect(c.getInitialChatConfig("local").model).toBe(
			GENERATED_CLINE_RECOMMENDED_MODELS.free?.[0]?.id,
		);
	});

	it("uses the live feed's first free model once it arrives", async () => {
		invoke.mockResolvedValue({ free: [{ id: "cline-free/live" }] });
		const c = await load();
		await c.loadLiveClineDefaultModelId();
		expect(c.getInitialChatConfig("local").model).toBe("cline-free/live");
	});

	it("keeps the bundled default when the feed fails", async () => {
		invoke.mockRejectedValue(new Error("offline"));
		const c = await load();
		expect(await c.loadLiveClineDefaultModelId()).toBeUndefined();
		expect(c.isUntouchedDefaultModel(c.getInitialChatConfig("local"))).toBe(
			true,
		);
	});

	it("does not treat a remembered model as untouched", async () => {
		const c = await load();
		const { writeModelSelectionStorageToWindow } = await import(
			"@/lib/model-selection"
		);
		writeModelSelectionStorageToWindow({
			lastProvider: "cline",
			lastModelByProvider: { cline: "x/y" },
		});
		expect(c.isUntouchedDefaultModel(c.getInitialChatConfig("local"))).toBe(
			false,
		);
	});

	it("does not treat a saved cloud model as untouched", async () => {
		const c = await load();
		const { writeModelSelectionStorageToWindow } = await import(
			"@/lib/model-selection"
		);
		writeModelSelectionStorageToWindow(
			{
				lastProvider: "cline",
				lastModelByProvider: {
					cline: GENERATED_CLINE_RECOMMENDED_MODELS.free?.[0]?.id ?? "",
				},
			},
			"cloud",
		);
		const cloud = c.getInitialChatConfig("local", { executionTarget: "cloud" });
		expect(c.isUntouchedDefaultModel(cloud)).toBe(false);
	});
});

describe("local-first default for new chats", () => {
	beforeEach(() => {
		window.localStorage.clear();
	});

	async function writeSelection(
		lastProvider: string,
		lastModelByProvider: Record<string, string>,
	) {
		const { writeModelSelectionStorageToWindow } = await import(
			"@/lib/model-selection"
		);
		writeModelSelectionStorageToWindow({ lastProvider, lastModelByProvider });
	}

	it("prefers the remembered local model over the last cloud pick", async () => {
		const c = await load();
		await writeSelection("anthropic", {
			anthropic: "claude-x",
			ollama: "qwen3:14b",
		});
		const config = c.getInitialChatConfig("local");
		expect(config.provider).toBe("ollama");
		expect(config.model).toBe("qwen3:14b");
	});

	it("prefers ollama over lmstudio when both are remembered", async () => {
		const c = await load();
		await writeSelection("cline", {
			cline: "x/y",
			lmstudio: "qwen/qwen3.8-27b",
			ollama: "qwen3:14b",
		});
		const config = c.getInitialChatConfig("local");
		expect(config.provider).toBe("ollama");
		expect(config.model).toBe("qwen3:14b");
	});

	it("keeps the remembered pick when no local model is remembered", async () => {
		const c = await load();
		await writeSelection("anthropic", { anthropic: "claude-x" });
		const config = c.getInitialChatConfig("local");
		expect(config.provider).toBe("anthropic");
		expect(config.model).toBe("claude-x");
	});

	it("treats an empty remembered local model as absent", async () => {
		const c = await load();
		await writeSelection("anthropic", {
			anthropic: "claude-x",
			ollama: "  ",
		});
		const config = c.getInitialChatConfig("local");
		expect(config.provider).toBe("anthropic");
		expect(config.model).toBe("claude-x");
	});

	it("prefers a remembered BYOK model on a local server over the last pick", async () => {
		const c = await load();
		const { cacheLocalProviderIds } = await import("@/lib/local-provider-ids");
		cacheLocalProviderIds(["openai-compatible"]);
		await writeSelection("anthropic", {
			anthropic: "claude-x",
			"openai-compatible": "qwen2.5-coder:32b",
		});
		const config = c.getInitialChatConfig("local");
		expect(config.provider).toBe("openai-compatible");
		expect(config.model).toBe("qwen2.5-coder:32b");
	});

	it("does not treat a BYOK provider as local without a local base URL", async () => {
		const c = await load();
		await writeSelection("openai-compatible", {
			"openai-compatible": "gpt-oss:120b",
		});
		const config = c.getInitialChatConfig("local");
		expect(config.provider).toBe("openai-compatible");
		expect(config.model).toBe("gpt-oss:120b");
	});

	it("leaves cloud sessions on the cloud model", async () => {
		const c = await load();
		await writeSelection("anthropic", {
			anthropic: "claude-x",
			ollama: "qwen3:14b",
		});
		const config = c.getInitialChatConfig("local", {
			executionTarget: "cloud",
		});
		expect(config.executionTarget).toBe("cloud");
		expect(config.provider).toBe("cline");
	});
});
