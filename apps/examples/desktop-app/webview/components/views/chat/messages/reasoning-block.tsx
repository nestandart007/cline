"use client";

import { ThinkingBlock } from "@cline/ui/components/agent-chat";
import { useTranslation } from "react-i18next";
import { MemoizedMarkdown } from "../../../ui/markdown";

/** The shared ThinkingBlock with the app's Markdown pipeline as its body. */
export function ReasoningBlock({
	content,
	durationMilliseconds,
	redacted,
	streaming = false,
}: {
	content: string;
	durationMilliseconds?: number;
	redacted: boolean;
	streaming?: boolean;
}) {
	const { t } = useTranslation();
	const displayContent =
		content || (redacted ? t("chat.reasoningBlock.redacted") : "");
	if (!displayContent) {
		return null;
	}

	// Mirror the shared ThinkingBlock's derived label so the trace row is
	// localized: "Thinking" while streaming or before a duration exists,
	// "Thought for Ns" once the duration is known.
	const seconds =
		durationMilliseconds === 0
			? 0
			: Math.max(1, Math.round((durationMilliseconds ?? 0) / 1000));
	const label =
		streaming || durationMilliseconds === undefined
			? t("chat.reasoningBlock.thinking")
			: t("chat.reasoningBlock.thoughtFor", { seconds });

	return (
		<ThinkingBlock
			className="my-0"
			durationMilliseconds={durationMilliseconds}
			isStreaming={streaming}
			label={label}
			redacted={redacted}
		>
			<MemoizedMarkdown
				classNames="text-sm"
				content={displayContent}
				streaming={streaming}
			/>
		</ThinkingBlock>
	);
}
