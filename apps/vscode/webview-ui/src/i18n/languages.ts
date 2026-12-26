export interface UiLanguageOption {
	/** Language code used as the i18next language key. */
	code: string
	/** Native label shown in the settings dropdown (never translated). */
	label: string
}

/**
 * Registry of UI languages supported by the webview.
 *
 * To add a new language:
 * 1. Add `locales/<code>/*.json` dictionary files.
 * 2. Register those resources in `i18n/index.ts`.
 * 3. Append an entry to `UI_LANGUAGES` below.
 */
export const UI_LANGUAGES: UiLanguageOption[] = [
	{ code: "en", label: "English" },
	{ code: "ru", label: "Русский" },
]

/** Language used when the persisted setting is unset or unsupported. */
export const DEFAULT_UI_LANGUAGE = "en"

export function isSupportedUiLanguage(code: string): boolean {
	return UI_LANGUAGES.some((language) => language.code === code)
}
