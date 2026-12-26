import {
	DEFAULT_UI_LANGUAGE,
	isUiLanguage,
	UI_LANGUAGES,
	type UiLanguage,
} from "@/lib/i18n/languages";

export const UI_LANGUAGE_STORAGE_KEY = "cline.code.ui-language.v1";
export const UI_LANGUAGE_CHANGE_EVENT = "cline-ui-language-change";

/**
 * Runs from the document head before the webview paints. Keep this
 * self-contained: the browser executes it before the client bundle loads.
 */
export const UI_LANGUAGE_BOOTSTRAP_SCRIPT = `(() => {
	const supported = ${JSON.stringify(UI_LANGUAGES.map((language) => language.id))};
	let language = ${JSON.stringify(DEFAULT_UI_LANGUAGE)};

	try {
		const stored = window.localStorage.getItem(${JSON.stringify(UI_LANGUAGE_STORAGE_KEY)});
		if (stored !== null && supported.indexOf(stored) !== -1) {
			language = stored;
		}
	} catch {}

	document.documentElement.lang = language;
})();`;

export function readStoredUiLanguage(): UiLanguage {
	try {
		const stored = window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
		if (stored !== null && isUiLanguage(stored)) {
			return stored;
		}
	} catch {
		// Persistence is unavailable; fall back to the default below.
	}
	return DEFAULT_UI_LANGUAGE;
}

export function applyUiLanguage(language: UiLanguage): UiLanguage {
	document.documentElement.lang = language;
	window.dispatchEvent(
		new CustomEvent<UiLanguage>(UI_LANGUAGE_CHANGE_EVENT, {
			detail: language,
		}),
	);
	return language;
}

export function setStoredUiLanguage(language: UiLanguage): UiLanguage {
	try {
		window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, language);
	} catch {
		// Applying still works for this session when persistence is unavailable.
	}
	return applyUiLanguage(language);
}

export function subscribeToUiLanguage(
	onChange: (language: UiLanguage) => void,
): () => void {
	const handleChange = (event: Event) => {
		if (event instanceof CustomEvent && isUiLanguage(event.detail)) {
			onChange(event.detail);
		}
	};
	window.addEventListener(UI_LANGUAGE_CHANGE_EVENT, handleChange);
	return () =>
		window.removeEventListener(UI_LANGUAGE_CHANGE_EVENT, handleChange);
}

/**
 * Mirrors the UI language into the native Tauri shell. The tray menu and
 * tooltip are built in Rust and cannot read the webview's localStorage, so
 * the shell keeps its own copy of the language. Safe in sidecar/web mode:
 * a missing Tauri bridge is swallowed and the tray stays in its default
 * language.
 */
export function syncUiLanguageWithDesktop(language: UiLanguage): void {
	if (typeof window === "undefined") return;
	void import("@tauri-apps/api/core")
		.then(({ invoke }) => invoke("set_ui_language", { language }))
		.catch(() => {
			// No Tauri bridge (sidecar/web mode); nothing to sync.
		});
}