"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	fetchProviderCatalog,
	subscribeToProviderCatalogInvalidation,
} from "@/lib/provider-model-catalog";

export function WebSearchProviderGuidance({
	onOpenModelProviders,
}: {
	onOpenModelProviders?: () => void;
}) {
	const { t } = useTranslation();
	const [readyProviders, setReadyProviders] = useState<string[] | null>(null);
	useEffect(() => {
		let generation = 0;
		const load = () => {
			const request = ++generation;
			void fetchProviderCatalog()
				.then((payload) => {
					if (request !== generation) return;
					setReadyProviders(
						(payload.providers ?? [])
							.filter(
								(provider) =>
									provider.enabled &&
									provider.modelTools?.includes("web_search"),
							)
							.map((provider) => provider.name),
					);
				})
				.catch(() => {
					// Preserve the last successful guidance during a temporary failure.
				});
		};
		const unsubscribe = subscribeToProviderCatalogInvalidation(load);
		load();
		return () => {
			generation++;
			unsubscribe();
		};
	}, []);
	if (readyProviders === null) return null;
	if (readyProviders.length > 0)
		return (
			<p className="text-xs text-muted-foreground">
				{t("settings.webSearchGuidance.readyWith", {
					providers: readyProviders.join(", "),
				})}
			</p>
		);
	return (
		<p className="text-xs text-amber-700 dark:text-amber-300">
			{t("settings.webSearchGuidance.noProviders")}{" "}
			{onOpenModelProviders ? (
				<button
					type="button"
					className="underline underline-offset-2 hover:text-foreground"
					onClick={onOpenModelProviders}
				>
					{t("settings.webSearchGuidance.connectProvider")}
				</button>
			) : (
				t("settings.webSearchGuidance.connectProviderInSettings")
			)}{" "}
			{t("settings.webSearchGuidance.thatSupportsIt")}
		</p>
	);
}
