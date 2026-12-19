/**
 * Settings navigation constants, split from settings-view.tsx so the sidebar
 * (always mounted) can reference section names without pulling the entire
 * settings module graph — providers, MCP, marketplace, schedules — into the
 * initial chat bundle. The heavy views load on demand via next/dynamic.
 */

import { isLocalRuntime } from "@cline/shared/browser";
import { readModelSelectionStorageFromWindow } from "@/lib/model-selection";
import { normalizeProviderId } from "@/lib/provider-id";

const ALL_SETTINGS_SECTIONS = [
	"General",
	"Account",
	"Local Models",
	"Providers",
	"Voice",
	"Keybindings",
	"Channels",
	"Schedules",
	"Import",
	"Remote",
	"Debug",
	"About",
] as const;

// Everything that decides where the chat's models come from lives under one
// "Provider" sidebar group, so users don't hunt across three pages.
export const PROVIDER_SECTIONS = [
	"Account",
	"Local Models",
	"Providers",
] as const;
export type ProviderSection = (typeof PROVIDER_SECTIONS)[number];

export function isProviderSection(
	section: SettingsSection,
): section is ProviderSection {
	return (PROVIDER_SECTIONS as readonly string[]).includes(section);
}

/** The Providers sub-page that manages the chat's current provider. */
export function readProviderSectionInUse(): ProviderSection {
	const provider = normalizeProviderId(
		readModelSelectionStorageFromWindow().lastProvider,
	);
	// Without a saved choice the chat uses the default Cline provider.
	if (!provider || provider === "cline" || provider === "cline-pass") {
		return "Account";
	}
	return isLocalRuntime(provider) ? "Local Models" : "Providers";
}

// Customize is the unified hub for everything that extends Cline — skills,
// MCP servers, plugins, rules, hooks, and tools. "Customize" is the installed
// inventory (labeled "Installed" in the sidebar group); "Marketplace" is the
// dedicated browse-and-install directory.
const ALL_CUSTOMIZATION_SECTIONS = ["Customize", "Marketplace"] as const;

export type SettingsSection =
	| (typeof ALL_SETTINGS_SECTIONS)[number]
	| (typeof ALL_CUSTOMIZATION_SECTIONS)[number];

// Sidebar/nav labels are i18n keys resolved against settings.sections in
// lib/i18n/locales/*/common.json. The Customize section is the installed
// inventory, so its row reads "Installed" next to the Marketplace row. The
// section identifiers themselves stay in English: they are also used as
// route/state values.
export const SETTINGS_SECTION_KEYS: Record<SettingsSection, string> = {
	General: "settings.sections.general",
	Account: "settings.sections.account",
	"Local Models": "settings.sections.localModels",
	Providers: "settings.sections.providers",
	Voice: "settings.sections.voice",
	Keybindings: "settings.sections.keybindings",
	Channels: "settings.sections.channels",
	Schedules: "settings.sections.schedules",
	Import: "settings.sections.import",
	Remote: "settings.sections.remote",
	Debug: "settings.sections.debug",
	About: "settings.sections.about",
	Customize: "settings.sections.installed",
	Marketplace: "settings.sections.marketplace",
};

// Provider-group sub-rows keep the compact sidebar labels ("Cline Account",
// "Local", "BYOK"), while the flat/collapsed nav shows plain section names.
export const PROVIDER_SECTION_LABEL_KEYS: Record<ProviderSection, string> = {
	Account: "settings.providerLabels.account",
	"Local Models": "settings.providerLabels.localModels",
	Providers: "settings.providerLabels.providers",
};

// Temporarily hidden from the sidebar. The views and routes still exist —
// remove a section from this set to surface it again.
const HIDDEN_SECTIONS: ReadonlySet<SettingsSection> = new Set(["Channels"]);

export const SETTINGS_SECTIONS = ALL_SETTINGS_SECTIONS.filter(
	(section) => !HIDDEN_SECTIONS.has(section),
);

export const CUSTOMIZATION_SECTIONS = ALL_CUSTOMIZATION_SECTIONS.filter(
	(section) => !HIDDEN_SECTIONS.has(section),
);
