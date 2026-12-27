import {
	buildLocalModelRows,
	describeLocalHardware,
	describeMemoryBudget,
	formatContext,
	getLocalContextWindowOptions,
	getLocalModelPageUrl,
	getLocalModelToUnload,
	isLocalRuntime,
	LOCAL_MODEL_CATALOG,
	LOCAL_RUNTIMES,
	type LocalModelFit,
	type LocalModelPullProgress,
	type LocalModelRow,
	type LocalModelsStatus,
	type LocalRuntime,
	normalizeLocalModelName,
	toLocalModelDownloadName,
} from "@cline/shared/browser"
import { EmptyRequest, StringRequest } from "@shared/proto/cline/common"
import {
	CommitModelSelectionRequest,
	LocalModelAction,
	ModelOverrides,
	UpdateLocalModelRequest,
	WriteProviderConfigPatch,
	WriteProviderConfigRequest,
} from "@shared/proto/cline/models"
import { VSCodeLink } from "@vscode/webview-ui-toolkit/react"
import { Check, ChevronDown, ChevronRight, Download, Laptop, RefreshCw, X } from "lucide-react"
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useProviderConfig } from "@/hooks/useProviderConfig"
import { cn } from "@/lib/utils"
import { ModelsServiceClient } from "@/services/grpc-client"
import { ApiKeyField } from "../common/ApiKeyField"
import { BaseUrlField } from "../common/BaseUrlField"
import Section from "../Section"
import { getModeSpecificFields } from "../utils/providerUtils"
import { useProviderApiKeyField } from "../utils/useProviderApiKeyField"

type Busy = "using" | "loading" | "unloading" | "deleting" | "starting"

const FIT_LABELS: Record<LocalModelFit, { text: string; className: string }> = {
	great: { text: "settings.localModels.runsWell", className: "text-success" },
	slow: { text: "settings.localModels.runsSlowly", className: "text-warning" },
	"too-large": { text: "settings.localModels.tooLarge", className: "text-error" },
}

const CARD = "rounded-md border border-editor-widget-border/50"
const QUIET_BUTTON = "border border-foreground/25 text-foreground hover:bg-list-hover"

function Chip({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<span
			className={cn(
				"shrink-0 rounded-xs bg-foreground/10 px-1.5 text-[0.8em] leading-[1.6] text-foreground/80",
				className,
			)}>
			{children}
		</span>
	)
}

/** The runtime provider's own server address and key, the same ones API Configuration edits. */
function ServerSettings({
	runtime,
	onSave,
}: {
	runtime: LocalRuntime
	/** Runs the write. The models on screen belong to the server being replaced. */
	onSave: (write: () => Promise<unknown>) => Promise<void>
}) {
	const { t } = useTranslation()
	const { config, write } = useProviderConfig(runtime)
	const name = LOCAL_RUNTIMES[runtime].name
	const save = useCallback((patch: { baseUrl?: string; apiKey?: string }) => onSave(() => write(patch)), [write, onSave])
	const { savedApiKeyMask, handleApiKeyChange } = useProviderApiKeyField({
		apiKeyLength: config?.apiKeyLength,
		providerName: name,
		write: save,
	})
	return (
		<div className={cn(CARD, "flex flex-col gap-2 px-3 py-2.5")}>
			<BaseUrlField
				initialValue={config?.baseUrl}
				label={t("settings.localModels.useOnAnotherAddress", { name })}
				onChange={(baseUrl) =>
					void save({ baseUrl }).catch((error) => console.error(`Failed to update ${name} server URL:`, error))
				}
				onClear={() => save({ baseUrl: "" })}
				placeholder={t("settings.localModels.defaultUrl", { url: LOCAL_RUNTIMES[runtime].defaultBaseUrl })}
			/>
			<ApiKeyField
				helpText={t("settings.localModels.apiKeyHelp")}
				initialValue={savedApiKeyMask}
				onChange={handleApiKeyChange}
				placeholder={t("settings.localModels.apiKeyPlaceholder")}
				providerName={name}
			/>
		</div>
	)
}

interface LocalModelsSectionProps {
	renderSectionHeader: (tabId: string) => JSX.Element | null
}

const LocalModelsSection = ({ renderSectionHeader }: LocalModelsSectionProps) => {
	const { t } = useTranslation()
	const { apiConfiguration, mode, planActSeparateModelsSetting } = useExtensionState()
	const { apiProvider, ollamaModelId, lmStudioModelId } = getModeSpecificFields(apiConfiguration, mode)
	const inUse = { provider: apiProvider ?? "", model: apiProvider === "lmstudio" ? lmStudioModelId : ollamaModelId }

	const [runtime, setRuntime] = useState<LocalRuntime | undefined>(isLocalRuntime(apiProvider) ? apiProvider : undefined)
	const runtimeRef = useRef(runtime)
	const [status, setStatus] = useState<LocalModelsStatus>()
	/** Bumped around a server settings change, so a read of the previous server is never shown. */
	const serverEpochRef = useRef(0)
	const [refreshing, setRefreshing] = useState(false)
	const [pulls, setPulls] = useState<Record<string, LocalModelPullProgress>>({})
	const [busy, setBusy] = useState<Record<string, Busy>>({})
	const [error, setError] = useState<string>()
	const [confirmingDelete, setConfirmingDelete] = useState<string>()
	const errorRef = useRef<HTMLDivElement>(null)
	// An error can come from a control further down the list than the message.
	useEffect(() => {
		if (error) {
			errorRef.current?.scrollIntoView?.({ block: "nearest" })
		}
	}, [error])
	const [showServerSettings, setShowServerSettings] = useState(false)
	const [customModel, setCustomModel] = useState("")
	/** Context lengths picked here, by model, until they are applied. */
	const [contextChoices, setContextChoices] = useState<Record<string, number>>({})
	const contextFor = (row: LocalModelRow) => contextChoices[row.model] ?? row.contextWindow
	/** Loading takes a while, so only the latest switch takes effect. */
	const switchAttemptRef = useRef(0)

	const refresh = useCallback(async () => {
		const requested = runtimeRef.current
		const serverEpoch = serverEpochRef.current
		setRefreshing(true)
		try {
			const response = await ModelsServiceClient.getLocalModelsStatus(StringRequest.create({ value: requested ?? "" }))
			const next = JSON.parse(response.value) as LocalModelsStatus
			if (requested !== runtimeRef.current || serverEpoch !== serverEpochRef.current) {
				return
			}
			if (!requested) {
				runtimeRef.current = next.runtime
				setRuntime(next.runtime)
			}
			setStatus(next)
			// Downloads keep running while this tab is closed.
			setPulls((prev) => Object.fromEntries(next.activePulls.map((pull) => [pull.model, prev[pull.model] ?? pull])))
		} catch (refreshError) {
			setError(refreshError instanceof Error ? refreshError.message : String(refreshError))
		} finally {
			setRefreshing(false)
		}
	}, [])

	// The server URL is the user's, and may be remote or metered, so this reads
	// it when something happens rather than on a timer.
	useEffect(() => {
		void refresh()
		const onFocus = () => void refresh()
		window.addEventListener("focus", onFocus)
		return () => window.removeEventListener("focus", onFocus)
	}, [refresh])

	useEffect(
		() =>
			ModelsServiceClient.subscribeToLocalModelPulls(EmptyRequest.create(), {
				onResponse: (event) => {
					const progress = JSON.parse(event.value) as LocalModelPullProgress
					if (progress.runtime !== runtimeRef.current) {
						return
					}
					if (!progress.done) {
						setPulls((prev) => ({ ...prev, [progress.model]: progress }))
						return
					}
					setPulls(({ [progress.model]: _, ...rest }) => rest)
					if (progress.error) {
						setError(progress.error)
					}
					void refresh()
				},
				onError: (streamError) => console.error("Local model download updates stopped:", streamError),
				onComplete: () => {},
			}),
		[refresh],
	)

	const shownRuntime = runtime ?? status?.runtime ?? "ollama"
	const runtimeName = LOCAL_RUNTIMES[shownRuntime].name
	const rows = status ? buildLocalModelRows(status, inUse) : []

	const update = (action: LocalModelAction, model = "", contextWindow = 0, runtime = shownRuntime) =>
		ModelsServiceClient.updateLocalModel(UpdateLocalModelRequest.create({ runtime, action, model, contextWindow }))

	const run = async (key: string, action: Busy, task: () => Promise<unknown>) => {
		setBusy((prev) => ({ ...prev, [key]: action }))
		setError(undefined)
		setConfirmingDelete(undefined)
		try {
			await task()
		} catch (taskError) {
			setError(taskError instanceof Error ? taskError.message : String(taskError))
		} finally {
			setBusy(({ [key]: _, ...rest }) => rest)
			void refresh()
		}
	}

	const switchToModel = (row: LocalModelRow) =>
		run(row.model, "using", async () => {
			const attempt = ++switchAttemptRef.current
			const contextWindow = contextFor(row)
			// Freed first, so the two models never have to fit in memory together.
			const previous = getLocalModelToUnload(inUse, { runtime: shownRuntime, model: row.model })
			if (previous) {
				await update(LocalModelAction.UNLOAD_LOCAL_MODEL, previous.model, 0, previous.runtime).catch(() => {})
				if (attempt !== switchAttemptRef.current) {
					return
				}
			}
			// Loading first means a model that can't run here is never switched to.
			await update(LocalModelAction.LOAD_LOCAL_MODEL, row.model, contextWindow)
			if (attempt !== switchAttemptRef.current) {
				return
			}
			await ModelsServiceClient.writeProviderConfig(
				WriteProviderConfigRequest.create({
					providerId: shownRuntime,
					patch: WriteProviderConfigPatch.create({ contextWindow }),
				}),
			)
			// Ollama reads its context window from the provider config written above. LM Studio has no such
			// setting, so its window goes with the selection, replacing any overrides saved for that model.
			const overrides = shownRuntime === "lmstudio" ? ModelOverrides.create({ contextWindow }) : undefined
			// A commit only sets its own mode's provider, and Plan and Act share one unless set separately.
			for (const targetMode of planActSeparateModelsSetting ? [mode] : (["plan", "act"] as const)) {
				await ModelsServiceClient.commitModelSelection(
					CommitModelSelectionRequest.create({
						providerId: shownRuntime,
						mode: targetMode,
						modelId: row.model,
						overrides,
					}),
				)
			}
		})

	const download = (model: string) => {
		setError(undefined)
		setPulls((prev) => ({
			...prev,
			[model]: { runtime: shownRuntime, model, status: "starting", completed: 0, total: 0 },
		}))
		update(LocalModelAction.PULL_LOCAL_MODEL, model).catch((pullError) => {
			setPulls(({ [model]: _, ...rest }) => rest)
			setError(pullError instanceof Error ? pullError.message : String(pullError))
		})
	}

	// Actions go to whichever address is saved, so the old server's models leave the screen first.
	const saveServerSettings = useCallback(
		async (write: () => Promise<unknown>) => {
			serverEpochRef.current++
			// A switch still in flight was chosen on the server being replaced.
			switchAttemptRef.current++
			setStatus(undefined)
			setPulls({})
			setConfirmingDelete(undefined)
			try {
				await write()
			} finally {
				serverEpochRef.current++
				void refresh()
			}
		},
		[refresh],
	)

	const selectRuntime = (next: LocalRuntime) => {
		if (next === runtimeRef.current) {
			return
		}
		runtimeRef.current = next
		setRuntime(next)
		setStatus(undefined)
		setPulls({})
		setError(undefined)
		void refresh()
	}

	const renderPullProgress = (pull: LocalModelPullProgress) => {
		const percent = pull.total > 0 ? (pull.completed / pull.total) * 100 : 0
		return (
			<div className="flex flex-col gap-1">
				<Progress
					aria-label={t("settings.localModels.downloadingAria", { model: pull.model })}
					className="h-1"
					value={percent}
				/>
				<div className="flex justify-between gap-2 text-xs text-description">
					<span className="truncate">
						{pull.total > 0
							? t("settings.localModels.downloadingPercent", { percent: Math.floor(percent) })
							: pull.status}
					</span>
				</div>
			</div>
		)
	}

	const renderCancel = (pull: LocalModelPullProgress) =>
		LOCAL_RUNTIMES[shownRuntime].canCancelDownloads ? (
			<Button
				className={QUIET_BUTTON}
				onClick={() => void update(LocalModelAction.CANCEL_LOCAL_MODEL_PULL, pull.model)}
				size="sm"
				type="button"
				variant="ghost">
				<X />
				{t("settings.localModels.cancel")}
			</Button>
		) : null

	const renderRow = (row: LocalModelRow) => {
		const entry = LOCAL_MODEL_CATALOG.find(
			(candidate) => normalizeLocalModelName(shownRuntime, candidate.ids[shownRuntime]) === row.model,
		)
		const pull = pulls[row.model]
		const action = busy[row.model]
		const contextOptions = getLocalContextWindowOptions(row.maxContextWindow)
		const contextWindow = contextFor(row)
		const notEnoughDisk = !!status?.disk && row.downloadBytes > status.disk.freeBytes
		return (
			<div
				className="flex flex-col gap-1.5 border-b border-editor-widget-border/50 px-3 py-2.5 last:border-b-0"
				key={row.model}>
				<div className="flex flex-wrap items-center gap-1.5">
					<span className="mr-0.5 truncate text-sm font-medium text-foreground">
						{entry?.name ?? row.model.replace(/:latest$/, "")}
					</span>
					{row.inUse ? (
						<Chip className="inline-flex items-center gap-1 border border-success/50 bg-transparent text-success">
							<Check className="size-3" />
							{t("settings.localModels.inUse")}
						</Chip>
					) : null}
					{row.loaded ? <Chip>{t("settings.localModels.loaded")}</Chip> : null}
					{row.recommended && !row.installed ? <Chip>{t("settings.localModels.recommendedForYou")}</Chip> : null}
					{row.installed ? null : entry?.tags.map((tag) => <Chip key={tag}>{tag}</Chip>)}
				</div>
				{row.installed || !entry ? null : <div className="text-xs text-description">{entry.description}</div>}
				<div className="text-xs text-description">
					{[
						entry ? row.model.replace(/:latest$/, "") : "",
						row.size,
						row.quantization,
						formatContext(row.contextWindow),
					]
						.filter(Boolean)
						.join(" · ")}
					{row.fit ? <span className={FIT_LABELS[row.fit].className}> · {t(FIT_LABELS[row.fit].text)}</span> : null}
					{entry ? (
						<>
							{" · "}
							<VSCodeLink className="inline" href={getLocalModelPageUrl(shownRuntime, entry.ids[shownRuntime])}>
								{t("settings.localModels.modelPage")}
							</VSCodeLink>
						</>
					) : null}
				</div>
				{row.installed ? (
					<label className="flex items-center gap-2 text-xs text-description">
						<span className="shrink-0">{t("settings.localModels.contextLength")}</span>
						<input
							aria-label={t("settings.localModels.contextLengthAria", { model: row.model })}
							className="min-w-0 max-w-44 flex-1 accent-[var(--vscode-button-background)]"
							max={contextOptions.length - 1}
							min={0}
							onChange={(event) => {
								const next = contextOptions[Number(event.target.value)]
								setContextChoices((prev) => ({ ...prev, [row.model]: next }))
							}}
							step={1}
							title={t("settings.localModels.largerContextTooltip")}
							type="range"
							value={Math.max(
								0,
								contextOptions.findIndex((option) => option >= contextWindow),
							)}
						/>
						<span className="shrink-0 text-foreground">{Math.round(contextWindow / 1024)}K</span>
					</label>
				) : null}
				{pull ? renderPullProgress(pull) : null}
				<div className="flex flex-wrap items-center gap-2">
					{row.installed && (!row.inUse || contextWindow !== row.contextWindow) ? (
						<Button disabled={!!action} onClick={() => void switchToModel(row)} size="sm" type="button">
							{action === "using"
								? t("settings.localModels.switching")
								: row.inUse
									? t("settings.localModels.applyContextLength")
									: t("settings.localModels.useWithCline")}
						</Button>
					) : null}
					{row.installed ? (
						<Button
							className={QUIET_BUTTON}
							disabled={!!action}
							onClick={() =>
								void run(row.model, row.loaded ? "unloading" : "loading", () =>
									row.loaded
										? update(LocalModelAction.UNLOAD_LOCAL_MODEL, row.model)
										: update(LocalModelAction.LOAD_LOCAL_MODEL, row.model, contextWindow),
								)
							}
							size="sm"
							type="button"
							variant="ghost">
							{action === "loading"
								? t("settings.localModels.loading")
								: action === "unloading"
									? t("settings.localModels.unloading")
									: row.loaded
										? t("settings.localModels.unload")
										: t("settings.localModels.load")}
						</Button>
					) : null}
					{row.installed && row.deletable ? (
						<Button
							className={QUIET_BUTTON}
							disabled={!!action}
							onClick={() => {
								if (confirmingDelete !== row.model) {
									setConfirmingDelete(row.model)
									return
								}
								void run(row.model, "deleting", async () => {
									if (row.loaded) {
										await update(LocalModelAction.UNLOAD_LOCAL_MODEL, row.model)
									}
									await update(LocalModelAction.DELETE_LOCAL_MODEL, row.model)
								})
							}}
							size="sm"
							type="button"
							variant="ghost">
							{action === "deleting"
								? t("settings.localModels.deleting")
								: confirmingDelete === row.model
									? t("settings.localModels.confirmDelete")
									: t("settings.localModels.delete")}
						</Button>
					) : null}
					{!row.installed && !pull ? (
						<Button
							className={row.fit === "too-large" ? QUIET_BUTTON : undefined}
							disabled={!status?.reachable || notEnoughDisk}
							onClick={() => download(row.model)}
							size="sm"
							type="button"
							variant={row.fit === "too-large" ? "ghost" : "default"}>
							<Download />
							{t("settings.localModels.downloadSize", { size: row.size })}
						</Button>
					) : null}
					{!row.installed && !pull && notEnoughDisk ? (
						<span className="text-xs text-error">{t("settings.localModels.notEnoughDiskSpace")}</span>
					) : null}
					{pull ? renderCancel(pull) : null}
				</div>
			</div>
		)
	}

	const downloaded = rows.filter((row) => row.section === "downloaded")
	const recommended = rows.filter((row) => row.section === "recommended")
	// Downloads started by name aren't in either list until they finish.
	const otherPulls = Object.values(pulls).filter((pull) => !rows.some((row) => row.model === pull.model))
	const customModelName = toLocalModelDownloadName(shownRuntime, customModel)

	return (
		<div>
			{renderSectionHeader("local-models")}
			<Section className="gap-3.5 pb-5">
				<div className="text-xs text-description">
					{t("settings.localModels.introBefore")}
					<span className="font-medium text-foreground">{t("settings.localModels.introUseWithCline")}</span>
					{t("settings.localModels.introAfter")}
				</div>

				{status ? (
					<div className={cn(CARD, "flex items-start gap-2.5 px-3 py-2.5")}>
						<Laptop className="mt-0.5 size-4 shrink-0 text-description" />
						<div className="flex min-w-0 flex-col gap-0.5">
							<div className="text-sm text-foreground">{describeLocalHardware(status.hardware)}</div>
							<div className="text-xs text-description">{describeMemoryBudget(status.hardware)}.</div>
						</div>
					</div>
				) : null}

				<div>
					<div className="mb-1.5 flex items-center justify-between gap-3">
						<div className="text-xs font-medium uppercase tracking-wider text-foreground/80">
							{t("settings.localModels.runModelsWith")}
						</div>
						<Button
							aria-label={t("settings.localModels.refreshAria")}
							disabled={refreshing}
							onClick={() => void refresh()}
							size="icon"
							type="button"
							variant="icon">
							<RefreshCw className={cn("size-3.5!", refreshing && "animate-spin")} />
						</Button>
					</div>
					<div className="grid grid-cols-2 gap-2">
						{(Object.keys(LOCAL_RUNTIMES) as LocalRuntime[]).map((id) => {
							const summary = status?.runtimes[id]
							const selected = id === shownRuntime
							return (
								<button
									aria-pressed={selected}
									className={cn(
										"flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-md border bg-transparent px-2.5 py-2 text-left text-foreground",
										selected
											? "border-button-background bg-button-background/10"
											: "border-editor-widget-border/50 hover:bg-list-hover",
									)}
									key={id}
									onClick={() => selectRuntime(id)}
									type="button">
									<span className="text-sm font-medium">{LOCAL_RUNTIMES[id].name}</span>
									<span className="flex items-center gap-1.5 text-xs text-description">
										<span
											className={cn(
												"inline-block size-1.5 shrink-0 rounded-full",
												summary?.reachable
													? "bg-success"
													: summary?.installed
														? "bg-warning"
														: "bg-description/50",
											)}
										/>
										{summary
											? summary.reachable
												? t("settings.localModels.running")
												: summary.installed
													? t("settings.localModels.notRunning")
													: t("settings.localModels.notInstalled")
											: t("settings.localModels.checking")}
									</span>
								</button>
							)
						})}
					</div>
					<button
						aria-expanded={showServerSettings}
						className="mt-1.5 flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs text-description hover:text-foreground"
						onClick={() => setShowServerSettings((shown) => !shown)}
						type="button">
						{showServerSettings ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
						{t("settings.localModels.serverLabel", {
							url: status?.baseUrl || LOCAL_RUNTIMES[shownRuntime].defaultBaseUrl,
						})}
					</button>
				</div>

				{showServerSettings ? (
					<ServerSettings key={shownRuntime} onSave={saveServerSettings} runtime={shownRuntime} />
				) : null}

				{status && !status.reachable ? (
					<div className={cn(CARD, "flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm")}>
						{status.install?.installed && status.install.localServer ? (
							<>
								<span>{t("settings.localModels.runtimeNotRunning", { name: runtimeName })}</span>
								<Button
									disabled={!!busy[shownRuntime]}
									onClick={() =>
										void run(shownRuntime, "starting", () => update(LocalModelAction.START_LOCAL_RUNTIME))
									}
									size="sm"
									type="button">
									{busy[shownRuntime]
										? t("settings.localModels.starting")
										: t("settings.localModels.startRuntime", { name: runtimeName })}
								</Button>
							</>
						) : status.install?.installed ? (
							<span>
								{t("settings.localModels.runtimeNotResponding", {
									name: runtimeName,
									url: status.baseUrl || LOCAL_RUNTIMES[shownRuntime].defaultBaseUrl,
								})}
							</span>
						) : (
							<span>
								{t("settings.localModels.runtimeNotInstalled", { name: runtimeName })}{" "}
								<VSCodeLink className="inline" href={LOCAL_RUNTIMES[shownRuntime].downloadUrl}>
									{t("settings.localModels.downloadRuntime", { name: runtimeName })}
								</VSCodeLink>
								{t("settings.localModels.thenRefresh")}
							</span>
						)}
					</div>
				) : null}

				{error ? (
					<div className="break-words text-xs text-error" ref={errorRef} role="alert">
						{error}
					</div>
				) : null}

				{downloaded.length > 0 ? (
					<div>
						<div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-foreground/80">
							{t("settings.localModels.downloadedModels")}
						</div>
						<div className={CARD}>{downloaded.map(renderRow)}</div>
					</div>
				) : null}

				{recommended.length > 0 ? (
					<div>
						<div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-foreground/80">
							{t("settings.localModels.recommendedModels")}
						</div>
						<div className={CARD}>{recommended.map(renderRow)}</div>
					</div>
				) : null}

				{status?.reachable ? (
					<div>
						<div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-foreground/80">
							{t("settings.localModels.downloadAnotherModel")}
						</div>
						<form
							className="flex items-center gap-2"
							onSubmit={(event) => {
								event.preventDefault()
								if (customModelName) {
									download(customModelName)
									setCustomModel("")
								}
							}}>
							<Input
								aria-label={t("settings.localModels.modelNameOrLink")}
								className="h-7 min-w-0 flex-1 px-2 py-1 text-sm"
								onChange={(event) => setCustomModel(event.target.value)}
								placeholder={t("settings.localModels.modelNameOrLink")}
								value={customModel}
							/>
							<Button disabled={!customModelName || !!pulls[customModelName]} size="sm" type="submit">
								<Download />
								{t("settings.localModels.download")}
							</Button>
						</form>
						{otherPulls.map((pull) => (
							<div className="mt-2 flex flex-col gap-1.5" key={pull.model}>
								<div className="truncate text-xs text-foreground">{pull.model}</div>
								{renderPullProgress(pull)}
								<div>{renderCancel(pull)}</div>
							</div>
						))}
					</div>
				) : null}

				<div className="text-xs text-description">{t("settings.localModels.memoryNote")}</div>
			</Section>
		</div>
	)
}

export default LocalModelsSection
