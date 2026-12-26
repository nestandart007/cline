import {
	chmodSync,
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { $ } from "bun";
import { buildDashboardRuntimeDirectory } from "./dashboard-runtime";

const cliDir = resolve(import.meta.dir, "..");
const rootDir = resolve(cliDir, "../..");

// Telemetry / OTEL environment variables that should be baked into the
// compiled binary at build time. Mirrors the list of secrets injected by the
// `cli-publish` GitHub Actions workflow. These are inlined via Bun's `define`
// so the CLI ships with the production telemetry configuration without
// requiring the end user to set any env vars.
const BUILD_TIME_INLINED_ENV_VARS = [
	"TELEMETRY_SERVICE_API_KEY",
	"ERROR_SERVICE_API_KEY",
	"OTEL_TELEMETRY_ENABLED",
	"OTEL_LOGS_EXPORTER",
	"OTEL_METRICS_EXPORTER",
	"OTEL_TRACES_EXPORTER",
	"OTEL_EXPORTER_OTLP_PROTOCOL",
	"OTEL_EXPORTER_OTLP_ENDPOINT",
	"OTEL_EXPORTER_OTLP_HEADERS",
] as const;

function buildInlinedEnvDefines(): Record<string, string> {
	const defines: Record<string, string> = {};
	for (const name of BUILD_TIME_INLINED_ENV_VARS) {
		defines[`process.env.${name}`] = JSON.stringify(process.env[name] ?? "");
	}
	return defines;
}

function findOpenTuiParserWorker(): string {
	const localPath = resolve(
		cliDir,
		"node_modules/@opentui/core/parser.worker.js",
	);
	const rootPath = resolve(
		rootDir,
		"node_modules/@opentui/core/parser.worker.js",
	);
	const parserWorkerPath = existsSync(localPath) ? localPath : rootPath;
	return realpathSync(parserWorkerPath);
}

export function readOpenTuiVersion(): string | undefined {
	const pkg = JSON.parse(readFileSync(join(cliDir, "package.json"), "utf-8"));
	return pkg.dependencies?.["@opentui/core"];
}

/**
 * Bun only has the host platform's OpenTUI native package by default, and a
 * cross-compiled build cannot resolve the FFI layer without the target's.
 * Installs every platform variant of the pinned version.
 */
export async function installOpenTuiNativeVariants(): Promise<void> {
	const opentuiVersion = readOpenTuiVersion();
	if (!opentuiVersion) {
		return;
	}
	console.log(
		`Installing all platform variants of @opentui/core@${opentuiVersion}...`,
	);
	await $`bun install --no-save --os="*" --cpu="*" @opentui/core@${opentuiVersion}`.cwd(
		cliDir,
	);
}

export interface CompileCliBinaryOptions {
	bunTarget: Bun.Build.CompileTarget;
	outfile: string;
	/** Runtime flags baked into the executable, e.g. `--use-system-ca`. */
	execArgv?: string[];
	/**
	 * Read `.env` / `bunfig.toml` from the launch directory before the CLI
	 * starts. Off unless a caller opts in: the launch directory is whatever
	 * project the user happens to be in, and its files must not configure the
	 * CLI (or preload scripts into it) before any of our code runs.
	 */
	autoloadLaunchDirectoryConfig?: boolean;
}

/** True when `value` contains any non-ASCII code point (e.g. a Cyrillic path). */
function hasNonAscii(value: string): boolean {
	return [...value].some((char) => (char.codePointAt(0) ?? 0) > 0x7f);
}

/**
 * Bun's comptime compile on Windows fails with ENOENT ("failed to copy bun
 * executable into temporary file") when the path of the bun executable running
 * the build (`process.execPath`) is not ASCII. Bun converts that path from
 * WTF-8 to UTF-16 for `CopyFileW`, and the conversion mis-terminates on
 * multi-byte characters, so `CopyFileW` reads garbage past the real name and
 * reports the template as missing. This bites `bun run <package-script>` under
 * a non-ASCII `%TEMP%` (e.g. a Cyrillic user profile): bun prepends a
 * `%TEMP%\bun-node-*` shim directory to PATH, so a nested `bun` runs from the
 * shim and its execPath is non-ASCII. Keep the scratch dir on the repo's drive
 * (see the note at the call site), but relocate it under an ASCII directory of
 * that drive when the repo path itself is not ASCII.
 */
function windowsScratchRoot(repoDir: string): string {
	const repoCache = join(repoDir, "node_modules/.cache");
	if (!hasNonAscii(repoCache)) {
		return repoCache;
	}
	const driveRoot = `${resolve(repoDir).slice(0, 2)}\\`;
	const candidates = [
		join(driveRoot, "Users", "Public", "bun-build-cache"),
		join(driveRoot, "bun-build-cache"),
	];
	for (const candidate of candidates) {
		try {
			mkdirSync(candidate, { recursive: true });
			const probe = join(candidate, ".write-probe");
			writeFileSync(probe, "");
			rmSync(probe, { force: true });
			return candidate;
		} catch {
			// Not writable; try the next candidate.
		}
	}
	return repoCache;
}

/** Normalized outcome of a Bun.build compile, serializable across processes. */
interface CompileOutcome {
	success: boolean;
	logs: string[];
	inputs: string[];
}

function normalizeBuildOutcome(
	result: Awaited<ReturnType<typeof Bun.build>>,
): CompileOutcome {
	const logs: string[] = [];
	for (const log of result.logs ?? []) {
		logs.push(String(log));
	}
	return {
		success: result.success,
		logs,
		inputs: result.success ? Object.keys(result.metafile?.inputs ?? {}) : [],
	};
}

/**
 * Child script run by an ASCII-path bun copy to perform the compile when the
 * parent's execPath is non-ASCII (see `compileViaAsciiBun`). It reads the
 * Bun.build options from a JSON file and writes the normalized outcome back to
 * JSON. Kept free of template literals so it can live in a plain string.
 */
const ASCII_BUN_COMPILE_CHILD = `const optsPath = process.argv[2];
const resPath = process.argv[3];
let payload;
try {
\tconst options = JSON.parse(await Bun.file(optsPath).text());
\tconst result = await Bun.build(options);
\tconst logs = [];
\tfor (const log of result.logs ?? []) {
\t\tlogs.push(String(log));
\t}
\tpayload = {
\t\tsuccess: result.success,
\t\tlogs,
\t\tinputs: result.success ? Object.keys(result.metafile?.inputs ?? {}) : [],
\t};
} catch (error) {
\tpayload = { success: false, logs: [String(error)], inputs: [] };
}
await Bun.write(resPath, JSON.stringify(payload));
process.exit(payload.success ? 0 : 1);
`;

/**
 * Windows workaround for the non-ASCII execPath comptime bug: copy the running
 * bun executable to an ASCII path and run the compile in a child bun whose
 * execPath is ASCII, so Bun's `CopyFileW` of the template succeeds. The
 * Bun.build options travel via a JSON file because the compile must run in the
 * child process.
 */
async function compileViaAsciiBun(
	options: Record<string, unknown>,
	tmpDir: string,
	scratchRoot: string,
): Promise<CompileOutcome> {
	const asciiBun = join(scratchRoot, `bun-${Bun.version}.exe`);
	if (!existsSync(asciiBun)) {
		copyFileSync(process.execPath, asciiBun);
	}
	const optionsFile = join(tmpDir, "compile-options.json");
	const resultFile = join(tmpDir, "compile-result.json");
	const childScript = join(tmpDir, "compile-child.ts");
	writeFileSync(optionsFile, JSON.stringify(options));
	writeFileSync(childScript, ASCII_BUN_COMPILE_CHILD);
	const child = Bun.spawn([asciiBun, childScript, optionsFile, resultFile], {
		cwd: scratchRoot,
		stdout: "inherit",
		stderr: "inherit",
	});
	await child.exited;
	return JSON.parse(await Bun.file(resultFile).text()) as CompileOutcome;
}

/**
 * Compiles the CLI entrypoint into one self-contained executable. Returns the
 * bundled source files, which the caller lists in the third-party notices.
 */
export async function compileCliBinary(
	input: CompileCliBinaryOptions,
): Promise<{ bundleInputs: string[] }> {
	const pluginRuntime = join(rootDir, "sdk/packages/core/dist/plugin-runtime");
	const dashboardRuntime = await buildDashboardRuntimeDirectory();
	const parserWorker = findOpenTuiParserWorker();
	const targetOs = input.bunTarget.includes("windows") ? "windows" : "posix";
	const bunfsRoot = targetOs === "windows" ? "B:/~BUN/root/" : "/$bunfs/root/";
	const parserWorkerPath = relative(rootDir, parserWorker).replaceAll(
		"\\",
		"/",
	);

	// Build to /tmp first so Bun's temp-file rename stays on one filesystem
	// layer in containerized environments (virtiofs, overlayfs).
	// On Windows, keep it on the repo's drive: the metafile names inputs relative
	// to the build cwd, and no relative path reaches another drive (CI checks out
	// to D: while %TEMP% is on C:).
	const entrypoint = join(cliDir, "src/index.ts");
	const scratchRoot =
		process.platform === "win32" ? windowsScratchRoot(rootDir) : "/tmp";
	mkdirSync(scratchRoot, { recursive: true });
	const tmpDir = mkdtempSync(
		join(scratchRoot, `cline-build-${input.bunTarget}-`),
	);
	const tmpOutfile = join(
		tmpDir,
		input.outfile.endsWith(".exe") ? "cline.exe" : "cline",
	);

	const previousCwd = process.cwd();
	process.chdir(scratchRoot);
	let bundleInputs: string[];
	try {
		const autoload = input.autoloadLaunchDirectoryConfig === true;
		const buildOptions = {
			entrypoints: [entrypoint, parserWorker],
			root: rootDir,
			splitting: true,
			compile: {
				target: input.bunTarget,
				outfile: tmpOutfile,
				assets: [pluginRuntime, dashboardRuntime],
				// Plugins import SDK packages from the runtime tree; let Bun resolve
				// their package exports without falling back to transpiling the SDK.
				autoloadPackageJson: true,
				...(input.execArgv?.length ? { execArgv: input.execArgv } : {}),
				...(autoload ? {} : { autoloadDotenv: false, autoloadBunfig: false }),
			},
			minify: true,
			metafile: true,
			external: ["@anthropic-ai/vertex-sdk"],
			define: {
				OTUI_TREE_SITTER_WORKER_PATH: bunfsRoot + parserWorkerPath,
				// compile.assets keeps each directory tree under its basename.
				__CLINE_PLUGIN_RUNTIME_DIR__: JSON.stringify(
					`${bunfsRoot}plugin-runtime`,
				),
				__CLINE_DASHBOARD_RUNTIME_DIR__: JSON.stringify(`${bunfsRoot}webview`),
				// Inline telemetry/OTEL env vars at build time so the compiled
				// binary ships with production telemetry configuration baked in.
				...buildInlinedEnvDefines(),
			},
			throw: false,
		};
		// On Windows a non-ASCII execPath (the %TEMP% bun-node shim under a
		// Cyrillic profile) makes Bun's comptime CopyFileW fail with ENOENT, so
		// run the compile through an ASCII-path bun copy instead.
		const outcome =
			process.platform === "win32" && hasNonAscii(process.execPath)
				? await compileViaAsciiBun(buildOptions, tmpDir, scratchRoot)
				: normalizeBuildOutcome(await Bun.build(buildOptions));
		if (!outcome.success) {
			for (const log of outcome.logs) {
				console.error(log);
			}
			throw new Error(`CLI build failed for ${input.bunTarget}`);
		}
		// Metafile paths are relative to the build cwd, which is scratchRoot here.
		bundleInputs = outcome.inputs.map((file) => resolve(file));
		const realEntrypoint = realpathSync.native(entrypoint);
		if (
			!bundleInputs.some(
				(file) =>
					existsSync(file) && realpathSync.native(file) === realEntrypoint,
			)
		) {
			throw new Error(
				`CLI bundle inputs do not resolve to the source tree (got ${bundleInputs[0]}); third-party notices would omit the CLI's dependencies`,
			);
		}

		mkdirSync(dirname(input.outfile), { recursive: true });
		copyFileSync(tmpOutfile, input.outfile);
		if (process.platform !== "win32") {
			chmodSync(input.outfile, 0o755);
		}
	} finally {
		process.chdir(previousCwd);
		rmSync(tmpDir, { recursive: true, force: true });
	}
	return { bundleInputs };
}
