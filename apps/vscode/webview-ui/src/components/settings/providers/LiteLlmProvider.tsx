import { ModelInfo, openAiModelInfoSafeDefaults } from "@shared/api"
import { Mode } from "@shared/storage/types"
import { VSCodeButton, VSCodeLink } from "@vscode/webview-ui-toolkit/react"
import { RefreshCwIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useProviderConfig } from "@/hooks/useProviderConfig"
import { useProviderModelSelection } from "@/hooks/useProviderModelSelection"
import { useProviderModels } from "@/hooks/useProviderModels"
import { DebouncedTextField } from "../common/DebouncedTextField"
import { ModelAutocomplete } from "../common/ModelAutocomplete"
import { ModelInfoView } from "../common/ModelInfoView"
import { LockIcon, RemotelyConfiguredInputWrapper } from "../common/RemotelyConfiguredInputWrapper"
import ReasoningEffortSelector from "../ReasoningEffortSelector"
import { reasoningEffortPatch } from "../utils/reasoningEffort"
import { useProviderApiKeyField } from "../utils/useProviderApiKeyField"

const LITELLM_PROVIDER_ID = "litellm"

function customModelInfo(modelId: string): ModelInfo {
	return {
		...openAiModelInfoSafeDefaults,
		name: modelId,
	}
}

/**
 * Props for the LiteLlmProvider component
 */
interface LiteLlmProviderProps {
	showModelOptions: boolean
	isPopup?: boolean
	currentMode: Mode
}

export const LiteLlmProvider = ({ showModelOptions, isPopup, currentMode }: LiteLlmProviderProps) => {
	const { t } = useTranslation()
	const { remoteConfigSettings } = useExtensionState()
	const { models, defaultModelId, isLoading, isStale, error, refresh } = useProviderModels(LITELLM_PROVIDER_ID)
	const { config, write, commitSelection, reasoningEffort } = useProviderConfig(LITELLM_PROVIDER_ID)
	const { selectedModelId, selectedModelInfo, commitModelSelection } = useProviderModelSelection(
		LITELLM_PROVIDER_ID,
		currentMode,
		{
			models,
			defaultModelId,
			config,
			commitSelection,
			customModelInfo,
		},
	)
	const { savedApiKeyMask, handleApiKeyChange } = useProviderApiKeyField({
		apiKeyLength: config?.apiKeyLength,
		providerName: "LiteLLM",
		write,
	})

	const handleModelChange = (newModelId: string, modelInfo: ModelInfo | undefined) => {
		void commitModelSelection({
			modelId: newModelId,
			modelInfo: modelInfo ?? customModelInfo(newModelId),
		}).catch((err) => console.error("Failed to commit LiteLLM model selection:", err))
	}

	const onRefreshModels = async () => {
		await refresh()
	}

	// Writes are safe before the initial config read resolves: write() does not
	// depend on loaded config, and useProviderConfig drops the stale read
	// response. Gating on `config` here would silently discard text typed right
	// after the settings view mounts.
	const handleBaseUrlChange = (value: string) => {
		void write({ baseUrl: value }).catch((err) => console.error("Failed to update LiteLLM base URL:", err))
	}

	return (
		<div>
			<RemotelyConfiguredInputWrapper hidden={remoteConfigSettings?.liteLlmBaseUrl === undefined}>
				<DebouncedTextField
					disabled={remoteConfigSettings?.liteLlmBaseUrl !== undefined}
					initialValue={config?.baseUrl || ""}
					onChange={handleBaseUrlChange}
					placeholder={t("settings.providers.litellm.baseUrlPlaceholder")}
					style={{ width: "100%" }}
					type="text">
					<div className="flex items-center gap-2 mb-1">
						<span style={{ fontWeight: 500 }}>{t("settings.providers.baseUrlOptional")}</span>
						{remoteConfigSettings?.liteLlmBaseUrl !== undefined && <LockIcon />}
					</div>
				</DebouncedTextField>
			</RemotelyConfiguredInputWrapper>
			<RemotelyConfiguredInputWrapper hidden={!remoteConfigSettings?.configuredApiKeys?.litellm}>
				<DebouncedTextField
					disabled={remoteConfigSettings?.configuredApiKeys?.litellm}
					initialValue={savedApiKeyMask}
					onChange={handleApiKeyChange}
					placeholder={t("settings.providers.litellm.apiKeyPlaceholder")}
					style={{ width: "100%" }}
					type="password">
					<div className="flex items-center gap-2 mb-1">
						<span style={{ fontWeight: 500 }}>{t("settings.providers.apiKey")}</span>
						{remoteConfigSettings?.configuredApiKeys?.litellm && <LockIcon />}
					</div>
				</DebouncedTextField>
			</RemotelyConfiguredInputWrapper>
			{showModelOptions && (
				<>
					{isStale && <div role="status">{t("settings.providers.litellm.stale")}</div>}
					{error && <div role="alert">{error}</div>}
					<ModelAutocomplete
						label={t("settings.providers.model")}
						models={models}
						onChange={handleModelChange}
						placeholder={t("settings.providers.litellm.searchOrEnter")}
						selectedModelId={selectedModelId}
					/>
					<VSCodeButton
						className={`my-2 ${isLoading ? "animate-pulse" : ""}`}
						disabled={isLoading}
						onClick={onRefreshModels}>
						{isLoading ? (
							t("settings.providers.loading")
						) : (
							<>
								{t("settings.providers.litellm.refreshModels")} <RefreshCwIcon className="ml-1" />
							</>
						)}
					</VSCodeButton>

					{selectedModelInfo?.supportsReasoning && (
						<ReasoningEffortSelector
							currentMode={currentMode}
							description={t("settings.providers.extendedThinkingDesc")}
							onEffortChange={(effort) => {
								void write(reasoningEffortPatch(effort)).catch((err) =>
									console.error("Failed to update LiteLLM reasoning effort:", err),
								)
							}}
							value={reasoningEffort}
						/>
					)}

					<ModelInfoView isPopup={isPopup} modelInfo={selectedModelInfo} selectedModelId={selectedModelId} />
				</>
			)}
			<p
				style={{
					fontSize: "12px",
					marginTop: "5px",
					color: "var(--vscode-descriptionForeground)",
				}}>
				{t("settings.providers.litellm.thinkingBefore")}
				<VSCodeLink
					href="https://docs.litellm.ai/docs/reasoning_content"
					style={{ display: "inline", fontSize: "inherit" }}>
					{t("settings.providers.litellm.thinkingLink")}
				</VSCodeLink>
			</p>

			<p
				style={{
					fontSize: "12px",
					marginTop: "5px",
					color: "var(--vscode-descriptionForeground)",
				}}>
				{t("settings.providers.litellm.unifiedBefore")}
				<VSCodeLink href="https://docs.litellm.ai/docs/" style={{ display: "inline", fontSize: "inherit" }}>
					{t("settings.providers.litellm.quickstartGuide")}
				</VSCodeLink>
				{t("settings.providers.litellm.unifiedAfter")}
			</p>
		</div>
	)
}
