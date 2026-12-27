import { defineFacet, NO_TIME, PI_WORKSPACE, RolePlaces, Translations } from "@earendil-works/pi-roam/v1";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChatBubbleIcon,
	createPortal,
	ForumIcon,
	pageHold,
	useCommand,
	useErrorText,
	useHeld,
	useLinks,
	useMessages,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { type SessionTabs, useSessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import { CommandGroup, CommandItem, useCommandMenuQuery } from "@earendil-works/pi-roam/v1/web/commands";
import { CommandMenu, commandsAt, isTextField, runCommand } from "@earendil-works/pi-roam/v1/web/kit";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { messages } from "./messages.ts";
import { vimPlugin } from "./plugin.ts";
import {
	FocusComposer,
	JumpHints,
	PART_CHANGES,
	PART_FILES,
	PART_INFO,
	PART_TERMINALS,
	PART_TRAIL,
	registerVimCommands,
	SwitchAllSessions,
	ToggleChanges,
	ToggleFiles,
	ToggleInfo,
	ToggleTerminal,
	ToggleTrail,
	toggleSidePart,
	YankAnswer,
	YankCode,
} from "./src/commands.ts";
import { collectHintTargets, type HintTarget } from "./src/jump-hints.ts";
import { INITIAL_VIM_STATE, stepVim, type VimMode, type VimState } from "./src/vim-engine.ts";
import { DEFAULT_LEADER_ENTRIES, groupWhichKeyEntries, normalizeLeaderSecondKey } from "./src/which-key.ts";
import "./vim.css";

interface SharedStore {
	tabs: SessionTabs | undefined;
	vimState: VimState;
	toast: string | null;
	listeners: Set<() => void>;
}

const store: SharedStore = {
	tabs: undefined,
	vimState: INITIAL_VIM_STATE,
	toast: null,
	listeners: new Set(),
};

function notifyStore(): void {
	for (const listener of store.listeners) {
		listener();
	}
}

function subscribeStore(listener: () => void): () => void {
	store.listeners.add(listener);
	return () => {
		store.listeners.delete(listener);
	};
}

function setVimState(next: VimState): void {
	if (store.vimState === next) return;
	store.vimState = next;
	const prompt = findComposerPrompt();
	if (prompt !== null) {
		prompt.dataset.vimMode = next.mode;
	}
	notifyStore();
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
function showToast(text: string): void {
	store.toast = text;
	notifyStore();
	if (toastTimer !== undefined) clearTimeout(toastTimer);
	toastTimer = setTimeout(() => {
		store.toast = null;
		notifyStore();
	}, 1800);
}

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	registerVimCommands(self);
	composerPart(self, {
		slot: "footer",
		part: vimPlugin.id("mode-badge"),
		component: ComposerVimFooter,
	});
	pageHold(self, VimPageHold);
});

function ComposerVimFooter() {
	const { t } = useMessages(messages);
	const tabs = useSessionTabs();
	useLayoutEffect(() => {
		store.tabs = tabs;
		notifyStore();
		return () => {
			if (store.tabs === tabs) {
				store.tabs = undefined;
				notifyStore();
			}
		};
	}, [tabs]);

	const vimState = useSyncExternalStore(subscribeStore, () => store.vimState);
	const toast = useSyncExternalStore(subscribeStore, () => store.toast);

	const modeLabel =
		vimState.mode === "normal"
			? t("modeNormal")
			: vimState.mode === "visual"
				? t("modeVisual")
				: vimState.mode === "visual-line"
					? t("modeVisualLine")
					: t("modeInsert");

	return (
		<span className="pi-vim-badge" data-mode={vimState.mode} data-vim-badge="">
			<span>{modeLabel}</span>
			{vimState.pendingOp !== "" ? <span className="pi-vim-op">{vimState.pendingOp}</span> : null}
			{toast !== null ? <span className="pi-vim-toast">{toast}</span> : null}
		</span>
	);
}

function VimPageHold() {
	const { t } = useMessages(messages);
	const menu = useRegistry(CommandMenu);
	const tabs = useSyncExternalStore(subscribeStore, () => store.tabs);
	const [leaderPending, setLeaderPending] = useState(false);
	const [nativePending, setNativePending] = useState(false);
	const [hints, setHints] = useState<readonly HintTarget[] | null>(null);
	const [hintInput, setHintInput] = useState("");
	const transcriptGPending = useRef(false);

	// Switch session across all projects and workstreams.
	useCommand(SwitchAllSessions, () => ({ page: <AllSessionsSwitchPage /> }));

	// Side-pane toggle commands (active whenever a session area is mounted).
	useCommand(
		ToggleChanges,
		tabs === undefined
			? undefined
			: () => {
					toggleSidePart(tabs, PART_CHANGES);
				},
	);
	useCommand(
		ToggleTerminal,
		tabs === undefined
			? undefined
			: () => {
					toggleSidePart(tabs, PART_TERMINALS);
				},
	);
	useCommand(
		ToggleFiles,
		tabs === undefined
			? undefined
			: () => {
					toggleSidePart(tabs, PART_FILES);
				},
	);
	useCommand(
		ToggleTrail,
		tabs === undefined
			? undefined
			: () => {
					toggleSidePart(tabs, PART_TRAIL);
				},
	);
	useCommand(
		ToggleInfo,
		tabs === undefined
			? undefined
			: () => {
					toggleSidePart(tabs, PART_INFO);
				},
	);

	useCommand(FocusComposer, () => {
		const prompt = findComposerPrompt();
		if (prompt !== null) {
			setVimState({ ...store.vimState, mode: "insert", pendingOp: "", anchor: null });
			prompt.focus();
		}
	});

	useCommand(JumpHints, () => {
		const collected = collectHintTargets(document.body, {
			width: window.innerWidth,
			height: window.innerHeight,
		});
		if (collected.length > 0) {
			setHintInput("");
			setHints(collected);
		}
	});

	useCommand(YankCode, () => {
		const code = findLatestCodeText();
		if (code !== null && navigator.clipboard !== undefined) {
			void navigator.clipboard.writeText(code).then(() => {
				showToast(t("yankedCode"));
			});
		}
	});

	useCommand(YankAnswer, () => {
		const answer = findLatestAnswerText();
		if (answer !== null && navigator.clipboard !== undefined) {
			void navigator.clipboard.writeText(answer).then(() => {
				showToast(t("yankedAnswer"));
			});
		}
	});

	// Watch Pi Roam's native [data-key-pending] element so Which-Key also opens on Ctrl+Space and outside-composer Space.
	useEffect(() => {
		const checkPending = () => {
			const el = document.querySelector("[data-key-pending]");
			const text = el?.textContent ?? "";
			const isSpacePending = el !== null && /space/i.test(text);
			setNativePending(isSpacePending);
		};
		checkPending();
		const observer = new MutationObserver(checkPending);
		observer.observe(document.body, {
			attributes: true,
			attributeFilter: ["data-key-pending"],
			childList: true,
			subtree: true,
		});
		return () => observer.disconnect();
	}, []);

	const runDispatchedCommand = useCallback(
		(primaryId: string, args?: unknown) => {
			const handled = commandsAt(null);
			const candidateIds =
				primaryId === "pi.coding.show-sidebar"
					? ["pi.coding.show-sidebar", "pi.coding.hide-sidebar"]
					: primaryId === "pi.coding.close-side-panel"
						? ["pi.coding.close-side-panel", "pi.layout.close"]
						: [primaryId];
			for (const id of candidateIds) {
				const match = handled.find((item) => item.command === id);
				if (match !== undefined) {
					runCommand(match.command, () => match.handler.run(args), menu);
					return true;
				}
			}
			return false;
		},
		[menu],
	);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.isComposing || event.keyCode === 229) return;

			// 1. Jump hints active: filter or activate hint badge.
			if (hints !== null) {
				if (event.key === "Escape") {
					event.preventDefault();
					event.stopPropagation();
					setHints(null);
					setHintInput("");
					return;
				}
				if (event.key === "Backspace") {
					event.preventDefault();
					event.stopPropagation();
					setHintInput((prev) => prev.slice(0, -1));
					return;
				}
				if (event.key.length === 1 && /^[a-zA-Z]$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
					event.preventDefault();
					event.stopPropagation();
					const nextInput = hintInput + event.key.toLowerCase();
					const exact = hints.find((h) => h.label === nextInput);
					if (exact !== undefined) {
						setHints(null);
						setHintInput("");
						exact.element.focus();
						exact.element.click();
						return;
					}
					const remaining = hints.filter((h) => h.label.startsWith(nextInput));
					if (remaining.length === 0) {
						setHints(null);
						setHintInput("");
					} else {
						setHintInput(nextInput);
					}
					return;
				}
				return;
			}

			// 2. Composer Normal-mode <Space> Leader pending: dispatch second step.
			if (leaderPending) {
				if (event.key === "Shift" || event.key === "Control" || event.key === "Alt" || event.key === "Meta") {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				setLeaderPending(false);
				if (event.key === "Escape") return;
				const second = normalizeLeaderSecondKey(event);
				if (second === undefined) return;
				const entry = DEFAULT_LEADER_ENTRIES.find((item) => item.key === second);
				if (entry !== undefined) {
					runDispatchedCommand(entry.commandId, entry.args);
				}
				return;
			}

			// If Pi Roam's native pending step is active, let Pi Roam's dispatcher handle the second key.
			if (document.querySelector("[data-key-pending]") !== null) {
				return;
			}

			const active = document.activeElement;
			const prompt = findComposerPrompt();

			// 3. Inside the Composer prompt: run Vim state machine.
			if (prompt !== null && active !== null && (active === prompt || prompt.contains(active))) {
				if (prompt.hasAttribute("data-popup-open")) {
					return;
				}
				const buffer = readDomBuffer(prompt);
				const stepped = stepVim(store.vimState, buffer, {
					key: event.key,
					ctrlKey: event.ctrlKey,
					metaKey: event.metaKey,
					altKey: event.altKey,
					shiftKey: event.shiftKey,
				});
				if (!stepped.handled) return;

				// In Insert mode, if the draft is empty and the agent is running, let Escape also reach Pi Roam's Stop command after switching to Normal mode.
				event.preventDefault();
				event.stopPropagation();
				setVimState(stepped.state);

				switch (stepped.effect.kind) {
					case "cursor":
						applyDomCursor(prompt, stepped.effect.cursor, stepped.effect.selection);
						break;
					case "edit":
						applyDomEdit(prompt, stepped.effect.replaceRange, stepped.effect.insertText, stepped.effect.cursor);
						break;
					case "leader":
						setLeaderPending(true);
						break;
					case "scroll-transcript":
						scrollTranscriptByHalfPage(stepped.effect.direction);
						break;
					case "blur-to-transcript":
						prompt.blur();
						break;
					case "none":
						break;
				}
				return;
			}

			// 4. Outside any text field: Transcript Normal mode keys (j/k, Ctrl+d/u, gg/G, H/L, za).
			if (isTextField(active)) return;
			if (event.metaKey || event.altKey) return;

			if (event.ctrlKey && (event.key === "d" || event.key === "u")) {
				event.preventDefault();
				scrollTranscriptByHalfPage(event.key === "u" ? "up" : "down");
				return;
			}

			if (event.ctrlKey) return;

			if (transcriptGPending.current) {
				transcriptGPending.current = false;
				if (event.key === "g") {
					event.preventDefault();
					scrollTranscriptToEdge("top");
					return;
				}
			}

			switch (event.key) {
				case "j":
					event.preventDefault();
					scrollTranscriptLines(1);
					break;
				case "k":
					event.preventDefault();
					scrollTranscriptLines(-1);
					break;
				case "G":
					event.preventDefault();
					scrollTranscriptToEdge("bottom");
					break;
				case "g":
					event.preventDefault();
					transcriptGPending.current = true;
					break;
				case "H":
					event.preventDefault();
					runDispatchedCommand("pi.layout.previous-tab");
					break;
				case "L":
					event.preventDefault();
					runDispatchedCommand("pi.layout.next-tab");
					break;
			}
		};

		const cancelLeader = () => setLeaderPending(false);
		window.addEventListener("keydown", onKeyDown, true);
		window.addEventListener("pointerdown", cancelLeader, true);
		return () => {
			window.removeEventListener("keydown", onKeyDown, true);
			window.removeEventListener("pointerdown", cancelLeader, true);
		};
	}, [hints, hintInput, leaderPending, runDispatchedCommand]);

	const sections = useMemo(() => groupWhichKeyEntries(), []);
	const showWhichKey = leaderPending || nativePending;

	return (
		<>
			{showWhichKey
				? createPortal(
						<aside aria-label={t("whichKeyTitle")} className="pi-vim-which-key" data-vim-which-key="">
							<div className="pi-vim-which-key-header">
								<span>{t("whichKeyTitle")} (SPC / Ctrl+Space)</span>
								<span className="pi-vim-which-key-hint">ESC to cancel</span>
							</div>
							<div className="pi-vim-which-key-grid">
								{sections.map((section) => (
									<div key={section.group}>
										<div className="pi-vim-which-key-group-title">{section.title}</div>
										{section.entries.map((entry) => (
											<div className="pi-vim-which-key-row" key={entry.key}>
												<kbd className="pi-vim-which-key-cap">{entry.displayKey}</kbd>
												<span className="pi-vim-which-key-label">{entry.label}</span>
											</div>
										))}
									</div>
								))}
							</div>
						</aside>,
						document.body,
					)
				: null}
			{hints !== null
				? createPortal(
						<div className="pi-vim-hints-layer" data-vim-hints="">
							{hints
								.filter((h) => h.label.startsWith(hintInput))
								.map((hint) => (
									<span
										className="pi-vim-hint-badge"
										key={hint.label}
										style={{ top: `${hint.top}px`, left: `${hint.left}px` }}
									>
										{hintInput.length > 0 ? (
											<>
												<span className="pi-vim-hint-matched">{hint.label.slice(0, hintInput.length)}</span>
												<span>{hint.label.slice(hintInput.length)}</span>
											</>
										) : (
											hint.label
										)}
									</span>
								))}
						</div>,
						document.body,
					)
				: null}
		</>
	);
}

function findComposerPrompt(): HTMLElement | null {
	return document.querySelector<HTMLElement>('[role="textbox"][contenteditable="true"]');
}

function findTranscriptScrollContainer(): HTMLElement | null {
	const selectable = document.querySelector<HTMLElement>("[data-selectable]");
	if (selectable !== null) {
		let node: HTMLElement | null = selectable;
		while (node !== null) {
			if (node.scrollHeight > node.clientHeight + 8) return node;
			node = node.parentElement;
		}
	}
	return document.querySelector<HTMLElement>('[data-coding-area] [style*="overflow"]');
}

function scrollTranscriptByHalfPage(direction: "up" | "down"): void {
	const container = findTranscriptScrollContainer();
	if (container === null) return;
	const delta = Math.max(120, Math.round(container.clientHeight * 0.5));
	container.scrollBy({ top: direction === "up" ? -delta : delta, behavior: "smooth" });
}

function scrollTranscriptLines(lines: number): void {
	const container = findTranscriptScrollContainer();
	if (container === null) return;
	container.scrollBy({ top: lines * 72, behavior: "smooth" });
}

function scrollTranscriptToEdge(edge: "top" | "bottom"): void {
	const container = findTranscriptScrollContainer();
	if (container === null) return;
	container.scrollTo({ top: edge === "top" ? 0 : container.scrollHeight, behavior: "smooth" });
}

function findLatestCodeText(): string | null {
	const blocks = Array.from(document.querySelectorAll<HTMLElement>("pre code, pre"));
	const last = blocks.at(-1);
	return last?.textContent?.trim() ? last.textContent : null;
}

function findLatestAnswerText(): string | null {
	const regions = Array.from(document.querySelectorAll<HTMLElement>("[data-selectable]"));
	const last = regions.at(-1);
	return last?.textContent?.trim() ? last.textContent : null;
}

function collectTextNodes(root: Node): Text[] {
	const nodes: Text[] = [];
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let current = walker.nextNode();
	while (current !== null) {
		if (current instanceof Text) nodes.push(current);
		current = walker.nextNode();
	}
	return nodes;
}

function readDomBuffer(prompt: HTMLElement): { text: string; cursor: number } {
	const nodes = collectTextNodes(prompt);
	const text = nodes.map((n) => n.data).join("");
	const sel = window.getSelection();
	if (sel === null || sel.rangeCount === 0) {
		return { text, cursor: text.length };
	}
	const { focusNode, focusOffset } = sel;
	if (focusNode === null) return { text, cursor: text.length };
	let offset = 0;
	for (const node of nodes) {
		if (node === focusNode) {
			return { text, cursor: offset + focusOffset };
		}
		offset += node.data.length;
	}
	return { text, cursor: text.length };
}

function resolveDomPoint(prompt: HTMLElement, targetOffset: number): { node: Node; offset: number } {
	const nodes = collectTextNodes(prompt);
	if (nodes.length === 0) {
		return { node: prompt, offset: 0 };
	}
	let remaining = Math.max(0, targetOffset);
	for (const node of nodes) {
		if (remaining <= node.data.length) {
			return { node, offset: remaining };
		}
		remaining -= node.data.length;
	}
	const last = nodes[nodes.length - 1]!;
	return { node: last, offset: last.data.length };
}

function applyDomCursor(prompt: HTMLElement, cursor: number, selection?: readonly [number, number]): void {
	const sel = window.getSelection();
	if (sel === null) return;
	if (selection !== undefined) {
		const start = resolveDomPoint(prompt, selection[0]);
		const end = resolveDomPoint(prompt, selection[1]);
		sel.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
		return;
	}
	const point = resolveDomPoint(prompt, cursor);
	sel.setBaseAndExtent(point.node, point.offset, point.node, point.offset);
}

function applyDomEdit(
	prompt: HTMLElement,
	replaceRange: readonly [number, number],
	insertText: string,
	nextCursor: number,
): void {
	const sel = window.getSelection();
	if (sel === null) return;
	const start = resolveDomPoint(prompt, replaceRange[0]);
	const end = resolveDomPoint(prompt, replaceRange[1]);
	sel.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
	if (insertText === "") {
		document.execCommand("delete", false);
	} else {
		document.execCommand("insertText", false, insertText);
	}
	applyDomCursor(prompt, nextCursor);
}

const ALL_SESSION_PLACES = {
	under: PI_WORKSPACE,
	kind: SessionWorkspace.name,
	containers: false,
	makes: "",
	activity: true,
} as const;

const ROLE_PLACES_LIST = ["list"] as const;

function AllSessionsSwitchPage() {
	const places = useHeld(RolePlaces, ALL_SESSION_PLACES, ROLE_PLACES_LIST);
	const query = useCommandMenuQuery();
	const links = useLinks();
	const errorText = useErrorText();

	if (places.kind === "loading" || places.kind === "unavailable") return null;
	if (places.kind === "failed") {
		return <CommandGroup title={messages.message("errorText", errorText(places.error))}>{null}</CommandGroup>;
	}

	const trimmed = query.trim();
	const ranked = places.held.data.list.rows
		.filter((row) => row.name !== "")
		.map((row) => {
			const hint =
				row.path.length > 2
					? row.path
							.slice(1, -1)
							.map((part) => part.name)
							.join(" / ")
					: undefined;
			const titleScore = rankLabel(trimmed, row.name);
			const hintScore = hint === undefined ? 0 : rankLabel(trimmed, hint);
			const combinedScore =
				trimmed === "" ? 1 : Math.max(titleScore, hintScore, rankLabel(trimmed, `${hint ?? ""} ${row.name}`));
			return {
				row,
				hint,
				score: combinedScore,
				touchedAt: row.activity?.touchedAt ?? NO_TIME,
			};
		})
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score || b.touchedAt - a.touchedAt);

	return (
		<CommandGroup title={messages.message("allSessionsGroup")}>
			{ranked.map(({ row, hint }) => (
				<CommandItem
					hint={hint}
					icon={hint === undefined ? ChatBubbleIcon : ForumIcon}
					key={row.workspace}
					onPick={() => links.open({ kind: "workspace", workspace: row.workspace })}
					title={row.name}
				/>
			))}
		</CommandGroup>
	);
}
