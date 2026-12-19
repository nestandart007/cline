"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { isUiLanguage, UI_LANGUAGES } from "@/lib/i18n/languages";
import {
	readStoredUiLanguage,
	setStoredUiLanguage,
	subscribeToUiLanguage,
} from "@/lib/ui-language";

export function UiLanguageSetting() {
	const { t } = useTranslation();
	const [language, setLanguage] = useState(() => readStoredUiLanguage());

	useEffect(() => subscribeToUiLanguage(setLanguage), []);

	return (
		<div className="flex py-4 items-center justify-between gap-5 border-b max-[720px]:flex-col max-[720px]:items-stretch max-[720px]:py-4">
			<div className="flex flex-col gap-1">
				<p className="text-base font-semibold text-foreground">
					{t("settings.general.language.title")}
				</p>
				<p className="text-sm text-muted-foreground">
					{t("settings.general.language.description")}
				</p>
			</div>
			<Select
				onValueChange={(value) => {
					if (isUiLanguage(value)) {
						setStoredUiLanguage(value);
					}
				}}
				value={language}
			>
				<SelectTrigger
					aria-label={t("settings.general.language.title")}
					className="w-40"
				>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{UI_LANGUAGES.map((uiLanguage) => (
						<SelectItem key={uiLanguage.id} value={uiLanguage.id}>
							{uiLanguage.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}