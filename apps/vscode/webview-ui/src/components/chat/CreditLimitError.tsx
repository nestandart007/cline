import { CLINE_CREDIT_PURCHASES_ENDED } from "@shared/cline-provider-stage"
import { VSCodeButton } from "@vscode/webview-ui-toolkit/react"
import React, { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import VSCodeButtonLink from "@/components/common/VSCodeButtonLink"
import { useClineAuth } from "@/context/ClineAuthContext"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useClineProviderCapabilities } from "@/hooks/useClineProviderCapabilities"
import { AccountServiceClient } from "@/services/grpc-client"

interface CreditLimitErrorProps {
	currentBalance: number
	totalSpent?: number
	totalPromotions?: number
	message: string
	buyCreditsUrl?: string
	retryFailedRequest?: () => Promise<boolean>
}

const DEFAULT_BUY_CREDITS_URL = {
	USER: "https://app.cline.bot/dashboard/account?tab=credits&redirect=true",
	ORG: "https://app.cline.bot/dashboard/organization?tab=credits&redirect=true",
}

const CreditLimitError: React.FC<CreditLimitErrorProps> = ({
	message,
	buyCreditsUrl,
	currentBalance,
	totalPromotions,
	totalSpent,
	retryFailedRequest,
}) => {
	const { t } = useTranslation()
	const { activeOrganization } = useClineAuth()
	const errorMessage = message ?? t("chat.creditLimit.outOfCredits")
	const { navigateToSettings } = useExtensionState()
	const { canPurchase } = useClineProviderCapabilities()
	const [fullBuyCreditsUrl, setFullBuyCreditsUrl] = useState<string>("")

	const dashboardUrl = useMemo(() => {
		return buyCreditsUrl ?? (activeOrganization?.organizationId ? DEFAULT_BUY_CREDITS_URL.ORG : DEFAULT_BUY_CREDITS_URL.USER)
	}, [buyCreditsUrl, activeOrganization?.organizationId])

	useEffect(() => {
		const fetchCallbackUrl = async () => {
			try {
				const callbackUrl = (await AccountServiceClient.getRedirectUrl({})).value
				const url = new URL(dashboardUrl)
				url.searchParams.set("callback_url", callbackUrl)
				setFullBuyCreditsUrl(url.toString())
			} catch (error) {
				console.error("Error fetching callback URL:", error)
				// Fallback to URL without callback if the API call fails
				setFullBuyCreditsUrl(dashboardUrl)
			}
		}
		fetchCallbackUrl()
	}, [dashboardUrl])

	// We have to divide because the balance is stored in microcredits
	return (
		<div className="p-2 border-none rounded-md mb-2 bg-(--vscode-textBlockQuote-background)">
			<div className="mb-3 font-geist-mono">
				<div className="text-error mb-2">{errorMessage}</div>
				<div className="mb-3">
					{currentBalance ? (
						<div className="text-foreground">
							{t("chat.creditLimit.currentBalance")} <span className="font-bold">{currentBalance.toFixed(2)}</span>
						</div>
					) : null}
					{totalSpent ? (
						<div className="text-foreground">
							{t("chat.creditLimit.totalSpent")} {totalSpent.toFixed(2)}
						</div>
					) : null}
					{totalPromotions ? (
						<div className="text-foreground">
							{t("chat.creditLimit.totalPromotions")} {totalPromotions.toFixed(2)}
						</div>
					) : null}
				</div>
			</div>

			{canPurchase ? (
				<VSCodeButtonLink className="w-full mb-2" href={fullBuyCreditsUrl}>
					<span className="codicon codicon-credit-card mr-[6px] text-[14px]" />
					{t("chat.creditLimit.buyCredits")}
				</VSCodeButtonLink>
			) : (
				<>
					<div className="text-(--vscode-descriptionForeground) text-xs mb-3">
						{CLINE_CREDIT_PURCHASES_ENDED} {t("chat.creditLimit.chooseAnotherProvider")}
					</div>
					<VSCodeButton className="w-full mb-2" onClick={() => navigateToSettings("api-config")}>
						{t("chat.creditLimit.openSettings")}
					</VSCodeButton>
				</>
			)}

			<VSCodeButton
				appearance="secondary"
				className="w-full"
				disabled={!retryFailedRequest}
				onClick={async () => {
					try {
						await retryFailedRequest?.()
					} catch (error) {
						console.error("Error invoking action:", error)
					}
				}}>
				<span className="codicon codicon-refresh mr-1.5" />
				{t("chat.creditLimit.retryRequest")}
			</VSCodeButton>
		</div>
	)
}

export default CreditLimitError
