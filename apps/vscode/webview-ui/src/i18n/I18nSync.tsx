import { type ReactNode, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { DEFAULT_UI_LANGUAGE, isSupportedUiLanguage } from "./languages"

/**
 * Keeps the active i18next language in sync with the persisted `uiLanguage`
 * extension state. Unsupported or missing values fall back to the default
 * language. Must be rendered inside `ExtensionStateContextProvider`.
 */
export function I18nSync({ children }: { children: ReactNode }) {
	const { i18n } = useTranslation()
	const { uiLanguage } = useExtensionState()

	const nextLanguage = uiLanguage && isSupportedUiLanguage(uiLanguage) ? uiLanguage : DEFAULT_UI_LANGUAGE

	useEffect(() => {
		if (i18n.language !== nextLanguage) {
			void i18n.changeLanguage(nextLanguage)
		}
	}, [i18n, nextLanguage])

	return <>{children}</>
}
