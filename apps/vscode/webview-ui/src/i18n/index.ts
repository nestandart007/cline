import i18n from "i18next"
import { initReactI18next } from "react-i18next"
import { DEFAULT_UI_LANGUAGE } from "./languages"
import enCommon from "./locales/en/common.json"
import ruCommon from "./locales/ru/common.json"

/**
 * Singleton i18next instance for the Cline webview.
 *
 * Dictionaries are bundled synchronously so the first render is already
 * translated; no suspense or async loading is required.
 */
i18n.use(initReactI18next).init({
	resources: {
		en: { common: enCommon },
		ru: { common: ruCommon },
	},
	lng: DEFAULT_UI_LANGUAGE,
	fallbackLng: DEFAULT_UI_LANGUAGE,
	defaultNS: "common",
	interpolation: {
		// React already escapes rendered values.
		escapeValue: false,
	},
})

export default i18n
