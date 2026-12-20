"use client";

import {
	LOCAL_RUNTIMES,
	type LocalModelsStatus,
	type LocalRuntime,
} from "@cline/shared/browser";
import { Check, Copy, Download, Loader2, Play, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { openExternalUrl } from "@/lib/desktop-client";
import { cn } from "@/lib/utils";

const LINUX_INSTALL_COMMAND = "curl -fsSL https://ollama.com/install.sh | sh";
const LMSTUDIO_DOWNLOAD_URL = "https://lmstudio.ai/download";
const LMSTUDIO_HEADLESS_INSTALL_COMMAND =
	"curl -fsSL https://lmstudio.ai/install.sh | bash";
const LMSTUDIO_HEADLESS_INSTALL_COMMAND_WINDOWS =
	"irm https://lmstudio.ai/install.ps1 | iex";

const DOWNLOADS: Record<string, { labelKey: string; url: string }> = {
	darwin: {
		labelKey: "settings.localRuntime.downloadOllamaMac",
		url: "https://ollama.com/download/mac",
	},
	win32: {
		labelKey: "settings.localRuntime.downloadOllamaWindows",
		url: "https://ollama.com/download/windows",
	},
};

function StatusLine({
	tone,
	children,
	refreshing,
	onRefresh,
}: {
	tone: "pending" | "ok" | "error";
	children: React.ReactNode;
	refreshing: boolean;
	onRefresh: () => void;
}) {
	const { t } = useTranslation();
	return (
		<div className="flex items-center gap-2 text-sm">
			<span
				className={cn(
					"inline-block size-2 shrink-0 rounded-full",
					tone === "ok"
						? "bg-emerald-500"
						: tone === "error"
							? "bg-destructive"
							: "bg-muted-foreground/40",
				)}
			/>
			<span className="flex-1 text-foreground">{children}</span>
			<Button
				aria-label={t("settings.localRuntime.checkAgain")}
				disabled={refreshing}
				onClick={onRefresh}
				size="icon"
				title={t("settings.localRuntime.checkAgain")}
				type="button"
				variant="ghost"
			>
				<RefreshCw className={refreshing ? "animate-spin" : ""} />
			</Button>
		</div>
	);
}

function CopyableCommand({ command }: { command: string }) {
	const { t } = useTranslation();
	const [copied, setCopied] = useState(false);
	return (
		<div className="flex items-center gap-2 rounded-md border bg-muted/40 py-1 pr-1 pl-3">
			<code className="flex-1 overflow-x-auto whitespace-nowrap text-xs">
				{command}
			</code>
			<Button
				aria-label={t("settings.localRuntime.copyCommand")}
				onClick={() => {
					void navigator.clipboard.writeText(command).then(() => {
						setCopied(true);
						window.setTimeout(() => setCopied(false), 1500);
					});
				}}
				size="xs"
				type="button"
				variant="ghost"
			>
				{copied ? <Check /> : <Copy />}
				{copied
					? t("settings.localRuntime.copied")
					: t("settings.localRuntime.copy")}
			</Button>
		</div>
	);
}

function OllamaInstallSteps({ platform }: { platform: string }) {
	const { t } = useTranslation();
	const download = DOWNLOADS[platform];
	return (
		<ol className="flex list-decimal flex-col gap-3 pl-5 text-sm text-muted-foreground marker:text-muted-foreground">
			<li>
				<span className="text-foreground">
					{t("settings.localRuntime.ollamaStep1Title")}
				</span>{" "}
				{t("settings.localRuntime.ollamaStep1Body")}
				<div className="mt-2 flex flex-col gap-2">
					{download ? (
						<div>
							<Button
								onClick={() => void openExternalUrl(download.url)}
								size="sm"
								type="button"
							>
								<Download />
								{t(download.labelKey)}
							</Button>
						</div>
					) : (
						<CopyableCommand command={LINUX_INSTALL_COMMAND} />
					)}
					{platform === "darwin" ? (
						<span className="text-xs">
							{t("settings.localRuntime.homebrewHint")}{" "}
							<code>brew install ollama</code>
						</span>
					) : null}
				</div>
			</li>
			<li>
				<span className="text-foreground">
					{t("settings.localRuntime.ollamaStep2Title")}
				</span>{" "}
				{platform === "linux"
					? t("settings.localRuntime.ollamaStep2BodyLinux")
					: t("settings.localRuntime.ollamaStep2Body")}
			</li>
			<li>
				<span className="text-foreground">
					{t("settings.localRuntime.comeBackTitle")}
				</span>{" "}
				{t("settings.localRuntime.comeBackBodyOllama")}
			</li>
		</ol>
	);
}

function LmStudioInstallSteps({ platform }: { platform: string }) {
	const { t } = useTranslation();
	return (
		<ol className="flex list-decimal flex-col gap-3 pl-5 text-sm text-muted-foreground marker:text-muted-foreground">
			<li>
				<span className="text-foreground">
					{t("settings.localRuntime.lmStudioStep1Title")}
				</span>{" "}
				{t("settings.localRuntime.lmStudioStep1Body")}
				<div className="mt-2 flex flex-col gap-2">
					<div>
						<Button
							onClick={() => void openExternalUrl(LMSTUDIO_DOWNLOAD_URL)}
							size="sm"
							type="button"
						>
							<Download />
							{t("settings.localRuntime.downloadLmStudio")}
						</Button>
					</div>
					<span className="text-xs">
						{t("settings.localRuntime.lmStudioHeadlessHint")}
					</span>
					<CopyableCommand
						command={
							platform === "win32"
								? LMSTUDIO_HEADLESS_INSTALL_COMMAND_WINDOWS
								: LMSTUDIO_HEADLESS_INSTALL_COMMAND
						}
					/>
				</div>
			</li>
			<li>
				<span className="text-foreground">
					{t("settings.localRuntime.lmStudioStep2Title")}
				</span>{" "}
				{t("settings.localRuntime.lmStudioStep2Body")}
			</li>
			<li>
				<span className="text-foreground">
					{t("settings.localRuntime.comeBackTitle")}
				</span>{" "}
				{t("settings.localRuntime.comeBackBodyLmStudio")}
			</li>
		</ol>
	);
}

export function LocalRuntimeSetup({
	runtime,
	status,
	refreshing,
	onRefresh,
	onStart,
}: {
	runtime: LocalRuntime;
	status: LocalModelsStatus | undefined;
	refreshing: boolean;
	onRefresh: () => void;
	onStart: () => Promise<void>;
}) {
	const { t } = useTranslation();
	const [starting, setStarting] = useState(false);
	const [startError, setStartError] = useState<string>();
	const { name, defaultBaseUrl } = LOCAL_RUNTIMES[runtime];

	if (!status) {
		return (
			<StatusLine onRefresh={onRefresh} refreshing={refreshing} tone="pending">
				{t("settings.localRuntime.checking", { runtime: name })}
			</StatusLine>
		);
	}

	if (status.reachable) return null;

	const url = status.baseUrl || defaultBaseUrl;
	const install = status.install;
	if (install && !install.localServer) {
		return (
			<div className="flex flex-col gap-2">
				<StatusLine onRefresh={onRefresh} refreshing={refreshing} tone="error">
					{t("settings.localRuntime.cantReach", { runtime: name, url })}
				</StatusLine>
				<p className="text-sm text-muted-foreground">
					{t("settings.localRuntime.fixServerHint", { runtime: name })}
				</p>
			</div>
		);
	}

	if (install?.installed) {
		const start = async () => {
			setStarting(true);
			setStartError(undefined);
			try {
				await onStart();
			} catch (error) {
				setStartError(error instanceof Error ? error.message : String(error));
			} finally {
				setStarting(false);
			}
		};
		return (
			<div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3">
				<StatusLine onRefresh={onRefresh} refreshing={refreshing} tone="error">
					{t("settings.localRuntime.installedNotRunning", { runtime: name })}
				</StatusLine>
				<p className="text-sm text-muted-foreground">
					{t("settings.localRuntime.startHint")}
				</p>
				<div>
					<Button
						disabled={starting}
						onClick={() => void start()}
						size="sm"
						type="button"
					>
						{starting ? <Loader2 className="animate-spin" /> : <Play />}
						{starting
							? t("settings.localRuntime.starting", { runtime: name })
							: t("settings.localRuntime.start", { runtime: name })}
					</Button>
				</div>
				{startError ? (
					<p className="text-xs text-destructive" role="alert">
						{startError}
					</p>
				) : null}
			</div>
		);
	}

	return (
		<div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3">
			<StatusLine onRefresh={onRefresh} refreshing={refreshing} tone="error">
				{t("settings.localRuntime.notInstalled", { runtime: name })}
			</StatusLine>
			{runtime === "ollama" ? (
				<OllamaInstallSteps platform={status.hardware.platform} />
			) : (
				<LmStudioInstallSteps platform={status.hardware.platform} />
			)}
		</div>
	);
}
