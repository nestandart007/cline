import { ActionMetadata } from "./types"

export const ACTION_METADATA: ActionMetadata[] = [
	{
		id: "readFiles",
		label: "chat.autoApproveMenu.readFiles",
		shortName: "chat.autoApproveMenu.shortRead",
		icon: "codicon-search",
	},
	{
		id: "editFiles",
		label: "chat.autoApproveMenu.editFiles",
		shortName: "chat.autoApproveMenu.shortEdit",
		icon: "codicon-edit",
	},
	{
		id: "executeSafeCommands",
		label: "chat.autoApproveMenu.executeCommands",
		shortName: "chat.autoApproveMenu.shortCommands",
		icon: "codicon-terminal",
	},
	{
		id: "useBrowser",
		label: "chat.autoApproveMenu.fetchWebContent",
		shortName: "chat.autoApproveMenu.shortWebFetch",
		icon: "codicon-globe",
	},
	{
		id: "useMcp",
		label: "chat.autoApproveMenu.useMcpServers",
		shortName: "chat.autoApproveMenu.shortMcp",
		icon: "codicon-server",
	},
]
