import { UxVerificationReportSchema } from "@cline/shared/browser";
import {
	buildToolSummary,
	type ToolActionLabel,
	type ToolAggregateLabel,
	type ToolSummary,
	type ToolSummaryLabels,
} from "@cline/ui/components/agent-chat/tool-summary";
import type { TFunction } from "i18next";
import { z } from "zod";
import type { ChatMessage } from "@/lib/chat-schema";

/**
 * Thin presentation layer between the desktop chat transcript and the shared
 * `@cline/ui` tool-summary module: it owns the app's tool-message payload
 * schema and hook-event conventions, then delegates label/detail/diff
 * construction to `buildToolSummary`.
 */
export type ToolPayload = {
	toolName?: string;
	input?: unknown;
	result?: unknown;
	isError?: boolean;
};

export function parseJsonString(value: string): unknown {
	try {
		return JSON.parse(value) as unknown;
	} catch {
		return value;
	}
}

export function normalizeDisplayValue(value: unknown): unknown {
	if (typeof value !== "string") {
		return value;
	}
	const trimmed = value.trim();
	if (
		(trimmed.startsWith("{") && trimmed.endsWith("}")) ||
		(trimmed.startsWith("[") && trimmed.endsWith("]"))
	) {
		return parseJsonString(trimmed);
	}
	return value;
}

export function formatToolValue(value: unknown): string {
	const normalized = normalizeDisplayValue(value);
	if (normalized == null) {
		return "";
	}
	if (typeof normalized === "string") {
		return normalized;
	}
	if (
		typeof normalized === "object" &&
		"error" in normalized &&
		typeof normalized.error === "string"
	) {
		return normalized.error;
	}
	try {
		return JSON.stringify(normalized, null, 2);
	} catch {
		return String(normalized);
	}
}

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	return value as Record<string, unknown>;
}

function recordString(
	record: Record<string, unknown> | null | undefined,
	key: string,
	fallback = "",
): string {
	const value = record?.[key];
	return typeof value === "string" && value.length > 0 ? value : fallback;
}

export function extractRunCommandOutput(value: unknown): string {
	const normalized = normalizeDisplayValue(value);
	if (typeof normalized === "string") return normalized;
	const records = Array.isArray(normalized)
		? normalized.map(asRecord).filter((record) => record !== null)
		: [asRecord(normalized)].filter((record) => record !== null);
	const includeCommand = records.length > 1;
	return records
		.map((record) => {
			const result = recordString(record, "result");
			const error = recordString(record, "error");
			const output = result || error;
			if (!output) return "";
			const query = recordString(record, "query");
			return includeCommand && query ? `$ ${query}\n${output}` : output;
		})
		.filter(Boolean)
		.join("\n\n");
}

/**
 * The final answer carried in a `submit_and_exit` call's input. Present as
 * soon as the call starts; the result merely echoes it back.
 */
export function extractSubmitSummaryText(payload: ToolPayload | null): string {
	const input = asRecord(normalizeDisplayValue(payload?.input));
	return recordString(input, "summary");
}

export function parseToolPayload(raw: string): ToolPayload | null {
	try {
		return JSON.parse(raw) as ToolPayload;
	} catch {
		return null;
	}
}

export type ToolPresentation = {
	message: ChatMessage;
	payload: ToolPayload | null;
	toolName: string;
	inProgress: boolean;
	summary: ToolSummary;
};

function parseToolMessage(message: ChatMessage) {
	const payload = parseToolPayload(message.content);
	const toolName = message.meta?.toolName || payload?.toolName || "tool";
	const hookEventName = message.meta?.hookEventName;
	const inProgress =
		hookEventName === "tool_call_start" ||
		hookEventName === "history_tool_use" ||
		(Boolean(payload) && payload?.result == null && !payload?.isError);
	return { payload, toolName, inProgress };
}

/**
 * Builds the localized tool-row label set for `buildToolSummary`. The SDK
 * module keeps English defaults for host-agnostic consumers; the desktop
 * feeds every phrase through `t()` so tool rows follow the app language.
 * Aggregate phrases own their full composition because Russian plural
 * agreement and word order differ from English.
 */
export function buildToolSummaryLabels(t: TFunction): ToolSummaryLabels {
	const pair = (
		inProgressKey: string,
		completedKey: string,
	): ToolActionLabel => ({
		inProgress: t(inProgressKey),
		completed: t(completedKey),
	});
	const aggregate = (
		completedKey: string,
		inProgressKey: string,
	): ToolAggregateLabel => ({
		format: (count, inProgress) =>
			inProgress ? t(inProgressKey, { count }) : t(completedKey, { count }),
	});
	return {
		fallback: {
			read: pair(
				"chat.toolSummary.readInProgress",
				"chat.toolSummary.readCompleted",
			),
			edit: pair(
				"chat.toolSummary.editInProgress",
				"chat.toolSummary.editCompleted",
			),
			command: pair(
				"chat.toolSummary.commandInProgress",
				"chat.toolSummary.commandCompleted",
			),
			search: pair(
				"chat.toolSummary.searchInProgress",
				"chat.toolSummary.searchCompleted",
			),
			web: pair(
				"chat.toolSummary.webFallbackInProgress",
				"chat.toolSummary.webFallbackCompleted",
			),
			spawn: pair(
				"chat.toolSummary.spawnInProgress",
				"chat.toolSummary.spawnCompleted",
			),
			skill: pair(
				"chat.toolSummary.skillInProgress",
				"chat.toolSummary.skillCompleted",
			),
			question: pair(
				"chat.toolSummary.questionFallbackInProgress",
				"chat.toolSummary.questionFallbackCompleted",
			),
			mcp: pair(
				"chat.toolSummary.mcpInProgress",
				"chat.toolSummary.mcpCompleted",
			),
		},
		read: {
			file: pair(
				"chat.toolSummary.readInProgress",
				"chat.toolSummary.readCompleted",
			),
			files: aggregate(
				"chat.toolSummary.readFilesCompleted",
				"chat.toolSummary.readFilesInProgress",
			),
		},
		command: {
			single: pair(
				"chat.toolSummary.commandInProgress",
				"chat.toolSummary.commandCompleted",
			),
			multiple: aggregate(
				"chat.toolSummary.commandsCompleted",
				"chat.toolSummary.commandsInProgress",
			),
		},
		search: {
			single: pair(
				"chat.toolSummary.searchInProgress",
				"chat.toolSummary.searchCompleted",
			),
			multiple: aggregate(
				"chat.toolSummary.searchesCompleted",
				"chat.toolSummary.searchesInProgress",
			),
		},
		web: {
			single: pair(
				"chat.toolSummary.webFetchInProgress",
				"chat.toolSummary.webFetchCompleted",
			),
			multiple: aggregate(
				"chat.toolSummary.linksCompleted",
				"chat.toolSummary.linksInProgress",
			),
		},
		edit: {
			create: pair(
				"chat.toolSummary.createInProgress",
				"chat.toolSummary.createCompleted",
			),
			delete: pair(
				"chat.toolSummary.deleteInProgress",
				"chat.toolSummary.deleteCompleted",
			),
			update: pair(
				"chat.toolSummary.editInProgress",
				"chat.toolSummary.editCompleted",
			),
			files: aggregate(
				"chat.toolSummary.editedFilesCompleted",
				"chat.toolSummary.editedFilesInProgress",
			),
			deletedDetail: (path) => t("chat.toolSummary.deletedDetail", { path }),
			applyPatch: pair(
				"chat.toolSummary.applyPatchInProgress",
				"chat.toolSummary.applyPatchCompleted",
			),
		},
		editor: {
			create: pair(
				"chat.toolSummary.createInProgress",
				"chat.toolSummary.createCompleted",
			),
			insert: pair(
				"chat.toolSummary.insertInProgress",
				"chat.toolSummary.insertCompleted",
			),
			edit: pair(
				"chat.toolSummary.editInProgress",
				"chat.toolSummary.editCompleted",
			),
		},
		spawn: pair(
			"chat.toolSummary.spawnInProgress",
			"chat.toolSummary.spawnCompleted",
		),
		skill: pair(
			"chat.toolSummary.skillInProgress",
			"chat.toolSummary.skillCompleted",
		),
		question: {
			asking: (question) => t("chat.toolSummary.questionAsking", { question }),
			asked: (question) => t("chat.toolSummary.questionAsked", { question }),
		},
	};
}

export function buildToolPresentation(
	message: ChatMessage,
	labels?: ToolSummaryLabels,
): ToolPresentation {
	const { payload, toolName, inProgress } = parseToolMessage(message);
	const summary = buildToolSummary(
		{
			toolName,
			input: payload?.input,
			result: payload?.result,
			isError: Boolean(payload?.isError),
			inProgress,
		},
		labels ? { labels } : undefined,
	);
	return { message, payload, toolName, inProgress, summary };
}

const PublicationSchema = z.object({
	files: z
		.array(
			z.union([
				z.object({
					path: z.string(),
					error: z.object({ code: z.string(), message: z.string() }),
				}),
				z.object({
					path: z.string(),
					artifactId: z.string().min(1),
					error: z.never().optional(),
				}),
			]),
		)
		.nonempty(),
});

export function parsePublishedArtifacts(value: unknown) {
	const parsed = PublicationSchema.safeParse(normalizeDisplayValue(value));
	return parsed.success ? parsed.data.files : undefined;
}

export type PublishedFile = z.infer<typeof PublicationSchema>["files"][number];

export type ReportedArtifacts = ReadonlyMap<string, ReadonlySet<string>>;

export function getReportedArtifacts(
	messages: ChatMessage[],
): ReportedArtifacts {
	const artifacts = new Map<string, Set<string>>();
	for (const message of messages) {
		if (
			!message.sessionId ||
			message.role !== "tool" ||
			!message.content.includes("ux_verification")
		)
			continue;
		const { payload, inProgress } = parseToolMessage(message);
		if (inProgress || payload?.isError) continue;
		const report = UxVerificationReportSchema.safeParse(
			normalizeDisplayValue(payload?.result),
		);
		if (!report.success) continue;
		for (const check of report.data.checks) {
			const source = check.screenshot?.source;
			if (source?.type !== "artifact") continue;
			let ids = artifacts.get(message.sessionId);
			if (!ids) {
				ids = new Set<string>();
				artifacts.set(message.sessionId, ids);
			}
			ids.add(source.artifactId);
		}
	}
	return artifacts;
}

export function getPublishedArtifacts(message: ChatMessage) {
	// Runs over every settled tool row on each stream flush; skip the parse for
	// unrelated rows.
	if (
		message.role !== "tool" ||
		!message.sessionId ||
		!message.content.includes("publish_artifacts")
	)
		return undefined;
	const { payload, toolName, inProgress } = parseToolMessage(message);
	return toolName === "publish_artifacts" && !inProgress && !payload?.isError
		? parsePublishedArtifacts(payload?.result)
		: undefined;
}

/** Recognize the semantic result, independently of the tool or agent producing it. */
export function isUxVerificationMessage(message: ChatMessage): boolean {
	if (message.role !== "tool" || !message.content.includes("ux_verification"))
		return false;
	const output = normalizeDisplayValue(
		parseToolPayload(message.content)?.result,
	);
	return Boolean(
		output &&
			typeof output === "object" &&
			"kind" in output &&
			output.kind === "ux_verification",
	);
}
