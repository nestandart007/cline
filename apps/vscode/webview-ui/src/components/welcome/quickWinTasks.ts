export interface QuickWinTask {
	id: string
	/** i18n key for the card title (welcome.quickWins.tasks.*.title). */
	titleKey: string
	/** i18n key for the card description (welcome.quickWins.tasks.*.description). */
	descriptionKey: string
	icon?: string
	actionCommand: string
	/** i18n key for the task prompt sent to the model (welcome.quickWins.tasks.*.prompt). */
	promptKey: string
	buttonText?: string
}

export const quickWinTasks: QuickWinTask[] = [
	{
		id: "nextjs_notetaking_app",
		titleKey: "welcome.quickWins.tasks.nextjsNotetakingApp.title",
		descriptionKey: "welcome.quickWins.tasks.nextjsNotetakingApp.description",
		icon: "WebAppIcon",
		actionCommand: "cline/createNextJsApp",
		promptKey: "welcome.quickWins.tasks.nextjsNotetakingApp.prompt",
		buttonText: ">",
	},
	{
		id: "terminal_cli_tool",
		titleKey: "welcome.quickWins.tasks.terminalCliTool.title",
		descriptionKey: "welcome.quickWins.tasks.terminalCliTool.description",
		icon: "TerminalIcon",
		actionCommand: "cline/createCliTool",
		promptKey: "welcome.quickWins.tasks.terminalCliTool.prompt",
		buttonText: ">",
	},
	{
		id: "snake_game",
		titleKey: "welcome.quickWins.tasks.snakeGame.title",
		descriptionKey: "welcome.quickWins.tasks.snakeGame.description",
		icon: "GameIcon",
		actionCommand: "cline/createSnakeGame",
		promptKey: "welcome.quickWins.tasks.snakeGame.prompt",
		buttonText: ">",
	},
]
