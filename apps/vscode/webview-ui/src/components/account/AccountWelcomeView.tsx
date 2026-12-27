import { VSCodeButton, VSCodeLink } from "@vscode/webview-ui-toolkit/react"
import { useTranslation } from "react-i18next"
import { ClineAuthStatus } from "@/components/account/ClineAuthStatus"
import { useClineSignIn } from "@/context/ClineAuthContext"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useClineProviderCapabilities } from "@/hooks/useClineProviderCapabilities"
import ClineLogoVariable from "../../assets/ClineLogoVariable"
import { ClinePassWelcomeCallout } from "./ClinePassCard"

// export const AccountWelcomeView = () => (
// 	<div className="flex flex-col items-center pr-3 gap-2.5">
// 		<ClineLogoWhite className="size-16 mb-4" />
export const AccountWelcomeView = () => {
	const { environment } = useExtensionState()
	const { canSignUp } = useClineProviderCapabilities()
	const { isLoginLoading, authStatusMessage, handleSignIn } = useClineSignIn()
	const { t } = useTranslation()

	return (
		<div className="flex flex-col items-center gap-2.5">
			<ClineLogoVariable className="size-16 mb-4" environment={environment} />

			<p>{canSignUp ? t("account.welcome.signUpDescription") : t("account.welcome.signInDescription")}</p>

			<ClinePassWelcomeCallout />

			<VSCodeButton className="w-full mb-4" disabled={isLoginLoading} onClick={handleSignIn}>
				{canSignUp ? t("account.welcome.signUp") : t("account.welcome.signIn")}
				{isLoginLoading && (
					<span className="ml-1 animate-spin">
						<span className="codicon codicon-refresh" />
					</span>
				)}
			</VSCodeButton>

			<ClineAuthStatus message={authStatusMessage} />

			<p className="text-(--vscode-descriptionForeground) text-xs text-center m-0">
				{t("account.welcome.termsNotice")}{" "}
				<VSCodeLink href="https://cline.bot/tos">{t("account.welcome.termsOfService")}</VSCodeLink>{" "}
				{t("account.welcome.and")}{" "}
				<VSCodeLink href="https://cline.bot/privacy">{t("account.welcome.privacyPolicy")}</VSCodeLink>
			</p>
		</div>
	)
}
