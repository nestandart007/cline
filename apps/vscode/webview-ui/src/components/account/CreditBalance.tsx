import { CLINE_CREDIT_PURCHASES_ENDED } from "@shared/cline-provider-stage"
import { VSCodeButton } from "@vscode/webview-ui-toolkit/react"
import { useTranslation } from "react-i18next"
import { useClineProviderCapabilities } from "@/hooks/useClineProviderCapabilities"
import VSCodeButtonLink from "../common/VSCodeButtonLink"
import { StyledCreditDisplay } from "./StyledCreditDisplay"

type CreditBalanceProps = {
	balance: number | null
	fetchCreditBalance: () => void
	creditUrl: URL
	lastFetchTime: number
	isLoading: boolean
}

export const CreditBalance = ({ balance, fetchCreditBalance, creditUrl, lastFetchTime, isLoading }: CreditBalanceProps) => {
	const { canPurchase } = useClineProviderCapabilities()
	const { t } = useTranslation()
	return (
		<div
			className="w-full flex flex-col items-center"
			title={t("account.credits.lastUpdated", { time: new Date(lastFetchTime).toLocaleTimeString() })}>
			<div className="text-sm text-(--vscode-descriptionForeground) mb-3 font-geist-mono font-light">
				{t("account.credits.currentBalance")}
			</div>

			<div className="font-bold text-2xl mb-6 flex items-center gap-2">
				{balance === null ? <span>----</span> : <StyledCreditDisplay balance={balance} />}
				<VSCodeButton
					appearance="icon"
					className={`mt-1 ${isLoading ? "animate-spin" : ""}`}
					disabled={isLoading}
					onClick={fetchCreditBalance}>
					<span className="codicon codicon-refresh" />
				</VSCodeButton>
			</div>

			{canPurchase ? (
				<div className="w-full">
					<VSCodeButtonLink className="w-full" href={creditUrl.href}>
						{t("account.credits.addCredits")}
					</VSCodeButtonLink>
				</div>
			) : (
				<p className="m-0 text-sm text-description">{CLINE_CREDIT_PURCHASES_ENDED}</p>
			)}
		</div>
	)
}
