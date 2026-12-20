"use client";

import {
	DEFAULT_LOCAL_CONTEXT_WINDOW,
	describeModelPlacement,
	describeUnloadTime,
	evaluateLocalModelFit,
	formatContext,
	formatGb,
	formatMemory,
	getLocalContextWindowOptions,
	getLocalMemoryBudget,
	getLocalModelPageUrl,
	getLocalModelToUnload,
	getMachineMemoryBytes,
	getRecommendedLocalModel,
	isLocalRuntime,
	LOCAL_MODEL_CATALOG,
	LOCAL_MODEL_PULL_PROGRESS_EVENT,
	LOCAL_RUNTIMES,
	type LocalHardwareInfo,
	type LocalModelCatalogEntry,
	type LocalModelFit,
	type LocalModelPullProgress,
	type LocalModelsStatus,
	type LocalRuntime,
	normalizeLocalModelName,
	toLocalModelDownloadName,
} from "@cline/shared/browser";
import {
	CircleStop,
	Download,
	Loader2,
	Play,
	SlidersHorizontal,
	Trash2,
	X,
} from "lucide-react";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { desktopClient, openExternalUrl } from "@/lib/desktop-client";
import i18n from "@/lib/i18n";
import {
	readModelSelectionStorageFromWindow,
	selectChatModel,
} from "@/lib/model-selection";
import {
	loadProviderModels,
	publishProviderModels,
} from "@/lib/provider-model-catalog";
import { cn } from "@/lib/utils";
import { PageFrame, PageHeader } from "../page-layout";
import { InUseBadge } from "./in-use-badge";
import { LocalModelDetailsDialog } from "./local-model-details-dialog";
import { LocalRuntimeSetup } from "./local-runtime-setup";

type ModelAction = "using" | "loading" | "unloading" | "deleting";
type InstalledModel = LocalModelsStatus["installed"][number];
type RunningModel = LocalModelsStatus["running"][number];

const FIT_LABEL_KEYS: Record<
	LocalModelFit,
	{ textKey: string; className: string }
> = {
	great: {
		textKey: "settings.localModels.fitGreat",
		className: "text-emerald-600 dark:text-emerald-400",
	},
	slow: {
		textKey: "settings.localModels.fitSlow",
		className: "text-amber-700 dark:text-amber-300",
	},
	"too-large": {
		textKey: "settings.localModels.fitTooLarge",
		className: "text-destructive",
	},
};

const CAPABILITY_LABEL_KEYS: Record<string, string> = {
	tools: "settings.localModels.capability.tools",
	thinking: "settings.localModels.capability.thinking",
	vision: "settings.localModels.capability.vision",
};

/** Polling is quicker while waiting for the user to install or start the runtime. */
const WAITING_FOR_RUNTIME_POLL_MS = 3000;
const POLL_MS = 10_000;
const RUNTIME_STORAGE_KEY = "cline.local-models.runtime.v1";

const RUNTIME_BLURB_KEYS: Record<LocalRuntime, string> = {
	ollama: "settings.localModels.runtimeBlurbOllama",
	lmstudio: "settings.localModels.runtimeBlurbLmStudio",
};

/** The runtime picked here before, else the one Cline is chatting with. */
function readPreferredRuntime(): LocalRuntime | undefined {
	if (typeof window === "undefined") {
		return undefined;
	}
	const saved = window.localStorage.getItem(RUNTIME_STORAGE_KEY);
	if (isLocalRuntime(saved)) {
		return saved;
	}
	const { lastProvider } = readModelSelectionStorageFromWindow();
	return isLocalRuntime(lastProvider) ? lastProvider : undefined;
}

function readChatSelection(): { provider: string; model?: string } {
	const selection = readModelSelectionStorageFromWindow();
	return {
		provider: selection.lastProvider,
		model: selection.lastModelByProvider[selection.lastProvider],
	};
}

function describeHardware(hardware: LocalHardwareInfo): string {
	const memory = `${Math.round(hardware.totalMemoryGb)} GB`;
	if (hardware.unifiedMemory) {
		return i18n.t("settings.localModels.hardwareUnified", {
			cpu: hardware.cpuModel,
			memory,
		});
	}
	if (hardware.gpus.length > 0) {
		const gpus = hardware.gpus
			.map((gpu) => `${gpu.name} (${Math.round(gpu.memoryGb)} GB)`)
			.join(", ");
		return i18n.t("settings.localModels.hardwareGpu", {
			gpus,
			memory,
		});
	}
	return i18n.t("settings.localModels.hardwareNoGpu", {
		cpu: hardware.cpuModel,
		memory,
	});
}

function describeRunning(running: RunningModel) {
	const placement = describeModelPlacement(running);
	return [
		placement
			? i18n.t("settings.localModels.loadedOn", { placement })
			: i18n.t("settings.localModels.loaded"),
		formatMemory(running.sizeBytes),
		running.contextLength > 0 ? formatContext(running.contextLength) : "",
		describeUnloadTime(running.expiresAtMs) ?? "",
	]
		.filter(Boolean)
		.join(" · ");
}

function describeInstalled(model: InstalledModel) {
	return [
		formatGb(model.sizeBytes),
		model.parameterSize,
		model.quantization,
		...model.capabilities
			.map((capability) => i18n.t(CAPABILITY_LABEL_KEYS[capability]))
			.filter(Boolean),
		model.contextLength > 0
			? i18n.t("settings.localModels.upToContext", {
					context: formatContext(model.contextLength),
				})
			: "",
	]
		.filter(Boolean)
		.join(" · ");
}

function SectionHeading({
	title,
	aside,
}: {
	title: string;
	aside?: ReactNode;
}) {
	return (
		<div className="mb-2 flex items-baseline justify-between gap-3">
			<p className="text-sm font-semibold text-foreground">{title}</p>
			{aside ? (
				<span className="text-xs text-muted-foreground">{aside}</span>
			) : null}
		</div>
	);
}

function StorageBar({
	modelsBytes,
	disk,
}: {
	modelsBytes: number;
	disk: NonNullable<LocalModelsStatus["disk"]>;
}) {
	const { t } = useTranslation();
	const percent = (bytes: number) =>
		`${Math.max(0, Math.min(100, (bytes / disk.totalBytes) * 100))}%`;
	const otherBytes = Math.max(
		0,
		disk.totalBytes - disk.freeBytes - modelsBytes,
	);
	return (
		<div className="mb-3 flex flex-col gap-1.5">
			<div className="flex h-2 overflow-hidden rounded-full bg-muted">
				<div className="bg-primary" style={{ width: percent(modelsBytes) }} />
				<div
					className="bg-muted-foreground/30"
					style={{ width: percent(otherBytes) }}
				/>
			</div>
			<div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
				<span className="flex items-center gap-1.5">
					<span className="inline-block size-2 rounded-full bg-primary" />
					{t("settings.localModels.storageModels")} {formatGb(modelsBytes)}
				</span>
				<span className="flex items-center gap-1.5">
					<span className="inline-block size-2 rounded-full bg-muted-foreground/30" />
					{t("settings.localModels.storageOther")} {formatGb(otherBytes)}
				</span>
				<span className="flex items-center gap-1.5">
					<span className="inline-block size-2 rounded-full border bg-muted" />
					{t("settings.localModels.storageFree")} {formatGb(disk.freeBytes)}
				</span>
			</div>
		</div>
	);
}

function RuntimePicker({
	value,
	runtimes,
	onChange,
}: {
	value: LocalRuntime | undefined;
	runtimes: LocalModelsStatus["runtimes"] | undefined;
	onChange: (runtime: LocalRuntime) => void;
}) {
	const { t } = useTranslation();
	return (
		<div>
			<SectionHeading title={t("settings.localModels.runModelsWith")} />
			<RadioGroup
				aria-label={t("settings.localModels.runtimeAriaLabel")}
				className="sm:grid-cols-2"
				onValueChange={(next) => {
					if (isLocalRuntime(next)) onChange(next);
				}}
				value={value ?? ""}
			>
				{(Object.keys(LOCAL_RUNTIMES) as LocalRuntime[]).map((runtime) => {
					const summary = runtimes?.[runtime];
					return (
						<label
							className="flex cursor-pointer items-start gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-surface-hover has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:ring-1 has-[[data-state=checked]]:ring-primary"
							htmlFor={`local-runtime-${runtime}`}
							key={runtime}
						>
							<RadioGroupItem
								className="mt-0.5"
								id={`local-runtime-${runtime}`}
								value={runtime}
							/>
							<span className="flex min-w-0 flex-1 flex-col gap-1.5">
								<span className="flex items-center justify-between gap-2">
									<span className="text-sm font-semibold text-foreground">
										{LOCAL_RUNTIMES[runtime].name}
									</span>
									{summary ? (
										<span className="flex items-center gap-1.5 text-xs text-muted-foreground">
											<span
												className={cn(
													"inline-block size-2 rounded-full",
													summary.reachable
														? "bg-emerald-500"
														: summary.installed
															? "bg-amber-500"
															: "bg-muted-foreground/40",
												)}
											/>
											{summary.reachable
												? t("settings.localModels.runtimeRunning")
												: summary.installed
													? t("settings.localModels.runtimeNotRunning")
													: t("settings.localModels.runtimeNotInstalled")}
										</span>
									) : null}
								</span>
								<span className="text-xs text-muted-foreground">
									{t(RUNTIME_BLURB_KEYS[runtime])}
								</span>
							</span>
						</label>
					);
				})}
			</RadioGroup>
		</div>
	);
}

/** The runtime provider's server address and key, the same settings as Provider → BYOK. */
function ServerSettings({
	runtime,
	baseUrl,
	busy,
	onSave,
}: {
	runtime: LocalRuntime;
	baseUrl: string | undefined;
	/** A model action is running; it would finish against the new address. */
	busy: boolean;
	onSave: (settings: { base_url: string; api_key?: string }) => Promise<void>;
}) {
	const { t } = useTranslation();
	const [editing, setEditing] = useState(false);
	const [url, setUrl] = useState("");
	const [apiKey, setApiKey] = useState("");
	const [error, setError] = useState<string>();
	const { name, defaultBaseUrl } = LOCAL_RUNTIMES[runtime];
	const urlId = useId();
	const apiKeyId = useId();

	if (!editing) {
		return (
			<p className="text-xs text-muted-foreground">
				{t("settings.localModels.serverLabel")}: {baseUrl || defaultBaseUrl} ·{" "}
				<button
					className="cursor-pointer underline underline-offset-2 hover:text-foreground"
					onClick={() => {
						setUrl(baseUrl ?? "");
						setApiKey("");
						setError(undefined);
						setEditing(true);
					}}
					type="button"
				>
					{t("settings.localModels.change")}
				</button>
			</p>
		);
	}
	return (
		<form
			className="flex max-w-xl flex-col gap-3 rounded-lg border bg-card px-4 py-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (busy) {
					return;
				}
				if (url.trim() && !URL.canParse(url.trim())) {
					setError(t("settings.localModels.invalidUrl", { url: url.trim() }));
					return;
				}
				onSave({ base_url: url.trim(), ...(apiKey ? { api_key: apiKey } : {}) })
					.then(() => setEditing(false))
					.catch((saveError) =>
						setError(
							saveError instanceof Error
								? saveError.message
								: String(saveError),
						),
					);
			}}
		>
			<label
				className="flex flex-col gap-1 text-xs text-muted-foreground"
				htmlFor={urlId}
			>
				{t("settings.localModels.serverUrlLabel", { name })}
				<Input
					id={urlId}
					onChange={(event) => setUrl(event.target.value)}
					placeholder={t("settings.localModels.urlPlaceholder", {
						defaultBaseUrl,
					})}
					value={url}
				/>
			</label>
			<label
				className="flex flex-col gap-1 text-xs text-muted-foreground"
				htmlFor={apiKeyId}
			>
				{t("settings.localModels.apiKeyLabel")}
				<Input
					id={apiKeyId}
					onChange={(event) => setApiKey(event.target.value)}
					placeholder={t("settings.localModels.apiKeyPlaceholder")}
					type="password"
					value={apiKey}
				/>
			</label>
			{error ? (
				<p className="break-words text-xs text-destructive" role="alert">
					{error}
				</p>
			) : null}
			<div className="flex items-center gap-2">
				<Button
					disabled={busy}
					size="sm"
					title={busy ? t("settings.localModels.busyTitle") : undefined}
					type="submit"
				>
					{t("settings.localModels.save")}
				</Button>
				<Button
					onClick={() => setEditing(false)}
					size="sm"
					type="button"
					variant="ghost"
				>
					{t("settings.localModels.cancel")}
				</Button>
			</div>
		</form>
	);
}

export function LocalModelsContent() {
	const { t } = useTranslation();
	const [runtime, setRuntime] = useState(readPreferredRuntime);
	const runtimeRef = useRef(runtime);
	const refreshGenerationRef = useRef(0);
	const [status, setStatus] = useState<LocalModelsStatus>();
	const [refreshing, setRefreshing] = useState(false);
	const [pulls, setPulls] = useState<Record<string, LocalModelPullProgress>>(
		{},
	);
	const [actions, setActions] = useState<Record<string, ModelAction>>({});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [chatSelection, setChatSelection] = useState(readChatSelection);
	const [detailsModel, setDetailsModel] = useState<string>();
	const [pendingDelete, setPendingDelete] = useState<InstalledModel>();
	const [customModel, setCustomModel] = useState("");
	/** Context lengths picked here, by model, until they are applied. */
	const [contextChoices, setContextChoices] = useState<Record<string, number>>(
		{},
	);
	const shownRuntime = runtime ?? status?.runtime ?? "ollama";
	const runtimeName = LOCAL_RUNTIMES[shownRuntime].name;
	const normalize = (name: string) =>
		normalizeLocalModelName(shownRuntime, name);
	const activeModel =
		chatSelection.provider === shownRuntime && chatSelection.model
			? normalize(chatSelection.model)
			: undefined;

	const setModelError = useCallback(
		(model: string, message: string | undefined) => {
			setErrors(({ [model]: _, ...rest }) =>
				message ? { ...rest, [model]: message } : rest,
			);
		},
		[],
	);

	const refresh = useCallback(async ({ quiet = false } = {}) => {
		if (!quiet) setRefreshing(true);
		const generation = ++refreshGenerationRef.current;
		try {
			const requested = runtimeRef.current;
			// Without a saved choice, the backend picks whichever runtime is set up.
			const next = await desktopClient.invoke<LocalModelsStatus>(
				"get_local_models_status",
				requested ? { runtime: requested } : undefined,
			);
			if (
				requested !== runtimeRef.current ||
				generation !== refreshGenerationRef.current
			) {
				return;
			}
			if (!requested) {
				runtimeRef.current = next.runtime;
				setRuntime(next.runtime);
			}
			setStatus(next);
			// Downloads keep running in the backend while this page is closed.
			setPulls((prev) =>
				Object.fromEntries(
					next.activePulls.map((pull) => [
						pull.model,
						prev[pull.model] ?? pull,
					]),
				),
			);
		} catch (error) {
			console.error("Failed to read local models status:", error);
		} finally {
			if (!quiet) setRefreshing(false);
		}
	}, []);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	useEffect(
		() =>
			desktopClient.subscribe(LOCAL_MODEL_PULL_PROGRESS_EVENT, (payload) => {
				const progress = payload as LocalModelPullProgress;
				if (progress.runtime !== runtimeRef.current) {
					return;
				}
				if (!progress.done) {
					setPulls((prev) => ({ ...prev, [progress.model]: progress }));
					return;
				}
				setPulls(({ [progress.model]: _, ...rest }) => rest);
				setModelError(progress.model, progress.error);
				void refresh();
			}),
		[refresh, setModelError],
	);

	const reachable = status?.reachable ?? false;
	// Runtimes can start, stop, load a model for a chat, or unload an idle one at any time.
	useEffect(() => {
		const timer = window.setInterval(
			() => void refresh({ quiet: true }),
			reachable ? POLL_MS : WAITING_FOR_RUNTIME_POLL_MS,
		);
		const onFocus = () => void refresh({ quiet: true });
		window.addEventListener("focus", onFocus);
		return () => {
			window.clearInterval(timer);
			window.removeEventListener("focus", onFocus);
		};
	}, [reachable, refresh]);

	const selectRuntime = (next: LocalRuntime) => {
		window.localStorage.setItem(RUNTIME_STORAGE_KEY, next);
		if (next === runtimeRef.current) {
			return;
		}
		runtimeRef.current = next;
		setRuntime(next);
		setStatus(undefined);
		setPulls({});
		setErrors({});
		void refresh();
	};

	const saveServerSettings = async (settings: {
		base_url: string;
		api_key?: string;
	}) => {
		// Actions go to whichever address is saved, so the old server's models leave the screen first.
		refreshGenerationRef.current++;
		setStatus(undefined);
		setPulls({});
		setErrors({});
		setPendingDelete(undefined);
		try {
			await desktopClient.invoke("save_provider_settings", {
				provider: shownRuntime,
				...settings,
			});
		} finally {
			void refresh();
		}
	};

	const startRuntime = async () => {
		const { started } = await desktopClient.invoke<{ started: boolean }>(
			"start_local_runtime",
			{ runtime: shownRuntime },
			{ timeoutMs: 75_000 },
		);
		await refresh();
		if (!started) {
			throw new Error(
				t("settings.localModels.runtimeTimeout", { runtime: runtimeName }),
			);
		}
	};

	const runAction = useCallback(
		async (model: string, action: ModelAction, run: () => Promise<unknown>) => {
			setActions((prev) => ({ ...prev, [model]: action }));
			setModelError(model, undefined);
			try {
				await run();
			} catch (error) {
				setModelError(
					model,
					error instanceof Error ? error.message : String(error),
				);
			} finally {
				setActions(({ [model]: _, ...rest }) => rest);
				void refresh();
			}
		},
		[refresh, setModelError],
	);

	const startPull = useCallback(
		async (model: string) => {
			setModelError(model, undefined);
			try {
				const progress = await desktopClient.invoke<LocalModelPullProgress>(
					"pull_local_model",
					{ runtime: runtimeRef.current, model },
				);
				setPulls((prev) => ({ ...prev, [model]: prev[model] ?? progress }));
			} catch (error) {
				setModelError(
					model,
					error instanceof Error ? error.message : String(error),
				);
			}
		},
		[setModelError],
	);

	const catalogEntryFor = (model: string) =>
		LOCAL_MODEL_CATALOG.find(
			(entry) => normalize(entry.ids[shownRuntime]) === model,
		);

	const contextWindowFor = (model: string) => {
		if (model === activeModel && status?.contextWindow) {
			return status.contextWindow;
		}
		return (
			catalogEntryFor(model)?.contextWindow ?? DEFAULT_LOCAL_CONTEXT_WINDOW
		);
	};

	const loadModel = (model: string, contextWindow: number) =>
		// Loading a large model can take minutes.
		desktopClient.invoke(
			"load_local_model",
			{ runtime: shownRuntime, model, contextWindow },
			{ timeoutMs: null },
		);

	const unloadModel = (model: string) =>
		runAction(model, "unloading", () =>
			desktopClient.invoke("unload_local_model", {
				runtime: shownRuntime,
				model,
			}),
		);

	const switchToModel = (model: string, preferredContextWindow: number) =>
		runAction(model, "using", async () => {
			// Runtimes won't load past the model's own limit, so chat mustn't assume more.
			const limit = installed.get(model)?.contextLength;
			const contextWindow = limit
				? Math.min(preferredContextWindow, limit)
				: preferredContextWindow;
			const provider = shownRuntime;
			const previous = getLocalModelToUnload(chatSelection, {
				runtime: provider,
				model,
			});
			await desktopClient.invoke("save_provider_settings", {
				provider,
				settings: { model, contextWindow },
			});
			// The composer only offers providers whose models it knows about.
			publishProviderModels(provider, await loadProviderModels(provider));
			selectChatModel(provider, model);
			setChatSelection({ provider, model });
			// Freed first, so the two models never have to fit in memory together.
			if (previous) {
				await desktopClient
					.invoke("unload_local_model", previous)
					.catch(() => {});
			}
			// Warm the model up so the first message doesn't wait on a cold load.
			await loadModel(model, contextWindow);
		});

	const installed = useMemo(
		() =>
			new Map(
				(status?.installed ?? []).map((model) => [
					normalizeLocalModelName(status?.runtime ?? "ollama", model.name),
					model,
				]),
			),
		[status],
	);
	const running = useMemo(
		() =>
			new Map(
				(status?.running ?? []).map((model) => [
					normalizeLocalModelName(status?.runtime ?? "ollama", model.name),
					model,
				]),
			),
		[status],
	);
	const hardware = status?.hardware;
	const disk = status?.disk;
	const recommended = hardware ? getRecommendedLocalModel(hardware) : undefined;
	const installedBySize = [...installed.entries()].sort(
		([, a], [, b]) => b.sizeBytes - a.sizeBytes,
	);
	const modelsBytes = installedBySize.reduce(
		(sum, [, model]) => sum + model.sizeBytes,
		0,
	);
	const machineMemoryBytes = hardware ? getMachineMemoryBytes(hardware) : 0;
	const loadedBytes = [...running.values()].reduce(
		(sum, model) => sum + model.sizeBytes,
		0,
	);

	const renderModelRow = (
		model: string,
		{
			title,
			entry,
			details,
			section,
		}: {
			title: string;
			entry?: LocalModelCatalogEntry;
			details: ReactNode;
			section: "recommended" | "downloaded";
		},
	) => {
		const name = normalize(model);
		const installedModel = installed.get(name);
		const runningModel = running.get(name);
		const pull = pulls[model];
		const action = actions[name];
		const error = errors[model] ?? errors[name];
		const isActive = name === activeModel;
		const fit =
			entry && hardware
				? evaluateLocalModelFit(entry.memoryGb, hardware)
				: undefined;
		// Runtimes won't load past the model's own limit.
		const limit = installedModel?.contextLength ?? 0;
		const savedContext = limit
			? Math.min(contextWindowFor(name), limit)
			: contextWindowFor(name);
		const contextWindow = contextChoices[name] ?? savedContext;
		const contextOptions = getLocalContextWindowOptions(limit);
		const pullPercent =
			pull && pull.total > 0 ? (pull.completed / pull.total) * 100 : 0;
		const notEnoughDisk =
			!!entry && !!disk && entry.sizeGb * 1e9 > disk.freeBytes;

		return (
			<div
				className="flex flex-col gap-2 border-b px-4 py-4 last:border-b-0"
				key={`${section}-${model}`}
			>
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-sm font-semibold text-foreground">{title}</span>
					{section === "recommended" && entry && entry === recommended ? (
						<Badge>{t("settings.localModels.recommendedBadge")}</Badge>
					) : null}
					{isActive ? (
						<Badge
							className="border-emerald-400/50 text-emerald-600 dark:text-emerald-400"
							variant="outline"
						>
							{t("settings.inUse")}
						</Badge>
					) : null}
					{section === "recommended"
						? entry?.tags.map((tag) => (
								<Badge key={tag} variant="muted">
									{tag}
								</Badge>
							))
						: null}
				</div>
				{section === "recommended" && entry ? (
					<p className="text-sm text-muted-foreground">{entry.description}</p>
				) : null}
				<p className="text-xs text-muted-foreground">
					{details}
					{fit ? (
						<span className={FIT_LABEL_KEYS[fit].className}>
							{" "}
							· {t(FIT_LABEL_KEYS[fit].textKey)}
						</span>
					) : null}
					{entry ? (
						<>
							{" · "}
							<button
								className="cursor-pointer underline underline-offset-2 hover:text-foreground"
								onClick={() =>
									void openExternalUrl(
										getLocalModelPageUrl(shownRuntime, entry.ids[shownRuntime]),
									)
								}
								type="button"
							>
								{t("settings.localModels.modelPage")}
							</button>
						</>
					) : null}
				</p>
				{installedModel ? (
					<div className="flex max-w-md items-center gap-3 text-xs text-muted-foreground">
						<span className="shrink-0">
							{t("settings.localModels.contextLength")}
						</span>
						<Slider
							aria-label={t("settings.localModels.contextAria", { name })}
							max={contextOptions.length - 1}
							min={0}
							onValueChange={([index]) =>
								setContextChoices((prev) => ({
									...prev,
									[name]: contextOptions[index],
								}))
							}
							step={1}
							value={[
								Math.max(
									0,
									contextOptions.findIndex((option) => option >= contextWindow),
								),
							]}
						/>
						<span className="w-10 shrink-0 text-foreground">
							{Math.round(contextWindow / 1024)}K
						</span>
					</div>
				) : null}
				{runningModel ? (
					<p className="flex items-center gap-1.5 text-xs text-foreground">
						<span className="inline-block size-2 rounded-full bg-emerald-500" />
						{describeRunning(runningModel)}
					</p>
				) : null}
				{pull ? (
					<div className="flex max-w-md flex-col gap-1">
						<Progress
							aria-label={t("settings.localModels.downloadingAria", { name })}
							className="h-1.5"
							value={pullPercent}
						/>
						<div className="flex justify-between gap-2 text-xs text-muted-foreground">
							<span className="truncate">
								{pull.total > 0
									? t("settings.localModels.downloadingProgress", {
											completed: formatGb(pull.completed),
											total: formatGb(pull.total),
										})
									: pull.status}
							</span>
							{pull.total > 0 ? <span>{Math.floor(pullPercent)}%</span> : null}
						</div>
					</div>
				) : null}
				{error ? (
					<p className="break-words text-xs text-destructive" role="alert">
						{error}
					</p>
				) : null}
				<div className="mt-1 flex flex-wrap items-center gap-2">
					{!installedModel && !pull ? (
						<Button
							disabled={!reachable || notEnoughDisk}
							onClick={() => void startPull(model)}
							size="sm"
							type="button"
							variant={fit === "too-large" ? "outline" : "default"}
						>
							<Download />
							{entry
								? t("settings.localModels.downloadWithSize", {
										size: entry.sizeGb,
									})
								: t("settings.localModels.download")}
						</Button>
					) : null}
					{!installedModel && !pull && notEnoughDisk && disk ? (
						<span className="text-xs text-destructive">
							{t("settings.localModels.notEnoughDisk", {
								free: formatGb(disk.freeBytes),
							})}
						</span>
					) : null}
					{pull && LOCAL_RUNTIMES[shownRuntime].canCancelDownloads ? (
						<Button
							onClick={() =>
								void desktopClient.invoke("cancel_local_model_pull", {
									runtime: shownRuntime,
									model,
								})
							}
							size="sm"
							type="button"
							variant="outline"
						>
							<X />
							{t("settings.localModels.cancel")}
						</Button>
					) : null}
					{installedModel && (!isActive || contextWindow !== savedContext) ? (
						<Button
							disabled={!!action}
							onClick={() => void switchToModel(name, contextWindow)}
							size="sm"
							type="button"
						>
							{action === "using" ? <Loader2 className="animate-spin" /> : null}
							{isActive && action !== "using"
								? t("settings.localModels.applyContextLength")
								: t("settings.localModels.useWithCline")}
						</Button>
					) : null}
					{installedModel && !runningModel ? (
						<Button
							disabled={!!action}
							onClick={() =>
								void runAction(name, "loading", () =>
									loadModel(name, contextWindow),
								)
							}
							size="sm"
							type="button"
							variant="outline"
						>
							{action === "loading" ? (
								<Loader2 className="animate-spin" />
							) : (
								<Play />
							)}
							{action === "loading"
								? t("settings.localModels.loading")
								: t("settings.localModels.load")}
						</Button>
					) : null}
					{runningModel ? (
						<Button
							disabled={!!action}
							onClick={() => void unloadModel(name)}
							size="sm"
							type="button"
							variant="outline"
						>
							{action === "unloading" ? (
								<Loader2 className="animate-spin" />
							) : (
								<CircleStop />
							)}
							{t("settings.localModels.unload")}
						</Button>
					) : null}
					{installedModel ? (
						<Button
							onClick={() => setDetailsModel(name)}
							size="sm"
							type="button"
							variant="ghost"
						>
							<SlidersHorizontal />
							{t("settings.localModels.details")}
						</Button>
					) : null}
					{installedModel && section === "downloaded" ? (
						<Button
							disabled={!!action || !installedModel.deletable}
							onClick={() => setPendingDelete(installedModel)}
							size="sm"
							title={
								installedModel.deletable
									? undefined
									: t("settings.localModels.deleteTitleHint", {
											runtime: runtimeName,
										})
							}
							type="button"
							variant="ghost"
						>
							{action === "deleting" ? (
								<Loader2 className="animate-spin" />
							) : (
								<Trash2 />
							)}
							{t("settings.localModels.delete")}
						</Button>
					) : null}
				</div>
			</div>
		);
	};

	const budget = hardware ? getLocalMemoryBudget(hardware) : undefined;
	const notDownloaded = LOCAL_MODEL_CATALOG.filter(
		(entry) => !installed.has(normalize(entry.ids[shownRuntime])),
	);
	// Downloads started by name aren't in either list until they finish.
	const isListed = (model: string) =>
		installed.has(normalize(model)) ||
		notDownloaded.some((entry) => entry.ids[shownRuntime] === model);
	const otherPulls = Object.values(pulls).filter(
		(pull) => !isListed(pull.model),
	);
	const otherErrors = Object.entries(errors).filter(
		([model]) => !isListed(model),
	);
	const customModelName = toLocalModelDownloadName(shownRuntime, customModel);
	const deleteName = pendingDelete ? normalize(pendingDelete.name) : undefined;

	return (
		<PageFrame>
			<PageHeader
				description={
					<>
						{t("settings.localModels.descriptionBefore")}{" "}
						<span className="font-medium text-foreground">
							{t("settings.localModels.useWithCline")}
						</span>{" "}
						{t("settings.localModels.descriptionAfter")}
					</>
				}
				meta={<InUseBadge section="Local Models" />}
				title={t("settings.sections.localModels")}
			/>
			<section className="flex max-w-3xl flex-col gap-6">
				{hardware ? (
					<div className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3">
						<span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
							{t("settings.localModels.hardwareLabel")}
						</span>
						<span className="text-sm text-foreground">
							{describeHardware(hardware)}
						</span>
						{budget ? (
							<span className="text-xs text-muted-foreground">
								{budget.gpuGb > 0
									? t("settings.localModels.budgetGpu", {
											gb: Math.floor(budget.gpuGb),
										})
									: t("settings.localModels.budgetCpu")}
							</span>
						) : null}
					</div>
				) : null}

				<RuntimePicker
					onChange={selectRuntime}
					runtimes={status?.runtimes}
					value={runtime}
				/>

				<ServerSettings
					baseUrl={status?.baseUrl}
					busy={Object.keys(actions).length > 0}
					key={`server-${shownRuntime}`}
					onSave={saveServerSettings}
					runtime={shownRuntime}
				/>

				<LocalRuntimeSetup
					key={shownRuntime}
					onRefresh={() => void refresh()}
					onStart={startRuntime}
					refreshing={refreshing}
					runtime={shownRuntime}
					status={status}
				/>

				{running.size > 0 ? (
					<div>
						<SectionHeading
							aside={
								machineMemoryBytes > 0
									? t("settings.localModels.memoryOfMemory", {
											loaded: formatMemory(loadedBytes),
											total: formatMemory(machineMemoryBytes),
										})
									: undefined
							}
							title={t("settings.localModels.loadedInMemory")}
						/>
						<div className="overflow-hidden rounded-lg border">
							{[...running.entries()].map(([name, model]) => (
								<div
									className="flex items-center gap-4 border-b px-4 py-3 last:border-b-0"
									key={name}
								>
									<div className="flex min-w-0 flex-1 flex-col gap-1.5">
										<div className="flex items-center gap-2">
											<span className="inline-block size-2 shrink-0 rounded-full bg-emerald-500" />
											<span className="truncate text-sm font-medium text-foreground">
												{name}
											</span>
											{name === activeModel ? (
												<Badge
													className="border-emerald-400/50 text-emerald-600 dark:text-emerald-400"
													variant="outline"
												>
													{t("settings.inUse")}
												</Badge>
											) : null}
										</div>
										{machineMemoryBytes > 0 ? (
											<Progress
												aria-label={t("settings.localModels.memoryUseAria", {
													name,
												})}
												className="h-1.5 max-w-md"
												value={(model.sizeBytes / machineMemoryBytes) * 100}
											/>
										) : null}
										<span className="text-xs text-muted-foreground">
											{describeRunning(model)}
										</span>
										{errors[name] ? (
											<span className="text-xs text-destructive" role="alert">
												{errors[name]}
											</span>
										) : null}
									</div>
									<Button
										disabled={!!actions[name]}
										onClick={() => void unloadModel(name)}
										size="sm"
										type="button"
										variant="outline"
									>
										{actions[name] === "unloading" ? (
											<Loader2 className="animate-spin" />
										) : (
											<CircleStop />
										)}
										{t("settings.localModels.unload")}
									</Button>
								</div>
							))}
						</div>
					</div>
				) : null}

				{installedBySize.length > 0 ? (
					<div>
						<SectionHeading
							aside={t(
								"settings.localModels.modelsCount",
								installedBySize.length,
								{
									size: formatGb(modelsBytes),
								},
							)}
							title={t("settings.localModels.downloadedModels")}
						/>
						{disk ? <StorageBar disk={disk} modelsBytes={modelsBytes} /> : null}
						<div className="overflow-hidden rounded-lg border">
							{installedBySize.map(([name, model]) =>
								renderModelRow(name, {
									title:
										catalogEntryFor(name)?.name ??
										model.displayName ??
										model.name,
									entry: catalogEntryFor(name),
									section: "downloaded",
									details:
										catalogEntryFor(name) || model.displayName
											? `${model.name} · ${describeInstalled(model)}`
											: describeInstalled(model),
								}),
							)}
						</div>
					</div>
				) : null}

				{notDownloaded.length > 0 ? (
					<div>
						<SectionHeading
							title={t("settings.localModels.recommendedModels")}
						/>
						<div className="overflow-hidden rounded-lg border">
							{notDownloaded.map((entry) =>
								renderModelRow(entry.ids[shownRuntime], {
									title: entry.name,
									entry,
									section: "recommended",
									details: t("settings.localModels.recommendedDetails", {
										id: entry.ids[shownRuntime],
										size: entry.sizeGb,
										memory: entry.memoryGb,
										context: formatContext(entry.contextWindow),
									}),
								}),
							)}
						</div>
					</div>
				) : null}

				{reachable ? (
					<div>
						<SectionHeading title={t("settings.localModels.downloadAnother")} />
						<form
							className="flex max-w-xl items-center gap-2"
							onSubmit={(event) => {
								event.preventDefault();
								if (customModelName) {
									void startPull(customModelName);
									setCustomModel("");
								}
							}}
						>
							<Input
								aria-label={t("settings.localModels.modelInputPlaceholder")}
								onChange={(event) => setCustomModel(event.target.value)}
								placeholder={t("settings.localModels.modelInputPlaceholder")}
								value={customModel}
							/>
							<Button
								disabled={!customModelName || !!pulls[customModelName]}
								size="sm"
								type="submit"
							>
								<Download />
								{t("settings.localModels.download")}
							</Button>
						</form>
						{otherPulls.map((pull) => {
							const percent =
								pull.total > 0 ? (pull.completed / pull.total) * 100 : 0;
							return (
								<div
									className="mt-3 flex max-w-md flex-col gap-1"
									key={pull.model}
								>
									<span className="truncate text-sm text-foreground">
										{pull.model}
									</span>
									<Progress
										aria-label={t("settings.localModels.downloadingAria", {
											name: pull.model,
										})}
										className="h-1.5"
										value={percent}
									/>
									<div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
										<span className="truncate">
											{pull.total > 0
												? t("settings.localModels.downloadingProgress", {
														completed: formatGb(pull.completed),
														total: formatGb(pull.total),
													})
												: pull.status}
										</span>
										{LOCAL_RUNTIMES[shownRuntime].canCancelDownloads ? (
											<Button
												onClick={() =>
													void desktopClient.invoke("cancel_local_model_pull", {
														runtime: shownRuntime,
														model: pull.model,
													})
												}
												size="sm"
												type="button"
												variant="ghost"
											>
												<X />
												{t("settings.localModels.cancel")}
											</Button>
										) : null}
									</div>
								</div>
							);
						})}
						{otherErrors.map(([model, message]) => (
							<p
								className="mt-2 break-words text-xs text-destructive"
								key={model}
								role="alert"
							>
								{model}: {message}
							</p>
						))}
					</div>
				) : null}

				<p className="text-xs text-muted-foreground">
					{shownRuntime === "ollama" ? (
						<>
							{t("settings.localModels.noteOllamaBefore")}{" "}
							<code>OLLAMA_KEEP_ALIVE</code>
							{t("settings.localModels.noteOllamaAfter")}
						</>
					) : (
						t("settings.localModels.noteLmStudio")
					)}
				</p>
			</section>

			<LocalModelDetailsDialog
				contextWindow={detailsModel ? contextWindowFor(detailsModel) : 0}
				model={detailsModel}
				onOpenChange={(open) => {
					if (!open) setDetailsModel(undefined);
				}}
				running={detailsModel ? running.get(detailsModel) : undefined}
				runtime={shownRuntime}
				sizeBytes={
					detailsModel ? (installed.get(detailsModel)?.sizeBytes ?? 0) : 0
				}
			/>

			<AlertDialog
				onOpenChange={(open) => {
					if (!open) setPendingDelete(undefined);
				}}
				open={!!pendingDelete}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t("settings.localModels.deleteTitle", {
								name: pendingDelete?.name ?? "",
							})}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t("settings.localModels.deleteFrees", {
								size: formatGb(pendingDelete?.sizeBytes ?? 0),
							})}
							{deleteName === activeModel
								? t("settings.localModels.deleteActiveWarning")
								: ""}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>
							{t("settings.localModels.cancel")}
						</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-white hover:bg-destructive/90"
							onClick={() => {
								if (deleteName) {
									void runAction(deleteName, "deleting", async () => {
										const args = { runtime: shownRuntime, model: deleteName };
										if (running.has(deleteName)) {
											await desktopClient.invoke("unload_local_model", args);
										}
										await desktopClient.invoke("delete_local_model", args);
									});
								}
							}}
						>
							{t("settings.localModels.delete")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</PageFrame>
	);
}
