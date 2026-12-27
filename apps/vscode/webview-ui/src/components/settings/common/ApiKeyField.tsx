import { VSCodeLink, VSCodeTextField } from "@vscode/webview-ui-toolkit/react"
import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useDebounceEffect } from "@/utils/useDebounceEffect"

/**
 * Props for the ApiKeyField component
 */
interface ApiKeyFieldProps {
	initialValue: string
	onChange: (value: string) => void
	onFocus?: () => void
	onBlur?: () => void
	providerName: string
	signupUrl?: string
	placeholder?: string
	helpText?: string
	label?: string
}

/**
 * A reusable component for API key input fields with standard styling and help text for signing up for key
 */
export const ApiKeyField = ({
	initialValue,
	onChange,
	onFocus,
	onBlur,
	providerName,
	signupUrl,
	placeholder,
	helpText,
	label,
}: ApiKeyFieldProps) => {
	const { t } = useTranslation()
	const [localValue, setLocalValue] = useState(initialValue)
	const isFocusedRef = useRef(false)
	const hasPendingUserEditRef = useRef(false)
	const prevInitialValueRef = useRef(initialValue)

	useEffect(() => {
		if (prevInitialValueRef.current === initialValue) {
			return
		}

		prevInitialValueRef.current = initialValue

		// API key saves can update the masked initial value while the user is still typing.
		// Do not replace their in-progress input with the new mask, or subsequent saves only
		// persist the suffix typed after that rerender.
		if (!isFocusedRef.current) {
			hasPendingUserEditRef.current = false
			setLocalValue(initialValue)
		}
	}, [initialValue])

	useDebounceEffect(
		() => {
			if (!hasPendingUserEditRef.current) {
				return
			}

			hasPendingUserEditRef.current = false
			onChange(localValue)
		},
		100,
		[localValue],
	)

	return (
		<div>
			<VSCodeTextField
				onBlur={() => {
					isFocusedRef.current = false
					onBlur?.()
				}}
				onFocus={() => {
					isFocusedRef.current = true
					onFocus?.()
				}}
				onInput={(e) => {
					hasPendingUserEditRef.current = true
					setLocalValue((e.target as HTMLInputElement | null)?.value ?? "")
				}}
				placeholder={placeholder ?? t("settings.apiKeyField.enterApiKey")}
				required={true}
				style={{ width: "100%" }}
				type="password"
				value={localValue}>
				<span style={{ fontWeight: 500 }}>
					{label ?? t("settings.apiKeyField.apiKeyLabel", { provider: providerName })}
				</span>
			</VSCodeTextField>
			<p
				style={{
					fontSize: "12px",
					marginTop: 3,
					color: "var(--vscode-descriptionForeground)",
				}}>
				{helpText || t("settings.apiKeyField.helpText")}
				{!localValue && signupUrl && (
					<VSCodeLink
						href={signupUrl}
						style={{
							display: "inline",
							fontSize: "inherit",
						}}>
						{t("settings.apiKeyField.signupLine", { providerName })}
					</VSCodeLink>
				)}
			</p>
		</div>
	)
}
