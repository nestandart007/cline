"use client";

import type { AgendaTaskRecord } from "@cline/shared";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

export function AgendaTaskReviewDialog({
	task,
	open,
	pending,
	confirmLabel,
	rejectLabel,
	onOpenChange,
	onConfirm,
	onReject,
}: {
	task: AgendaTaskRecord | null;
	open: boolean;
	pending: boolean;
	confirmLabel?: string;
	rejectLabel?: string;
	onOpenChange: (open: boolean) => void;
	onConfirm: (task: AgendaTaskRecord) => void | Promise<void>;
	onReject?: (task: AgendaTaskRecord) => void | Promise<void>;
}) {
	const { t } = useTranslation();

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="h-[min(720px,calc(100dvh-2rem))] w-[min(640px,calc(100vw-2rem))] max-w-none grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
				{task ? (
					<>
						<DialogHeader>
							<DialogTitle>{task.title}</DialogTitle>
							<DialogDescription>
								{t("agenda.reviewDialog.description")}
							</DialogDescription>
						</DialogHeader>
						<div className="min-h-0 space-y-4 overflow-y-auto pr-1">
							<div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border bg-muted/20 p-3 text-xs">
								<ReviewField
									label={t("agenda.reviewDialog.revision")}
									value={String(task.revision)}
								/>
								<ReviewField
									label={t("agenda.reviewDialog.priority")}
									value={`P${task.priority}`}
								/>
								<ReviewField
									label={t("agenda.reviewDialog.type")}
									value={task.type}
								/>
								<ReviewField
									label={t("agenda.reviewDialog.mode")}
									value={task.mode ?? "act"}
								/>
								<ReviewField
									label={t("agenda.reviewDialog.scope")}
									value={
										task.scope === "workspace"
											? (task.workspaceRoot ?? "workspace")
											: t("agenda.reviewDialog.generalScope")
									}
								/>
								<ReviewField
									label={t("agenda.reviewDialog.expires")}
									value={new Date(task.expiresAt).toLocaleString()}
								/>
								<ReviewField
									label={t("agenda.reviewDialog.available")}
									value={new Date(task.availableAt).toLocaleString()}
								/>
								<ReviewField
									label={t("agenda.reviewDialog.assignee")}
									value={task.assignee ?? t("agenda.reviewDialog.defaultAgent")}
								/>
								<ReviewField
									label={t("agenda.reviewDialog.model")}
									value={
										task.modelSelection
											? `${task.modelSelection.providerId}/${task.modelSelection.modelId ?? t("agenda.reviewDialog.defaultModel")}`
											: t("agenda.reviewDialog.clineDefault")
									}
								/>
								{task.cwd ? (
									<ReviewField
										label={t("agenda.reviewDialog.workingDirectory")}
										value={task.cwd}
									/>
								) : null}
								<ReviewField
									label={t("agenda.reviewDialog.runLimits")}
									value={
										[
											task.maxIterations
												? t("agenda.reviewDialog.iterations", {
														count: task.maxIterations,
													})
												: undefined,
											task.timeoutSeconds
												? t("agenda.reviewDialog.timeoutSeconds", {
														seconds: task.timeoutSeconds,
													})
												: undefined,
										]
											.filter(Boolean)
											.join(" · ") || t("agenda.reviewDialog.hubDefaults")
									}
								/>
							</div>
							{task.description ? (
								<ReviewText
									label={t("agenda.reviewDialog.taskDescription")}
									value={task.description}
								/>
							) : null}
							<ReviewText
								label={t("agenda.reviewDialog.instructions")}
								value={task.instructions}
							/>
							{task.systemPrompt ? (
								<ReviewText
									label={t("agenda.reviewDialog.systemPromptOverride")}
									value={task.systemPrompt}
								/>
							) : null}
							{task.resourcePaths.length > 0 ? (
								<div className="space-y-1.5">
									<h4 className="text-xs font-medium">
										{t("agenda.reviewDialog.files")}
									</h4>
									<ul className="space-y-1 rounded-md border bg-muted/20 p-3 font-mono text-[11px]">
										{task.resourcePaths.map((path) => (
											<li className="break-all" key={path}>
												{path}
											</li>
										))}
									</ul>
								</div>
							) : null}
						</div>
						<DialogFooter>
							<Button
								disabled={pending}
								onClick={() => {
									if (onReject) void onReject(task);
									else onOpenChange(false);
								}}
								type="button"
								variant={onReject ? "destructive" : "outline"}
							>
								{onReject
									? (rejectLabel ?? t("agenda.reviewDialog.reject"))
									: t("agenda.reviewDialog.notNow")}
							</Button>
							<Button
								disabled={pending}
								onClick={() => void onConfirm(task)}
								type="button"
							>
								{pending ? <Loader2 className="size-4 animate-spin" /> : null}
								{confirmLabel ?? t("agenda.reviewDialog.approve")}
							</Button>
						</DialogFooter>
					</>
				) : null}
			</DialogContent>
		</Dialog>
	);
}

function ReviewField({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0">
			<div className="text-muted-foreground">{label}</div>
			<div className="truncate font-medium capitalize" title={value}>
				{value}
			</div>
		</div>
	);
}

function ReviewText({ label, value }: { label: string; value: string }) {
	return (
		<div className="space-y-1.5">
			<h4 className="text-xs font-medium">{label}</h4>
			<div className="whitespace-pre-wrap rounded-md border bg-muted/20 p-3 text-xs leading-relaxed">
				{value}
			</div>
		</div>
	);
}
