import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export interface LspDiagnosticRange {
	readonly start: { readonly line: number; readonly character: number };
	readonly end: { readonly line: number; readonly character: number };
}

export interface LspDiagnosticRelated {
	readonly location: { readonly uri: string; readonly range: LspDiagnosticRange };
	readonly message: string;
}

export interface LspDiagnostic {
	readonly range: LspDiagnosticRange;
	readonly severity?: number;
	readonly code?: string | number;
	readonly source?: string;
	readonly message: string;
	readonly relatedInformation?: readonly LspDiagnosticRelated[];
}

export interface LspServerConfig {
	readonly id: string;
	readonly enabled?: boolean;
	readonly include?: readonly string[];
	readonly exclude?: readonly string[];
	readonly rootMarkers?: readonly string[];
	readonly maxFileSizeBytes?: number;
	readonly bin: string;
	readonly args?: readonly string[];
	readonly cwd?: string;
	readonly env?: Readonly<Record<string, string>>;
	readonly languageIdByExtension?: Readonly<Record<string, string>>;
	readonly startupTimeoutMs?: number;
	readonly diagnosticsWaitMs?: number;
	readonly initializationOptions?: unknown;
	readonly settings?: unknown;
}

export type NavigationRequest =
	| { readonly kind: "hover" | "definition"; readonly line: number; readonly character: number }
	| {
			readonly kind: "references";
			readonly line: number;
			readonly character: number;
			readonly includeDeclaration: boolean;
	  }
	| { readonly kind: "symbols" };

const DEFAULT_STARTUP_TIMEOUT_MS = 45_000;
const DEFAULT_DIAGNOSTICS_WAIT_MS = 1_500;
const DEFAULT_MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30_000;

export function globToRegExp(pattern: string): RegExp {
	const normalized = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
	let source = "^";
	for (let i = 0; i < normalized.length; i += 1) {
		const char = normalized[i] ?? "";
		const next = normalized[i + 1];
		if (char === "*") {
			if (next === "*") {
				if (normalized[i + 2] === "/") {
					source += "(?:.*/)?";
					i += 2;
				} else {
					source += ".*";
					i += 1;
				}
			} else {
				source += "[^/]*";
			}
			continue;
		}
		if (char === "?") {
			source += "[^/]";
			continue;
		}
		source += /[|\\{}()[\]^$+?.]/.test(char) ? `\\${char}` : char;
	}
	return new RegExp(`${source}$`);
}

export function isPathIncluded(
	relativePath: string,
	include?: readonly string[],
	exclude?: readonly string[],
): boolean {
	const normalized = relativePath.replace(/\\/g, "/").replace(/^\.\//, "");
	const included = !include || include.length === 0 || include.some((p) => globToRegExp(p).test(normalized));
	if (!included) return false;
	return !(exclude && exclude.some((p) => globToRegExp(p).test(normalized)));
}

export function findProjectRoot(
	filePath: string,
	rootMarkers: readonly string[] | undefined,
	fallbackRoot: string,
): string | undefined {
	const abs = path.resolve(fallbackRoot, filePath);
	let dir = fs.existsSync(abs) && fs.statSync(abs).isDirectory() ? abs : path.dirname(abs);
	const markers = (rootMarkers ?? []).filter(Boolean);
	if (markers.length === 0) return path.resolve(fallbackRoot);
	while (true) {
		if (markers.some((m) => fs.existsSync(path.resolve(dir, m)))) return dir;
		const parent = path.dirname(dir);
		if (parent === dir) return undefined;
		dir = parent;
	}
}

export function findExecutable(bin: string, home = os.homedir()): string | undefined {
	const isExec = (candidate: string): boolean => {
		try {
			fs.accessSync(candidate, fs.constants.X_OK);
			return fs.statSync(candidate).isFile();
		} catch {
			return false;
		}
	};
	if (path.isAbsolute(bin) || bin.includes("/")) {
		return isExec(bin) ? bin : undefined;
	}
	const searchDirs = [
		...(process.env.PATH ?? "").split(path.delimiter).filter(Boolean),
		"/opt/homebrew/bin",
		"/usr/local/bin",
		path.join(home, ".local/share/nvim/mason/bin"),
		path.join(home, ".local/bin"),
		path.join(home, "go/bin"),
	];
	for (const entry of searchDirs) {
		const candidate = path.join(entry, bin);
		if (isExec(candidate)) return candidate;
	}
	return undefined;
}

export async function loadLspServers(cwd: string, home = os.homedir()): Promise<LspServerConfig[]> {
	const candidates = [
		path.join(home, ".local/share/pi/work/agent/lsp.json"),
		path.join(home, ".pi/agent/lsp.json"),
		path.join(cwd, "profiles/work/pi/agent/lsp.json"),
	];
	for (const candidate of candidates) {
		try {
			const raw = await fsp.readFile(candidate, "utf8");
			const parsed = JSON.parse(raw) as { servers?: unknown[] };
			if (!Array.isArray(parsed.servers)) continue;
			return parsed.servers.filter(
				(s): s is LspServerConfig =>
					Boolean(s && typeof s === "object" && typeof (s as LspServerConfig).id === "string" && typeof (s as LspServerConfig).bin === "string"),
			);
		} catch {
			// Try next candidate path.
		}
	}
	return [];
}

export function formatDiagnostic(file: string, diagnostic: LspDiagnostic, root?: string): string {
	const displayPath = root ? path.relative(root, file) || path.basename(file) : file;
	const line = diagnostic.range.start.line + 1;
	const character = diagnostic.range.start.character + 1;
	const sev =
		diagnostic.severity === 1
			? "error"
			: diagnostic.severity === 2
				? "warning"
				: diagnostic.severity === 3
					? "info"
					: diagnostic.severity === 4
						? "hint"
						: "diagnostic";
	const source = diagnostic.source ? `${diagnostic.source}: ` : "";
	const code = diagnostic.code === undefined ? "" : ` [${String(diagnostic.code)}]`;
	return `${displayPath}:${line}:${character} - ${sev}: ${source}${diagnostic.message}${code}`;
}

export function formatLspDiagnostics(
	serverId: string,
	file: string,
	diagnostics: readonly LspDiagnostic[],
	root?: string,
): string {
	if (diagnostics.length === 0) return `✅ ${serverId}: no diagnostics`;
	const rendered = diagnostics.slice(0, 20).map((d) => formatDiagnostic(file, d, root));
	if (diagnostics.length > 20) rendered.push(`… ${diagnostics.length - 20} more diagnostics`);
	return `⚠️ ${serverId}:\n${rendered.join("\n")}`;
}

class JsonRpcConnection {
	private readonly child: ChildProcessWithoutNullStreams;
	private readonly onNotification: (method: string, params: unknown) => void;
	private readonly onRequest: (method: string, params: unknown) => unknown;
	private buffer = Buffer.alloc(0);
	private nextId = 1;
	private readonly pending = new Map<
		number,
		{ resolve: (value: unknown) => void; reject: (error: Error) => void }
	>();

	constructor(
		child: ChildProcessWithoutNullStreams,
		onNotification: (method: string, params: unknown) => void,
		onRequest: (method: string, params: unknown) => unknown,
	) {
		this.child = child;
		this.onNotification = onNotification;
		this.onRequest = onRequest;
		child.stdout.on("data", (chunk: Buffer) => {
			this.buffer = Buffer.concat([this.buffer, chunk]);
			this.drain();
		});
		child.on("exit", () => {
			for (const [, waiter] of this.pending) {
				waiter.reject(new Error("LSP server exited"));
			}
			this.pending.clear();
		});
	}

	private drain(): void {
		while (true) {
			const headerEnd = this.buffer.indexOf("\r\n\r\n");
			if (headerEnd === -1) return;
			const header = this.buffer.subarray(0, headerEnd).toString("ascii");
			const match = /Content-Length:\s*(\d+)/i.exec(header);
			if (!match) {
				this.buffer = this.buffer.subarray(headerEnd + 4);
				continue;
			}
			const length = Number(match[1]);
			const total = headerEnd + 4 + length;
			if (this.buffer.length < total) return;
			const body = this.buffer.subarray(headerEnd + 4, total).toString("utf8");
			this.buffer = this.buffer.subarray(total);
			try {
				const msg = JSON.parse(body) as {
					id?: number;
					method?: string;
					params?: unknown;
					result?: unknown;
					error?: { message?: string };
				};
				if (typeof msg.method === "string" && msg.id !== undefined) {
					const reply = this.onRequest(msg.method, msg.params);
					this.sendRaw({ jsonrpc: "2.0", id: msg.id, result: reply ?? null });
				} else if (typeof msg.method === "string") {
					this.onNotification(msg.method, msg.params);
				} else if (typeof msg.id === "number") {
					const waiter = this.pending.get(msg.id);
					if (waiter) {
						this.pending.delete(msg.id);
						if (msg.error) waiter.reject(new Error(msg.error.message ?? "LSP request error"));
						else waiter.resolve(msg.result);
					}
				}
			} catch {
				// Ignore malformed frame.
			}
		}
	}

	private sendRaw(payload: Record<string, unknown>): void {
		if (!this.child.stdin.writable || this.child.stdin.destroyed) return;
		const json = JSON.stringify(payload);
		const header = `Content-Length: ${Buffer.byteLength(json, "utf8")}\r\n\r\n`;
		this.child.stdin.write(header + json, "utf8");
	}

	request(method: string, params: unknown, timeoutMs: number): Promise<unknown> {
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(`${method} timed out after ${timeoutMs}ms`));
			}, timeoutMs);
			this.pending.set(id, {
				resolve: (value) => {
					clearTimeout(timer);
					resolve(value);
				},
				reject: (error) => {
					clearTimeout(timer);
					reject(error);
				},
			});
			this.sendRaw({ jsonrpc: "2.0", id, method, params });
		});
	}

	notify(method: string, params: unknown): void {
		this.sendRaw({ jsonrpc: "2.0", method, params });
	}
}

class LspClient {
	private readonly server: LspServerConfig;
	private readonly root: string;
	private child: ChildProcessWithoutNullStreams | undefined;
	private rpc: JsonRpcConnection | undefined;
	private startPromise: Promise<void> | undefined;
	private readonly docs = new Map<string, { version: number; text: string }>();
	private readonly diagnostics = new Map<string, readonly LspDiagnostic[]>();

	constructor(server: LspServerConfig, root: string) {
		this.server = server;
		this.root = root;
	}

	private async ensureStarted(): Promise<void> {
		this.startPromise ??= this.start().catch((err) => {
			this.startPromise = undefined;
			throw err;
		});
		await this.startPromise;
	}

	private async start(): Promise<void> {
		const resolvedBin = findExecutable(this.server.bin);
		if (!resolvedBin) {
			throw new Error(`${this.server.id}: binary not found: ${this.server.bin}`);
		}
		const cwd =
			!this.server.cwd || this.server.cwd === "{root}"
				? this.root
				: path.resolve(this.root, this.server.cwd);
		const child = spawn(resolvedBin, [...(this.server.args ?? [])], {
			cwd,
			env: this.server.env ? { ...process.env, ...this.server.env } : process.env,
			shell: false,
			stdio: ["pipe", "pipe", "pipe"],
		});
		this.child = child;
		child.on("exit", () => {
			if (this.child === child) {
				this.child = undefined;
				this.rpc = undefined;
				this.startPromise = undefined;
				this.docs.clear();
			}
		});
		const rootUri = pathToFileURL(this.root).toString();
		const rpc = new JsonRpcConnection(
			child,
			(method, params) => {
				if (method === "textDocument/publishDiagnostics") {
					const p = params as { uri?: string; diagnostics?: LspDiagnostic[] } | undefined;
					if (p?.uri) {
						try {
							this.diagnostics.set(fileURLToPath(p.uri), p.diagnostics ?? []);
						} catch {
							// Ignore non-file URI.
						}
					}
				}
			},
			(method, params) => {
				if (method === "workspace/configuration") {
					const items = (params as { items?: unknown[] } | undefined)?.items;
					return Array.isArray(items) ? items.map(() => this.server.settings ?? {}) : [this.server.settings ?? {}];
				}
				if (method === "workspace/workspaceFolders") {
					return [{ name: path.basename(this.root), uri: rootUri }];
				}
				return null;
			},
		);
		this.rpc = rpc;
		await rpc.request(
			"initialize",
			{
				processId: process.pid,
				rootUri,
				workspaceFolders: [{ name: path.basename(this.root), uri: rootUri }],
				capabilities: {
					workspace: { configuration: true, workspaceFolders: true },
					textDocument: {
						synchronization: { didOpen: true, didChange: true, didSave: true },
						publishDiagnostics: { relatedInformation: true, versionSupport: true },
						hover: {},
						definition: {},
						references: {},
						documentSymbol: {},
					},
				},
				initializationOptions: this.server.initializationOptions ?? {},
			},
			this.server.startupTimeoutMs ?? DEFAULT_STARTUP_TIMEOUT_MS,
		);
		rpc.notify("initialized", {});
		if (this.server.settings !== undefined) {
			rpc.notify("workspace/didChangeConfiguration", { settings: this.server.settings });
		}
	}

	private async syncDocument(file: string): Promise<string> {
		const stat = await fsp.stat(file);
		const limit = this.server.maxFileSizeBytes ?? DEFAULT_MAX_FILE_SIZE_BYTES;
		if (stat.size > limit) {
			throw new Error(`${file} exceeds maxFileSizeBytes (${limit})`);
		}
		const text = await fsp.readFile(file, "utf8");
		await this.ensureStarted();
		if (!this.rpc) throw new Error(`${this.server.id}: connection unavailable`);
		const uri = pathToFileURL(file).toString();
		const ext = path.extname(file);
		const languageId = this.server.languageIdByExtension?.[ext] ?? (ext.replace(/^\./, "") || "plaintext");
		const prev = this.docs.get(file);
		if (!prev) {
			this.docs.set(file, { version: 1, text });
			this.rpc.notify("textDocument/didOpen", {
				textDocument: { uri, languageId, version: 1, text },
			});
		} else {
			const version = prev.version + 1;
			this.docs.set(file, { version, text });
			this.rpc.notify("textDocument/didChange", {
				textDocument: { uri, version },
				contentChanges: [{ text }],
			});
		}
		this.rpc.notify("textDocument/didSave", { textDocument: { uri }, text });
		return uri;
	}

	async collectDiagnostics(file: string): Promise<string> {
		await this.syncDocument(file);
		await new Promise((resolve) => setTimeout(resolve, this.server.diagnosticsWaitMs ?? DEFAULT_DIAGNOSTICS_WAIT_MS));
		return formatLspDiagnostics(this.server.id, file, this.diagnostics.get(file) ?? [], this.root);
	}

	async navigate(file: string, req: NavigationRequest): Promise<unknown> {
		const uri = await this.syncDocument(file);
		if (!this.rpc) throw new Error(`${this.server.id}: connection unavailable`);
		switch (req.kind) {
			case "hover":
				return this.rpc.request(
					"textDocument/hover",
					{ textDocument: { uri }, position: { line: req.line, character: req.character } },
					REQUEST_TIMEOUT_MS,
				);
			case "definition":
				return this.rpc.request(
					"textDocument/definition",
					{ textDocument: { uri }, position: { line: req.line, character: req.character } },
					REQUEST_TIMEOUT_MS,
				);
			case "references":
				return this.rpc.request(
					"textDocument/references",
					{
						textDocument: { uri },
						position: { line: req.line, character: req.character },
						context: { includeDeclaration: req.includeDeclaration },
					},
					REQUEST_TIMEOUT_MS,
				);
			case "symbols":
				return this.rpc.request("textDocument/documentSymbol", { textDocument: { uri } }, REQUEST_TIMEOUT_MS);
		}
	}

	async shutdown(): Promise<void> {
		const child = this.child;
		this.child = undefined;
		this.rpc = undefined;
		this.startPromise = undefined;
		if (child && child.exitCode === null) {
			child.kill("SIGTERM");
		}
	}
}

const clients = new Map<string, LspClient>();

function clientFor(server: LspServerConfig, root: string): LspClient {
	const key = `${server.id}\u0000${root}`;
	let client = clients.get(key);
	if (!client) {
		client = new LspClient(server, root);
		clients.set(key, client);
	}
	return client;
}

export async function matchingLspServers(
	cwd: string,
	inputPath: string,
	home = os.homedir(),
): Promise<{ readonly file: string; readonly matches: readonly { server: LspServerConfig; root: string }[] }> {
	const file = path.resolve(cwd, inputPath);
	const servers = await loadLspServers(cwd, home);
	const matches: { server: LspServerConfig; root: string }[] = [];
	for (const server of servers) {
		if (server.enabled === false) continue;
		const root = findProjectRoot(file, server.rootMarkers, cwd);
		if (!root) continue;
		const rel = path.relative(root, file).split(path.sep).join("/");
		if (rel.startsWith("..") || path.isAbsolute(rel)) continue;
		if (!isPathIncluded(rel, server.include, server.exclude)) continue;
		matches.push({ server, root });
	}
	return { file, matches };
}

export async function runDiagnostics(cwd: string, inputPath: string): Promise<string> {
	const { file, matches } = await matchingLspServers(cwd, inputPath);
	if (matches.length === 0) return `No matching LSP server configured for ${inputPath}`;
	const lines: string[] = [];
	for (const { server, root } of matches) {
		try {
			lines.push(await clientFor(server, root).collectDiagnostics(file));
		} catch (error) {
			lines.push(`⚠️ ${server.id}: ${(error as Error).message}`);
		}
	}
	return `LSP diagnostics:\n\n${lines.join("\n")}`;
}

export async function runNavigation(cwd: string, inputPath: string, req: NavigationRequest): Promise<string> {
	const { file, matches } = await matchingLspServers(cwd, inputPath);
	const first = matches[0];
	if (!first) return `No matching LSP server configured for ${inputPath}`;
	const result = await clientFor(first.server, first.root).navigate(file, req);
	if (result === null || result === undefined) return "No result";
	return typeof result === "string" ? result : JSON.stringify(result, null, 2);
}

export async function shutdownAllLspClients(): Promise<void> {
	const active = [...clients.values()];
	clients.clear();
	await Promise.allSettled(active.map((c) => c.shutdown()));
}
