/**
 * Supported UI languages for the desktop app. Add a new entry here plus a
 * matching locales/<id>/common.json dictionary to extend the list.
 */
export const UI_LANGUAGES = [
	{ id: "en", label: "English" },
	{ id: "ru", label: "Русский" },
] as const;

export type UiLanguage = (typeof UI_LANGUAGES)[number]["id"];

export const DEFAULT_UI_LANGUAGE: UiLanguage = "en";

export function isUiLanguage(value: unknown): value is UiLanguage {
	return (
		typeof value === "string" &&
		(UI_LANGUAGES as readonly { id: string }[]).some(
			(language) => language.id === value,
		)
	);
}