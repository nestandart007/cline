import type { CloudSessionStatus } from "@shared/cloud/cloud-sessions"
import { CloudIcon, LoaderCircleIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

// Values are i18n keys (cloud.statusPill.*), translated at render time.
const LABELS: Record<CloudSessionStatus, string> = {
	provisioning: "cloud.statusPill.provisioning",
	running: "cloud.statusPill.running",
	idle: "cloud.statusPill.idle",
	completed: "cloud.statusPill.completed",
	failed: "cloud.statusPill.failed",
	cancelled: "cloud.statusPill.cancelled",
	unknown: "cloud.statusPill.unknown",
	expired: "cloud.statusPill.expired",
}

const TITLES: Partial<Record<CloudSessionStatus, string>> = {
	unknown: "cloud.statusPill.titleUnknown",
	expired: "cloud.statusPill.titleExpired",
}

export function isCloudStatusActive(status: string | undefined): boolean {
	return status === "provisioning" || status === "running"
}

function labelKeyFor(status: string | undefined): string {
	return status && status in LABELS ? LABELS[status as CloudSessionStatus] : LABELS.idle
}

/**
 * Compact cloud marker for history rows: a cloud icon plus the session's state.
 * Only active states animate; a status the extension could not confirm is
 * shown as Unconfirmed rather than as a check that never ends.
 */
export function CloudStatusPill({ status, className }: { status: string | undefined; className?: string }) {
	const { t } = useTranslation()
	const active = isCloudStatusActive(status)
	const label = t(labelKeyFor(status))
	const titleKey = status ? TITLES[status as CloudSessionStatus] : undefined
	const title = titleKey ? t(titleKey) : t("cloud.statusPill.titleDefault", { status: label.toLowerCase() })
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide leading-none",
				active && "bg-[color-mix(in_srgb,var(--vscode-charts-green)_18%,transparent)] text-[var(--vscode-charts-green)]",
				status === "failed" && "bg-[color-mix(in_srgb,var(--vscode-errorForeground)_18%,transparent)] text-error",
				!active && status !== "failed" && "bg-badge-background text-badge-foreground",
				className,
			)}
			title={title}>
			{active ? <LoaderCircleIcon className="size-2.5 animate-spin" /> : <CloudIcon className="size-2.5" />}
			{label}
		</span>
	)
}
