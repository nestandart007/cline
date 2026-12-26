import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enCommon from "@/lib/i18n/locales/en/common.json";
import ruCommon from "@/lib/i18n/locales/ru/common.json";
import { DEFAULT_UI_LANGUAGE } from "@/lib/i18n/languages";

// Dictionaries are bundled so the webview works offline; the active language
// is synced from the stored UI language by <I18nProvider />.
if (!i18n.isInitialized) {
	void i18n.use(initReactI18next).init({
		resources: {
			en: { common: enCommon },
			ru: { common: ruCommon },
		},
		lng: DEFAULT_UI_LANGUAGE,
		fallbackLng: DEFAULT_UI_LANGUAGE,
		defaultNS: "common",
		interpolation: { escapeValue: false },
	});
}

export default i18n;