"use client";

import type { HandoffGitPreview } from "@cline/core/cloud";
import { Cloud, ExternalLink, Loader2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import type { HandoffProgressPhase } from "@/lib/cloud-handoff";
import type { CloudHandoffUiEntry } from "@/lib/cloud-handoff-ui-state";

/** Language-neutral progress phase → i18n key. */
const HANDOFF_PHASE_LABEL_KEYS: Record<HandoffProgressPhase, string> = {
	checking: "chat.cloudHandoff.phaseChecking",
	provisioning: "chat.cloudHandoff.phaseProvisioning",
	complete: "chat.cloudHandoff.phaseComplete",
};

export function CloudHandoffGitConfirmation({
	plan,
	onDecision,
}: {
	plan: HandoffGitPreview;
	onDecision: (approved: boolean) => void;
}) {
	const { t } = useTranslation();
	return (
		<AlertDialog
			open
			onOpenChange={(open) => {
				if (!open) onDecision(false);
			}}
		>
			<AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
				<AlertDialogHeader>
					<AlertDialogTitle>
						{t("chat.cloudHandoff.continueInCloudTitle")}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{t("chat.cloudHandoff.continueInCloudDescription")}
						{plan.commits.length > 0 && (
							<span className="mt-2 block">
								{t("chat.cloudHandoff.localCommitsNotice", {
									count: plan.commits.length,
								})}
							</span>
						)}
						{plan.files.length > 0 && (
							<span className="mt-2 block">
								{t("chat.cloudHandoff.filesNotice", {
									count: plan.files.length,
								})}
							</span>
						)}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<dl className="space-y-2 text-sm">
					<div>
						<dt className="text-muted-foreground">
							{t("chat.cloudHandoff.repository")}
						</dt>
						<dd className="break-all">
							{plan.repoUrl} ({plan.remote})
						</dd>
					</div>
					<div>
						<dt className="text-muted-foreground">
							{t("chat.cloudHandoff.newBranch")}
						</dt>
						<dd className="break-all font-mono text-xs">{plan.branch}</dd>
					</div>
				</dl>
				<details className="text-sm">
					<summary className="cursor-pointer">
						{t("chat.cloudHandoff.details")}
					</summary>
					<div className="mt-2 max-h-48 space-y-2 overflow-auto text-xs">
						<p className="break-all text-muted-foreground">
							{t("chat.cloudHandoff.currentBranch", {
								branch: plan.sourceBranch,
							})}
						</p>
						{plan.files.length > 0 && (
							<ul>
								{plan.files.map((file) => (
									<li className="break-all font-mono" key={file.path}>
										{file.status} {file.path}
									</li>
								))}
							</ul>
						)}
						{plan.commits.length > 0 && (
							<>
								<p className="text-muted-foreground">
									{t("chat.cloudHandoff.commitsNotConfirmed")}
								</p>
								<ul>
									{plan.commits.map((commit) => (
										<li className="break-all font-mono" key={commit}>
											{commit}
										</li>
									))}
								</ul>
							</>
						)}
					</div>
				</details>
				<AlertDialogFooter>
					<AlertDialogCancel onClick={() => onDecision(false)}>
						{t("chat.cloudHandoff.cancel")}
					</AlertDialogCancel>
					<AlertDialogAction onClick={() => onDecision(true)}>
						{t("chat.cloudHandoff.pushAndContinue")}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

export function CloudHandoffStatus({
	state,
	onOpenCloud,
	onRestoreDraft,
	onConnectGitHub,
	onDismiss,
}: {
	state: CloudHandoffUiEntry;
	onOpenCloud: () => void;
	onRestoreDraft: (destination: "local" | "cloud") => void;
	onConnectGitHub: (url: string) => void;
	onDismiss: () => void;
}) {
	const { t } = useTranslation();
	const pending = state.preparing || state.status === "progress";
	const failureMessage = state.status === "failed" ? state.message.trim() : "";
	const failureLabel = failureMessage.startsWith("Couldn't complete the push.")
		? t("chat.cloudHandoff.pushCheckpointFailed")
		: failureMessage === "Cloud preparation cancelled."
			? failureMessage
			: t("chat.cloudHandoff.needsAttention");
	const canRestoreDraft =
		state.status === "failed" ||
		(state.status === "complete" && Boolean(state.unsentDraft));
	const hasRecoveryDraft = Boolean(
		(state.status === "failed" &&
			(state.retryDraft.trim() || state.retryAttachments.length)) ||
			(state.status === "complete" &&
				(state.unsentDraft?.text.trim() ||
					state.unsentDraft?.attachments.length)) ||
			state.preparationFailure?.draft.text.trim() ||
			state.preparationFailure?.draft.attachments.length,
	);
	const dashboardUrl = "dashboardUrl" in state ? state.dashboardUrl : undefined;
	const connectUrl =
		state.status === "failed"
			? state.connectUrl
			: state.preparationFailure?.connectUrl;
	const connectAction = connectUrl ? (
		<Button
			className="h-7 shrink-0 px-2 text-xs"
			onClick={() => onConnectGitHub(connectUrl)}
			size="sm"
			variant="outline"
		>
			{t("chat.cloudHandoff.connectGitHub")}
		</Button>
	) : null;
	const restoreAction = canRestoreDraft ? (
		<Button
			className="ml-auto h-7 shrink-0 px-2 text-xs"
			onClick={() =>
				onRestoreDraft(state.status === "complete" ? "cloud" : "local")
			}
			size="sm"
			variant="outline"
		>
			{state.status === "complete"
				? t("chat.cloudHandoff.openCloudTaskWithDraft")
				: t("chat.cloudHandoff.restoreDraft")}
		</Button>
	) : null;
	const label = state.preparing
		? t(HANDOFF_PHASE_LABEL_KEYS.checking)
		: state.status === "progress"
			? state.message?.trim() || t(HANDOFF_PHASE_LABEL_KEYS[state.phase])
			: state.status === "complete"
				? state.message
					? t("chat.cloudHandoff.checkCloudTask")
					: t("chat.cloudHandoff.cloudTaskReady")
				: failureLabel;
	return (
		<output
			aria-live="polite"
			className="mb-2 block w-full rounded-md border bg-card px-3"
		>
			<div className="flex h-9 min-w-0 items-center gap-2">
				{pending ? (
					<Loader2
						aria-hidden="true"
						className="size-3.5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
					/>
				) : (
					<Cloud aria-hidden="true" className="size-3.5 shrink-0" />
				)}
				<span className="min-w-0 flex-1 truncate text-xs" title={label}>
					{label}
				</span>
				{dashboardUrl && (
					<Button
						className="h-7 shrink-0 gap-1.5 px-2 text-xs"
						onClick={onOpenCloud}
						size="sm"
						variant="ghost"
					>
						{t("chat.cloudHandoff.openCloudTask")}
						<ExternalLink aria-hidden="true" className="size-3.5" />
					</Button>
				)}
				{!pending && state.status === "failed" && (
					<>
						{failureMessage && failureMessage !== label && (
							<Popover>
								<PopoverTrigger asChild>
									<Button
										className="h-7 shrink-0 px-2 text-xs"
										size="sm"
										variant="ghost"
									>
										{t("chat.cloudHandoff.details")}
									</Button>
								</PopoverTrigger>
								<PopoverContent
									aria-label={t("chat.cloudHandoff.detailsAriaLabel")}
									className="cline-chat-selectable max-h-64 max-w-[calc(100vw-2rem)] overflow-y-auto whitespace-pre-wrap break-words text-xs"
									side="top"
								>
									{failureMessage}
								</PopoverContent>
							</Popover>
						)}
						{restoreAction}
						{connectAction}
					</>
				)}
				{!pending && !hasRecoveryDraft && (
					<Button
						aria-label={t("chat.cloudHandoff.dismissAriaLabel")}
						className="size-7 shrink-0"
						onClick={onDismiss}
						size="icon"
						variant="ghost"
					>
						<X aria-hidden="true" className="size-3.5" />
					</Button>
				)}
			</div>
			{!pending &&
				state.status === "complete" &&
				(state.message || canRestoreDraft) && (
					<div className="flex flex-wrap items-center gap-2 pb-3">
						{state.message && (
							<p className="min-w-0 flex-1 basis-48 break-words text-xs text-muted-foreground">
								{state.message}
							</p>
						)}
						{restoreAction}
					</div>
				)}
			{!pending && state.status !== "failed" && state.preparationFailure && (
				<div className="flex flex-wrap items-center gap-2 pb-3">
					<p className="min-w-0 flex-1 basis-48 break-words text-xs text-muted-foreground">
						{state.preparationFailure.message}
					</p>
					<Button
						className="ml-auto h-7 shrink-0 px-2 text-xs"
						onClick={() => onRestoreDraft("local")}
						size="sm"
						variant="outline"
					>
						{t("chat.cloudHandoff.restoreDraft")}
					</Button>
					{connectAction}
				</div>
			)}
		</output>
	);
}
