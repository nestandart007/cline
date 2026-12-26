import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { resolveSessionDataDir } from "@cline/shared/storage";
import type { JsonRecord } from "./types";

// ---------------------------------------------------------------------------
// Workspace root
// ---------------------------------------------------------------------------

export function resolveWorkspaceRoot(launchCwd: string): string {
	const cwd = resolve(launchCwd);
	try {
		const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
			cwd,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		})
			.trim()
			.replace(/[\\/]+$/, "");
		return root || cwd;
	} catch {
		return cwd;
	}
}

// ---------------------------------------------------------------------------
// Shared session data directories
// ---------------------------------------------------------------------------

export function sharedSessionDataDir(): string {
	return process.env.CLINE_SESSION_DATA_DIR?.trim() || resolveSessionDataDir();
}

export function sharedSessionArtifactPath(
	sessionId: string,
	suffix: string,
): string {
	return join(sharedSessionDataDir(), sessionId, `${sessionId}.${suffix}`);
}

export function sharedSessionMessagesPath(sessionId: string): string {
	return sharedSessionArtifactPath(sessionId, "messages.json");
}

export function sharedSessionMessagesWritePath(sessionId: string): string {
	return sharedSessionMessagesPath(sessionId);
}

// ---------------------------------------------------------------------------
// Tool approval directory (kept for file cleanup compatibility)
// ---------------------------------------------------------------------------

export function toolApprovalDir(): string {
	return (
		process.env.CLINE_TOOL_APPROVAL_DIR?.trim() ||
		join(sharedSessionDataDir(), "tool-approvals")
	);
}

// MCP settings intentionally have no resolver here: every reader and writer
// must share @cline/shared/storage `resolveMcpSettingsPath()` so the sidecar,
// the hub runtime, and the CLI all agree on one canonical file. A local
// duplicate silently diverged under CLINE_DIR/CLINE_DATA_DIR overrides
// (cline/cline#14152).

// ---------------------------------------------------------------------------
// Session log paths (kanban-style)
// ---------------------------------------------------------------------------

function kanbanDataRoot(): string {
	return (
		process.env.CLINE_KANBAN_DATA_DIR?.trim() ||
		join(homedir(), ".cline", "apps", "kanban")
	);
}

export function sessionLogPath(sessionId: string): string {
	return join(kanbanDataRoot(), "sessions", `${sessionId}.jsonl`);
}

// ---------------------------------------------------------------------------
// Session ID helpers
// ---------------------------------------------------------------------------

export function rootSessionIdFrom(sessionId: string): string {
	return sessionId.split("__")[0] || sessionId;
}

/**
 * Child sessions (subagent runs `<root>__<agent>` and team-task runs
 * `<root>__teamtask__<agent>__<id>`) carry the root session id as a prefix.
 * Their transcript file lives INSIDE the root session's artifacts directory
 * (see SessionArtifacts.subagentArtifactPaths in @cline/core), not in a
 * directory of their own.
 */
export function isSubagentSessionId(sessionId: string): boolean {
	const trimmed = sessionId.trim();
	return trimmed.length > 0 && rootSessionIdFrom(trimmed) !== trimmed;
}

/**
 * Directories that may be removed recursively when deleting a session.
 *
 * Only a session's own directory is ever safe for child sessions: their
 * `messagesPath` points into the ROOT session's directory, which also holds
 * the main history and every sibling subagent transcript. Recursively
 * removing that directory (e.g. via `dirname(messagesPath)`) wipes the whole
 * session group — the cascade reported in the 2026-12-26 subagent-delete
 * incident. Root sessions keep the previous behavior and may expand cleanup
 * to the directories of their artifact paths.
 */
export function sessionArtifactCleanupDirs(
	sessionId: string,
	artifactPaths: Array<string | null | undefined>,
): string[] {
	const dirs = new Set<string>([
		join(sharedSessionDataDir(), sessionId.trim()),
	]);
	if (isSubagentSessionId(sessionId)) {
		return [...dirs];
	}
	for (const path of artifactPaths) {
		if (typeof path === "string" && path.trim().length > 0) {
			dirs.add(dirname(path));
		}
	}
	return [...dirs];
}

// ---------------------------------------------------------------------------
// Artifact discovery
// ---------------------------------------------------------------------------

export function findArtifactUnderDir(
	dir: string,
	fileName: string,
	maxDepth: number,
): string | null {
	if (!existsSync(dir)) {
		return null;
	}
	const stack: Array<{ dir: string; depth: number }> = [{ dir, depth: 0 }];
	while (stack.length > 0) {
		const current = stack.pop();
		if (!current) {
			break;
		}
		for (const entry of readdirSync(current.dir, { withFileTypes: true })) {
			const path = join(current.dir, entry.name);
			if (entry.isFile() && entry.name === fileName) {
				return path;
			}
			if (entry.isDirectory() && current.depth < maxDepth) {
				stack.push({ dir: path, depth: current.depth + 1 });
			}
		}
	}
	return null;
}

// ---------------------------------------------------------------------------
// Session manifest read/write
// ---------------------------------------------------------------------------

export function readSessionManifest(sessionId: string): JsonRecord | null {
	const path = join(sharedSessionDataDir(), sessionId, `${sessionId}.json`);
	if (!existsSync(path)) {
		return null;
	}
	try {
		return JSON.parse(readFileSync(path, "utf8")) as JsonRecord;
	} catch {
		return null;
	}
}

export function writeSessionManifest(
	sessionId: string,
	manifest: JsonRecord,
): void {
	const path = join(sharedSessionDataDir(), sessionId, `${sessionId}.json`);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
}
