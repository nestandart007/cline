import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SessionRecord } from "@cline/core";
import { SqliteSessionStore } from "@cline/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleCommand } from "./commands";
import { isSubagentSessionId, sessionArtifactCleanupDirs } from "./paths";
import type { SidecarContext } from "./types";

const ROOT_SESSION_ID = "1766000000000_ab1cd";
const AGENT_ID = "agent-2650872f";
const SUB_SESSION_ID = `${ROOT_SESSION_ID}__${AGENT_ID}`;

let sandbox: string;
let sessionsDir: string;

function sessionFilePath(sessionId: string, fileName: string): string {
	return join(sessionsDir, sessionId, fileName);
}

function writeTextFile(path: string, contents: string): void {
	mkdirSync(join(path, ".."), { recursive: true });
	writeFileSync(path, contents, "utf8");
}

function seedSessionRow(
	store: SqliteSessionStore,
	overrides: Partial<SessionRecord> & { sessionId: string },
): void {
	store.create({
		source: "cli",
		pid: 4242,
		startedAt: "2026-12-26T00:00:00.000Z",
		status: "completed",
		interactive: false,
		provider: "test",
		model: "test-model",
		cwd: sandbox,
		workspaceRoot: sandbox,
		enableTools: true,
		enableSpawn: true,
		enableTeams: true,
		hookPath: "",
		...overrides,
	} as SessionRecord);
}

function makeContext(subSessionRowFound = true): SidecarContext {
	return {
		activeEnvironmentId: "local",
		liveSessions: new Map(),
		wsClients: new Set(),
		sessionEnvironmentIds: new Map(),
		runtimeBindings: new Map([
			[
				"local",
				{
					kind: "local",
					environmentId: "local",
					sessionManager: {
						get: async (sessionId: string) =>
							subSessionRowFound && sessionId === SUB_SESSION_ID
								? { sessionId }
								: null,
						delete: async () => true,
					},
				},
			],
		]),
	} as unknown as SidecarContext;
}
beforeEach(() => {
	sandbox = mkdtempSync(join(tmpdir(), "cline-session-delete-"));
	sessionsDir = join(sandbox, "sessions");
	vi.stubEnv("CLINE_SESSION_DATA_DIR", sessionsDir);
	vi.stubEnv("CLINE_DB_DATA_DIR", join(sandbox, "db"));
	vi.stubEnv("CLINE_KANBAN_DATA_DIR", join(sandbox, "kanban"));
	// The reported scenario: the subagent transcript lives inside the ROOT
	// session's directory, alongside the main history and sibling transcripts.
	writeTextFile(
		sessionFilePath(ROOT_SESSION_ID, `${ROOT_SESSION_ID}.messages.json`),
		'{"messages":["main history"]}',
	);
	writeTextFile(
		sessionFilePath(ROOT_SESSION_ID, `${ROOT_SESSION_ID}.json`),
		"{}",
	);
	writeTextFile(
		sessionFilePath(ROOT_SESSION_ID, `${AGENT_ID}.messages.json`),
		'{"messages":["subagent transcript"]}',
	);
	writeTextFile(
		sessionFilePath(ROOT_SESSION_ID, "agent-sibling.messages.json"),
		'{"messages":["sibling transcript"]}',
	);
});

afterEach(() => {
	vi.unstubAllEnvs();
	try {
		rmSync(sandbox, { recursive: true, force: true });
	} catch {
		// delete_chat_session opens its own SqliteSessionStore and never
		// closes it; on Windows the locked sessions.db keeps the sandbox
		// directory alive. Leftover temp dirs are harmless.
	}
});

describe("delete_chat_session on a subagent session", () => {
	it("removes only the subagent transcript, never the root session directory", async () => {
		const store = new SqliteSessionStore();
		seedSessionRow(store, { sessionId: ROOT_SESSION_ID });
		seedSessionRow(store, {
			sessionId: SUB_SESSION_ID,
			parentSessionId: ROOT_SESSION_ID,
			parentAgentId: "lead",
			agentId: AGENT_ID,
			isSubagent: true,
			messagesPath: sessionFilePath(
				ROOT_SESSION_ID,
				`${AGENT_ID}.messages.json`,
			),
		});
		store.close();

		const result = await handleCommand(makeContext(), "delete_chat_session", {
			sessionId: SUB_SESSION_ID,
		});

		expect(result).toBe(true);
		// The subagent transcript itself is gone...
		expect(
			existsSync(sessionFilePath(ROOT_SESSION_ID, `${AGENT_ID}.messages.json`)),
		).toBe(false);
		// ...but the main history and every sibling transcript survive.
		expect(existsSync(sessionsDir)).toBe(true);
		expect(
			existsSync(
				sessionFilePath(ROOT_SESSION_ID, `${ROOT_SESSION_ID}.messages.json`),
			),
		).toBe(true);
		expect(
			existsSync(
				sessionFilePath(ROOT_SESSION_ID, "agent-sibling.messages.json"),
			),
		).toBe(true);
		// The root session row stays in the index too.
		const after = new SqliteSessionStore();
		expect(after.get(ROOT_SESSION_ID)).toBeDefined();
		expect(after.get(SUB_SESSION_ID)).toBeUndefined();
		after.close();
	});
});

describe("delete_chat_session on a root session", () => {
	it("still removes the whole session directory including subagent transcripts", async () => {
		const store = new SqliteSessionStore();
		seedSessionRow(store, { sessionId: ROOT_SESSION_ID });
		seedSessionRow(store, {
			sessionId: SUB_SESSION_ID,
			parentSessionId: ROOT_SESSION_ID,
			agentId: AGENT_ID,
			isSubagent: true,
			messagesPath: sessionFilePath(
				ROOT_SESSION_ID,
				`${AGENT_ID}.messages.json`,
			),
		});
		store.close();

		const result = await handleCommand(
			makeContext(false),
			"delete_chat_session",
			{
				sessionId: ROOT_SESSION_ID,
			},
		);

		expect(result).toBe(true);
		expect(existsSync(join(sessionsDir, ROOT_SESSION_ID))).toBe(false);
	});
});

describe("session id helpers", () => {
	it("recognizes child session ids by their root prefix", () => {
		expect(isSubagentSessionId(ROOT_SESSION_ID)).toBe(false);
		expect(isSubagentSessionId(SUB_SESSION_ID)).toBe(true);
		expect(
			isSubagentSessionId(`${ROOT_SESSION_ID}__teamtask__agent__abc123`),
		).toBe(true);
		expect(isSubagentSessionId("")).toBe(false);
	});

	it("never expands recursive cleanup into the root directory for child sessions", () => {
		const ownDir = join(sessionsDir, SUB_SESSION_ID);
		const rootDir = join(sessionsDir, ROOT_SESSION_ID);
		const childDirs = sessionArtifactCleanupDirs(SUB_SESSION_ID, [
			sessionFilePath(ROOT_SESSION_ID, `${AGENT_ID}.messages.json`),
		]);
		expect(childDirs).toEqual([ownDir]);
		expect(childDirs).not.toContain(rootDir);

		const rootDirs = sessionArtifactCleanupDirs(ROOT_SESSION_ID, [
			sessionFilePath(ROOT_SESSION_ID, `${ROOT_SESSION_ID}.messages.json`),
		]);
		expect(rootDirs).toContain(rootDir);
	});
});
