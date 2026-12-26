"use client";

import { useEffect, useState } from "react";
import { I18nextProvider } from "react-i18next";

import i18n from "@/lib/i18n";
import { DEFAULT_UI_LANGUAGE, type UiLanguage } from "@/lib/i18n/languages";
import { readStoredUiLanguage, subscribeToUiLanguage, syncUiLanguageWithDesktop } from "@/lib/ui-language";

/**
 * Keeps the i18next instance in sync with the stored UI language. Mounted in
 * the root layout so every client component can call useTranslation().
 */
export function I18nProvider({ children }: { children: React.ReactNode }) {
	const [language, setLanguage] = useState<UiLanguage>(() =>
		typeof window === "undefined"
			? DEFAULT_UI_LANGUAGE
			: readStoredUiLanguage(),
	);

	useEffect(() => subscribeToUiLanguage(setLanguage), []);

	useEffect(() => {
		if (i18n.resolvedLanguage !== language) {
			void i18n.changeLanguage(language);
		}
	}, [language]);

	useEffect(() => {
		syncUiLanguageWithDesktop(language);
	}, [language]);

	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}