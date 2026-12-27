import i18n from "@/lib/i18n";

/**
 * User-facing error strings thrown by the sidecar (backend). The sidecar does
 * not know the webview UI language, so these exact English messages are mapped
 * to i18n keys at display time. Unknown messages pass through unchanged, so
 * core runtime errors keep surfacing verbatim (deliberate non-target, see the
 * localization journal).
 *
 * Only apply at DISPLAY sites: logic that matches backend messages (for
 * example the `startsWith("Compaction is in progress")` guard in
 * use-chat-session.ts or `isCredentialFailure`) must run on the raw message.
 */
const BACKEND_MESSAGE_KEYS: Record<string, string> = {
	"Wait for all turns in this workspace to finish before restoring it":
		"backendErrors.workspaceRestoreBusy",
	"Cannot send a prompt while the session workspace is being restored":
		"backendErrors.workspaceRestoreSend",
	"Cannot compact while a response is in progress. Try again once the current turn finishes.":
		"backendErrors.compactWhileRunning",
	"No messages to compact.": "backendErrors.noMessagesToCompact",
	"Compaction is in progress. Stop it before sending another message.":
		"backendErrors.compactionInProgress",
	"A provider switch is already in progress":
		"backendErrors.providerSwitchInProgress",
};

export function localizeBackendMessage(message: string): string {
	const key = BACKEND_MESSAGE_KEYS[message];
	return key ? i18n.t(key) : message;
}
