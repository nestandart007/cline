import { StringRequest } from "@shared/proto/cline/common"
import { FolderLockIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { StateServiceClient } from "@/services/grpc-client"

/**
 * Shown in place of the chat while the open folder is not on the trusted
 * workspaces allow list, because Cline would otherwise pick up the folder's
 * rules, skills, hooks, and plugins without asking.
 */
const WorkspaceTrustView = ({ path }: { path: string }) => {
	const { t } = useTranslation()

	return (
		<div className="fixed inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
			<FolderLockIcon className="size-8 text-description" />
			<h2 className="m-0 text-base font-semibold text-foreground">{t("workspaceTrust.title")}</h2>
			<code className="break-all text-xs text-description">{path}</code>
			<p className="m-0 max-w-sm text-sm leading-relaxed text-description">{t("workspaceTrust.description")}</p>
			<Button
				className="mt-2"
				onClick={() =>
					StateServiceClient.trustWorkspace(StringRequest.create({ value: path })).catch((error) =>
						console.error("Failed to trust workspace:", error),
					)
				}>
				{t("workspaceTrust.trust")}
			</Button>
		</div>
	)
}

export default WorkspaceTrustView
