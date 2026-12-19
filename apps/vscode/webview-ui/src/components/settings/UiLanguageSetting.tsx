import React from "react"
import { useTranslation } from "react-i18next"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { DEFAULT_UI_LANGUAGE, UI_LANGUAGES } from "@/i18n/languages"
import { updateSetting } from "./utils/settingsHandlers"

const UiLanguageSetting: React.FC = () => {
	const { uiLanguage } = useExtensionState()
	const { t } = useTranslation()

	return (
		<div>
			<label className="block mb-1 text-base font-medium" htmlFor="ui-language-dropdown">
				{t("settings.uiLanguage.title")}
			</label>
			<Select
				onValueChange={(newLanguage) => updateSetting("uiLanguage", newLanguage)}
				value={uiLanguage || DEFAULT_UI_LANGUAGE}>
				<SelectTrigger className="w-full" id="ui-language-dropdown">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{UI_LANGUAGES.map(({ code, label }) => (
						<SelectItem key={code} value={code}>
							{label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<p className="text-sm text-description mt-1">{t("settings.uiLanguage.description")}</p>
		</div>
	)
}

export default React.memo(UiLanguageSetting)
