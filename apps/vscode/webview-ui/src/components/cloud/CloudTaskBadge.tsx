import { type CurrentCloudTaskInfo, formatRepoLabel, isPersistedCloudSessionId } from "@shared/cloud/cloud-sessions"
import { StringRequest } from "@shared/proto/cline/common"
import { CloudIcon, ExternalLinkIcon, LoaderCircleIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useResolvedCloudStatuses } from "@/hooks/useResolvedCloudStatuses"
import { CloudServiceClient } from "@/services/grpc-client"

/** Task-header marker for a task running in Cline Cloud; click opens the session in the dashboard. */
export function CloudTaskBadge({ cloudTask }: { cloudTask: CurrentCloudTaskInfo }) {
	const { t } = useTranslation()
	const resolvedStatuses = useResolvedCloudStatuses([
		{ id: cloudTask.sessionId, executionTarget: "cloud", cloudStatus: cloudTask.status },
	])
	const status = resolvedStatuses.get(cloudTask.sessionId) ?? cloudTask.status
	const active = status === "running" || status === "provisioning"
	const unconfirmed = status === "unknown"
	const canOpenDashboard = isPersistedCloudSessionId(cloudTask.sessionId)
	const repo = formatRepoLabel(cloudTask.repoUrl)
	const where = repo ? t("cloud.taskBadge.where", { value: `${repo}${cloudTask.branch ? ` (${cloudTask.branch})` : ""}` }) : ""
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					className="mx-1 inline-flex max-w-40 min-w-0 items-center gap-1 rounded-full border-0 bg-badge-background px-1.5 py-0.5 text-xs text-badge-foreground enabled:cursor-pointer enabled:hover:opacity-90"
					disabled={!canOpenDashboard}
					onClick={(event) => {
						event.stopPropagation()
						CloudServiceClient.openCloudSessionDashboard(StringRequest.create({ value: cloudTask.sessionId })).catch(
							(error) => console.error("Failed to open dashboard:", error),
						)
					}}
					type="button">
					{active ? (
						<LoaderCircleIcon className="size-3 shrink-0 animate-spin" />
					) : (
						<CloudIcon className="size-3 shrink-0" />
					)}
					<span className="truncate">{repo || t("cloud.taskBadge.cloud")}</span>
					{canOpenDashboard && <ExternalLinkIcon className="size-2.5 shrink-0 opacity-70" />}
				</button>
			</TooltipTrigger>
			<TooltipContent className="text-xs" side="bottom">
				{unconfirmed ? t("cloud.taskBadge.unconfirmed") : t("cloud.taskBadge.runningInCloud")}
				{where}.{canOpenDashboard ? t("cloud.taskBadge.openHint") : t("cloud.taskBadge.provisioningHint")}
			</TooltipContent>
		</Tooltip>
	)
}
