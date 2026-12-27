import { ApiConfiguration } from "@shared/api"
import { Mode } from "@shared/storage/types"
import { getModeSpecificFields } from "@/components/settings/utils/providerUtils"
import i18n from "@/i18n"

export function validateApiConfiguration(currentMode: Mode, apiConfiguration?: ApiConfiguration): string | undefined {
	if (apiConfiguration) {
		const { apiProvider, openAiModelId, togetherModelId, ollamaModelId, lmStudioModelId, vsCodeLmModelSelector } =
			getModeSpecificFields(apiConfiguration, currentMode)

		switch (apiProvider) {
			case "anthropic":
				if (!apiConfiguration.apiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "bedrock":
				if (!apiConfiguration.awsRegion) {
					return i18n.t("settings.validate.bedrockRegion")
				}
				break
			case "openrouter":
				if (!apiConfiguration.openRouterApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "vertex":
				if (!apiConfiguration.vertexProjectId || !apiConfiguration.vertexRegion) {
					return i18n.t("settings.validate.gcp")
				}
				break
			case "gemini":
				if (!apiConfiguration.geminiApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "openai-native":
				if (!apiConfiguration.openAiNativeApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "deepseek":
				if (!apiConfiguration.deepSeekApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "xai":
				if (!apiConfiguration.xaiApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "qwen":
				if (!apiConfiguration.qwenApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "doubao":
				if (!apiConfiguration.doubaoApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "mistral":
				if (!apiConfiguration.mistralApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "cline":
				break
			case "openai-codex":
				// Authentication is handled via OAuth, not API key
				// Validation happens at runtime in the handler
				break
			case "openai":
				if (
					!apiConfiguration.openAiBaseUrl ||
					(!apiConfiguration.openAiApiKey && !apiConfiguration.azureIdentity) ||
					!openAiModelId
				) {
					return i18n.t("settings.validate.baseModelId")
				}
				break
			case "requesty":
				if (!apiConfiguration.requestyApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "fireworks":
				if (!apiConfiguration.fireworksApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "together":
				if (!apiConfiguration.togetherApiKey || !togetherModelId) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "ollama":
				if (!ollamaModelId) {
					return i18n.t("settings.validate.modelId")
				}
				break
			case "lmstudio":
				if (!lmStudioModelId) {
					return i18n.t("settings.validate.modelId")
				}
				break
			case "vscode-lm":
				if (!vsCodeLmModelSelector) {
					return i18n.t("settings.validate.modelSelector")
				}
				break
			case "moonshot":
				if (!apiConfiguration.moonshotApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "nebius":
				if (!apiConfiguration.nebiusApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "asksage":
				if (!apiConfiguration.asksageApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "sambanova":
				if (!apiConfiguration.sambanovaApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "sapaicore":
				if (!apiConfiguration.sapAiCoreBaseUrl) {
					return i18n.t("settings.validate.baseUrlKey")
				}
				if (!apiConfiguration.sapAiCoreClientId) {
					return i18n.t("settings.validate.clientId")
				}
				if (!apiConfiguration.sapAiCoreClientSecret) {
					return i18n.t("settings.validate.clientSecret")
				}
				if (!apiConfiguration.sapAiCoreTokenUrl) {
					return i18n.t("settings.validate.authUrl")
				}
				break
			case "zai":
				if (!apiConfiguration.zaiApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "dify":
				if (!apiConfiguration.difyBaseUrl) {
					return i18n.t("settings.validate.baseUrl")
				}
				if (!apiConfiguration.difyApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "minimax":
				if (!apiConfiguration.minimaxApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
			case "hicap":
				if (!apiConfiguration.hicapApiKey) {
					return i18n.t("settings.validate.apiKey")
				}
				break
			case "wandb":
				if (!apiConfiguration.wandbApiKey) {
					return i18n.t("settings.validate.apiKeyOrProvider")
				}
				break
		}
	}
	return undefined
}
