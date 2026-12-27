import { NewTaskRequest } from "@shared/proto/cline/task"
import React from "react"
import { useTranslation } from "react-i18next"
import { TaskServiceClient } from "@/services/grpc-client"
import QuickWinCard from "./QuickWinCard"
import { QuickWinTask, quickWinTasks } from "./quickWinTasks"

export const SuggestedTasks: React.FC<{ shouldShowQuickWins: boolean }> = ({ shouldShowQuickWins }) => {
	const { t } = useTranslation()

	const handleExecuteQuickWin = async (promptKey: string) => {
		await TaskServiceClient.newTask(NewTaskRequest.create({ text: t(promptKey), images: [] }))
	}

	if (shouldShowQuickWins) {
		return (
			<div className="px-4 pt-1 pb-3 select-none">
				{" "}
				<h2 className="text-sm font-medium mb-2.5 text-center text-gray">
					{t("welcome.quickWins.headingPrefix")}
					<span className="text-white">{t("welcome.quickWins.headingHighlight")}</span>
					{t("welcome.quickWins.headingSuffix")}
				</h2>
				<div className="flex flex-col space-y-1">
					{" "}
					{quickWinTasks.map((task: QuickWinTask) => (
						<QuickWinCard key={task.id} onExecute={() => handleExecuteQuickWin(task.promptKey)} task={task} />
					))}
				</div>
			</div>
		)
	}
}
