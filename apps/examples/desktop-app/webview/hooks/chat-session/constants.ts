import { GENERATED_CLINE_RECOMMENDED_MODELS } from "@cline/llms/browser";
import {
	CLINE_DEFAULT_MODEL_ID,
	isClineProvider,
	LOCAL_RUNTIMES,
	type LocalRuntime,
} from "@cline/shared/browser";
import type { ChatSessionConfig } from "@/lib/chat-schema";
import { desktopClient } from "@/lib/desktop-client";
import {
	type ExecutionTarget,
	type ModelSelectionStorage,
	readExecutionTargetFromWindow,
	readModelSelectionStorageFromWindow,
} from "@/lib/model-selection";
import { normalizeProviderId } from "@/lib/provider-id";
import {
	LOCAL_WORKSPACE_ENVIRONMENT_ID,
	readWorkspaceSelectionFromWindow,
} from "@/lib/workspace-paths";

export const CHAT_TRANSPORT_UNAVAILABLE_MESSAGE =
	"Chat connection is unavailable. Reopen the app window to restore realtime chat.";
export const CHAT_WS_ENDPOINT_RETRY_ATTEMPTS = 60;
export const CHAT_WS_ENDPOINT_RETRY_DELAY_MS = 100;
export const CHAT_WS_RECONNECT_BASE_DELAY_MS = 300;
export const CHAT_WS_RECONNECT_MAX_DELAY_MS = 3000;
export const CHAT_WS_REQUEST_TIMEOUT_MS = 120000;
export { OAUTH_PROVIDER_IDS as OAUTH_MANAGED_PROVIDERS } from "@/lib/provider-connection";

const BUNDLED_DEFAULT_MODEL_ID =
	GENERATED_CLINE_RECOMMENDED_MODELS.free?.[0]?.id ?? CLINE_DEFAULT_MODEL_ID;

/** Local-runtime provider ids in LOCAL_RUNTIMES order (ollama, then lmstudio). */
const LOCAL_RUNTIME_IDS = Object.keys(LOCAL_RUNTIMES) as LocalRuntime[];

/**
 * The first local-runtime provider with a remembered model, in LOCAL_RUNTIMES
 * order. New chats prefer it over the last (possibly cloud) pick, so a fresh
 * session starts on the local model the user has been running.
 */
function rememberedLocalModelSelection(
	selection: ModelSelectionStorage,
): { provider: LocalRuntime; model: string } | undefined {
	for (const runtime of LOCAL_RUNTIME_IDS) {
		const model = selection.lastModelByProvider[runtime];
		if (model) {
			return { provider: runtime, model };
		}
	}
	return undefined;
}

let liveDefaultModelId: string | undefined;
let liveDefaultModelRequest: Promise<string | undefined> | undefined;

/**
 * Loads the live feed's first free model in the background. Never awaited by
 * the UI: callers keep the bundled default until it resolves, and it resolves
 * to undefined (keeping the bundled default) when the feed is unreachable.
 */
export function loadLiveClineDefaultModelId(): Promise<string | undefined> {
	liveDefaultModelRequest ??= desktopClient
		.invoke<{ free?: { id: string }[] }>("list_cline_recommended_models")
		.then((response) => {
			liveDefaultModelId = response?.free?.[0]?.id || undefined;
			return liveDefaultModelId;
		})
		.catch(() => undefined);
	return liveDefaultModelRequest;
}

/**
 * Whether `config` is still the untouched new-user default, so a late live
 * default may replace it without overriding anything the user chose.
 */
export function isUntouchedDefaultModel(config: ChatSessionConfig): boolean {
	return (
		config.provider === DEFAULT_CHAT_CONFIG.provider &&
		config.model === BUNDLED_DEFAULT_MODEL_ID &&
		// Cloud picks are stored under their own scope.
		!readModelSelectionStorageFromWindow(config.executionTarget)
			.lastModelByProvider[config.provider]
	);
}

export const DEFAULT_CHAT_CONFIG: ChatSessionConfig = {
	sessionId: undefined,
	executionTarget: "local",
	repoUrl: undefined,
	workspaceRoot: "",
	cwd: "",
	environmentId: LOCAL_WORKSPACE_ENVIRONMENT_ID,
	provider: "cline",
	// New users start on the first bundled free model.
	model: BUNDLED_DEFAULT_MODEL_ID,
	apiKey: process.env.CLINE_API_KEY || "",
	mode: "act",
	systemPrompt: undefined,
	maxIterations: undefined,
	thinking: undefined,
	reasoningEffort: undefined,
	enableTools: true,
	autoApproveTools: true,
	missionStepInterval: undefined,
	missionTimeIntervalMs: undefined,
};

export function getInitialChatConfig(
	environmentId: string,
	options?: { executionTarget?: ExecutionTarget },
): ChatSessionConfig {
	const selection = readModelSelectionStorageFromWindow();
	const workspaceSelection = readWorkspaceSelectionFromWindow(environmentId);
	const rememberedProvider = normalizeProviderId(selection.lastProvider);
	const rememberedModelForProvider = rememberedProvider
		? (selection.lastModelByProvider[rememberedProvider] ??
			selection.lastModelByProvider[selection.lastProvider.trim()])
		: undefined;
	const rememberedModelForDefaultProvider =
		selection.lastModelByProvider[DEFAULT_CHAT_CONFIG.provider];
	// Local-first: a remembered local-runtime model wins over the last pick,
	// so new sessions default to the local model rather than whatever cloud
	// provider was used most recently.
	const localSelection = rememberedLocalModelSelection(selection);
	const provider =
		localSelection?.provider ||
		rememberedProvider ||
		DEFAULT_CHAT_CONFIG.provider;
	const model =
		localSelection?.model ||
		rememberedModelForProvider ||
		(provider === DEFAULT_CHAT_CONFIG.provider
			? rememberedModelForDefaultProvider
			: undefined) ||
		(liveDefaultModelId ?? DEFAULT_CHAT_CONFIG.model);

	const local: ChatSessionConfig = {
		...DEFAULT_CHAT_CONFIG,
		environmentId,
		provider,
		model,
		workspaceRoot: workspaceSelection.lastWorkspace,
		cwd: workspaceSelection.lastWorkspace,
	};
	// Cloud preferences apply only to the local environment.
	const executionTarget =
		options?.executionTarget ??
		(environmentId === LOCAL_WORKSPACE_ENVIRONMENT_ID
			? readExecutionTargetFromWindow()
			: "local");
	if (executionTarget !== "cloud") {
		return local;
	}
	return {
		...local,
		executionTarget: "cloud",
		provider: DEFAULT_CHAT_CONFIG.provider,
		model: getInitialCloudModel(provider, model),
		workspaceRoot: "",
		cwd: "",
	};
}

/**
 * The Cloud model picked in the model picker, else the local Cline/ClinePass
 * model. Once the cloud catalog loads, the picker replaces a model it does not
 * offer with the first ClinePass model for local ClinePass users, else the
 * Cline default.
 */
export function getInitialCloudModel(
	localProvider: string,
	localModel: string,
): string {
	return (
		readModelSelectionStorageFromWindow("cloud").lastModelByProvider.cline ||
		(isClineProvider(localProvider) ? localModel : CLINE_DEFAULT_MODEL_ID)
	);
}
