import { openAiModelInfoSafeDefaults } from "@shared/api"
import type { Mode } from "@shared/storage/types"
import { isClaudeOpusAdaptiveThinkingModel } from "@shared/utils/reasoning-support"
import { useTranslation } from "react-i18next"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useProviderConfig } from "@/hooks/useProviderConfig"
import { useProviderModelSelection } from "@/hooks/useProviderModelSelection"
import { useStaticProviderSelection } from "@/hooks/useStaticProviderSelection"
import { ApiKeyField } from "../common/ApiKeyField"
import { BaseUrlField } from "../common/BaseUrlField"
import { ModelInfoView } from "../common/ModelInfoView"
import { ModelSelector } from "../common/ModelSelector"
import { RemotelyConfiguredInputWrapper } from "../common/RemotelyConfiguredInputWrapper"
import ReasoningEffortSelector from "../ReasoningEffortSelector"
import { type ReasoningEffortSelection, reasoningEffortPatch } from "../utils/reasoningEffort"
import { useProviderApiKeyField } from "../utils/useProviderApiKeyField"

const PROVIDER_ID = "anthropic"

/**
 * Props for the AnthropicProvider component
 */
interface AnthropicProviderProps {
	showModelOptions: boolean
	isPopup?: boolean
	currentMode: Mode
}

/**
 * The Anthropic provider configuration component
 */
export const AnthropicProvider = ({ showModelOptions, isPopup, currentMode }: AnthropicProviderProps) => {
	const { t } = useTranslation()
	const { apiConfiguration, remoteConfigSettings } = useExtensionState()
	const { config, write, commitSelection, reasoningEffort } = useProviderConfig(PROVIDER_ID)

	// Get the normalized configuration
	const {
		models,
		defaultModelId,
		selectedModelId: legacySelectedModelId,
		selectedModelInfo: legacySelectedModelInfo,
		hideUsageCost,
	} = useStaticProviderSelection(PROVIDER_ID, apiConfiguration, currentMode)
	const { selectedModelId, selectedModelInfo, commitModelSelection } = useProviderModelSelection(PROVIDER_ID, currentMode, {
		models,
		defaultModelId: defaultModelId || legacySelectedModelId,
		config,
		commitSelection,
		fallbackModelInfo: legacySelectedModelInfo,
	})
	const { savedApiKeyMask, handleApiKeyChange } = useProviderApiKeyField({
		apiKeyLength: config?.apiKeyLength,
		providerName: "Anthropic",
		write,
	})
	const isAdaptiveThinkingModel = isClaudeOpusAdaptiveThinkingModel(selectedModelId)

	const handleBaseUrlChange = (value: string) => {
		void write({ baseUrl: value }).catch((err) => console.error("Failed to update Anthropic base URL:", err))
	}
	const handleBaseUrlClear = async () => {
		try {
			await write({ baseUrl: "" })
		} catch (error) {
			console.error("Failed to clear Anthropic base URL:", error)
			throw error
		}
	}

	const handleModelChange = (modelId: string) => {
		if (!modelId) {
			return
		}

		const fallbackModelId = defaultModelId || Object.keys(models)[0] || modelId
		const modelInfo = models[modelId] ?? models[fallbackModelId] ?? selectedModelInfo ?? openAiModelInfoSafeDefaults

		void commitModelSelection({ modelId, modelInfo }).catch((err) =>
			console.error("Failed to commit Anthropic model selection:", err),
		)
	}

	const handleReasoningEffortChange = (effort: ReasoningEffortSelection) => {
		void write(reasoningEffortPatch(effort)).catch((err) =>
			console.error("Failed to update Anthropic reasoning effort:", err),
		)
	}

	return (
		<div>
			<ApiKeyField
				initialValue={savedApiKeyMask}
				onChange={handleApiKeyChange}
				providerName="Anthropic"
				signupUrl="https://console.anthropic.com/settings/keys"
			/>

			<RemotelyConfiguredInputWrapper hidden={remoteConfigSettings?.anthropicBaseUrl === undefined}>
				<BaseUrlField
					disabled={!!remoteConfigSettings?.anthropicBaseUrl}
					initialValue={config?.baseUrl}
					label={t("settings.providers.useCustomBaseUrl")}
					onChange={handleBaseUrlChange}
					onClear={handleBaseUrlClear}
					placeholder={t("settings.providers.anthropic.defaultUrlPlaceholder")}
					showLockIcon={!!remoteConfigSettings?.anthropicBaseUrl}
				/>
			</RemotelyConfiguredInputWrapper>

			{showModelOptions && (
				<>
					<ModelSelector
						label={t("settings.providers.model")}
						models={models}
						onChange={(e) => handleModelChange(e.target.value)}
						selectedModelId={selectedModelId}
					/>

					{isAdaptiveThinkingModel ? (
						<ReasoningEffortSelector
							allowedEfforts={["none", "low", "medium", "high", "xhigh"] as const}
							currentMode={currentMode}
							description={t("settings.providers.anthropic.adaptiveThinkingDesc")}
							label={t("settings.providers.adaptiveThinking")}
							onEffortChange={handleReasoningEffortChange}
							value={reasoningEffort}
						/>
					) : selectedModelInfo.supportsReasoning === true ? (
						<ReasoningEffortSelector
							currentMode={currentMode}
							description={t("settings.providers.extendedThinkingDesc")}
							onEffortChange={handleReasoningEffortChange}
							value={reasoningEffort}
						/>
					) : null}

					<ModelInfoView
						hideUsageCost={hideUsageCost}
						isPopup={isPopup}
						modelInfo={selectedModelInfo}
						selectedModelId={selectedModelId}
					/>
				</>
			)}
		</div>
	)
}
