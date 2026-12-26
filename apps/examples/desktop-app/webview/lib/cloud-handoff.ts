import {
	type CloudImageAttachmentErrorReason,
	cloudImageAttachmentError,
	isSupportedImageAttachment,
} from "@/lib/image-attachments";

type ParsedHandoffCommand = {
	nextCommand: string;
};

export type { HandoffResult } from "../../sidecar/cloud-handoff";

export type HandoffProgressPhase = "checking" | "provisioning" | "complete";

export const HANDOFF_PROGRESS_PHASES: readonly HandoffProgressPhase[] = [
	"checking",
	"provisioning",
	"complete",
];

export function parseHandoffCommand(
	input: string,
): ParsedHandoffCommand | null {
	const match = input.trim().match(/^\/cloud(?:\s+([\s\S]*))?$/i);
	if (!match) {
		return null;
	}
	return { nextCommand: (match[1] ?? "").trim() };
}

export type HandoffAttachmentError =
	| { kind: "nonImage"; fileName: string }
	| { kind: "imageLimit"; reason: CloudImageAttachmentErrorReason };

/** Language-neutral validation result; callers map it to localized copy. */
export function validateHandoffAttachments(
	files: readonly File[],
): HandoffAttachmentError | null {
	const nonImage = files.find((file) => !isSupportedImageAttachment(file));
	if (nonImage) {
		return { kind: "nonImage", fileName: nonImage.name };
	}
	const reason = cloudImageAttachmentError([...files]);
	return reason ? { kind: "imageLimit", reason } : null;
}

export function isExpectedHandoffSourceActive(
	expectedThreadId: string | undefined,
	activeThreadId: string,
	view: string,
): boolean {
	return (
		!expectedThreadId ||
		(expectedThreadId === activeThreadId && view === "chat")
	);
}
