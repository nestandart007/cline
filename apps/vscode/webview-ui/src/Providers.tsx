import { HeroUIProvider } from "@heroui/react"
import { type ReactNode } from "react"
import { I18nextProvider } from "react-i18next"
import { CustomPostHogProvider } from "./CustomPostHogProvider"
import { ClineAuthProvider } from "./context/ClineAuthContext"
import { ExtensionStateContextProvider } from "./context/ExtensionStateContext"
import { PlatformProvider } from "./context/PlatformContext"
import i18n from "./i18n"
import { I18nSync } from "./i18n/I18nSync"

export function Providers({ children }: { children: ReactNode }) {
	return (
		<I18nextProvider i18n={i18n}>
			<PlatformProvider>
				<ExtensionStateContextProvider>
					<I18nSync>
						<CustomPostHogProvider>
							<ClineAuthProvider>
								<HeroUIProvider>{children}</HeroUIProvider>
							</ClineAuthProvider>
						</CustomPostHogProvider>
					</I18nSync>
				</ExtensionStateContextProvider>
			</PlatformProvider>
		</I18nextProvider>
	)
}
