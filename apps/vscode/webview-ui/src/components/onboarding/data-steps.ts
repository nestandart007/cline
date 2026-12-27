export enum NEW_USER_TYPE {
	CLINE_PASS = "cline-pass",
	FREE = "free",
	POWER = "power",
	LOCAL = "local",
	BYOK = "byok",
}

type UserTypeSelection = {
	titleKey: string
	descriptionKey: string
	type: NEW_USER_TYPE
	learnMoreUrl?: string
}

export const STEP_CONFIG = {
	0: {
		titleKey: "onboarding.steps.userType.title",
		descriptionKey: "onboarding.steps.userType.description",
		buttons: [
			{ textKey: "onboarding.buttons.continue", action: "next", variant: "default" },
			{ textKey: "onboarding.buttons.loginToCline", action: "signin", variant: "secondary" },
		],
	},
	[NEW_USER_TYPE.CLINE_PASS]: {
		titleKey: "onboarding.steps.clinePass.title",
		buttons: [
			{ textKey: "onboarding.buttons.createMyAccount", action: "signup", variant: "default" },
			{ textKey: "onboarding.buttons.back", action: "back", variant: "secondary" },
		],
	},
	[NEW_USER_TYPE.FREE]: {
		titleKey: "onboarding.steps.free.title",
		buttons: [
			{ textKey: "onboarding.buttons.createMyAccount", action: "signup", variant: "default" },
			{ textKey: "onboarding.buttons.back", action: "back", variant: "secondary" },
		],
	},
	[NEW_USER_TYPE.POWER]: {
		titleKey: "onboarding.steps.power.title",
		buttons: [
			{ textKey: "onboarding.buttons.createMyAccount", action: "signup", variant: "default" },
			{ textKey: "onboarding.buttons.back", action: "back", variant: "secondary" },
		],
	},
	[NEW_USER_TYPE.LOCAL]: {
		titleKey: "onboarding.steps.local.title",
		buttons: [
			{ textKey: "onboarding.buttons.continue", action: "done", variant: "default" },
			{ textKey: "onboarding.buttons.back", action: "back", variant: "secondary" },
		],
	},
	[NEW_USER_TYPE.BYOK]: {
		titleKey: "onboarding.steps.byok.title",
		buttons: [
			{ textKey: "onboarding.buttons.continue", action: "done", variant: "default" },
			{ textKey: "onboarding.buttons.back", action: "back", variant: "secondary" },
		],
	},
	2: {
		titleKey: "onboarding.steps.waiting.title",
		descriptionKey: "onboarding.steps.waiting.description",
		buttons: [{ textKey: "onboarding.buttons.back", action: "back", variant: "secondary" }],
	},
} as const

const CLINE_PASS_USER_TYPE_SELECTION: UserTypeSelection = {
	titleKey: "onboarding.userTypes.clinePass.title",
	descriptionKey: "onboarding.userTypes.clinePass.description",
	type: NEW_USER_TYPE.CLINE_PASS,
	learnMoreUrl: "https://docs.cline.bot/getting-started/clinepass",
}

const BASE_USER_TYPE_SELECTIONS: UserTypeSelection[] = [
	{
		titleKey: "onboarding.userTypes.free.title",
		descriptionKey: "onboarding.userTypes.free.description",
		type: NEW_USER_TYPE.FREE,
	},
	{
		titleKey: "onboarding.userTypes.frontier.title",
		descriptionKey: "onboarding.userTypes.frontier.description",
		type: NEW_USER_TYPE.POWER,
	},
	{
		titleKey: "onboarding.userTypes.local.title",
		descriptionKey: "onboarding.userTypes.local.description",
		type: NEW_USER_TYPE.LOCAL,
	},
	{
		titleKey: "onboarding.userTypes.byok.title",
		descriptionKey: "onboarding.userTypes.byok.description",
		type: NEW_USER_TYPE.BYOK,
	},
]

/** Free leads (and is the default); ClinePass is inserted second when its models are available. */
export function getUserTypeSelections(hasClinePassModels: boolean): UserTypeSelection[] {
	if (!hasClinePassModels) {
		return BASE_USER_TYPE_SELECTIONS
	}
	const [free, ...rest] = BASE_USER_TYPE_SELECTIONS
	return [free, CLINE_PASS_USER_TYPE_SELECTION, ...rest]
}
