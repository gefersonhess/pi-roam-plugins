import {
	arr,
	BACKGROUND_CONTEXT,
	defineFacet,
	idOf,
	method,
	NO_TIME,
	obj,
	PI_WORKSPACE,
	plugin,
	RequestInbox,
	RolePlaces,
	str,
	Translations,
	viewer,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BoltIcon,
	ChatBubbleIcon,
	createPortal,
	ErrorIcon,
	ForumIcon,
	HowToVoteIcon,
	pageHold,
	useCommand,
	useErrorText,
	useHeld,
	useKeyMatch,
	useKindIcon,
	useLinks,
	useMessages,
	useMessageText,
	useNames,
	useRegistry,
	useRolePlaces,
	useThing,
	useThings,
} from "@earendil-works/pi-roam/v1/web";
import { MeModalRoute, meRoute } from "@earendil-works/pi-roam/v1/web/chrome";
import {
	type SessionTabs,
	useSessionTabs,
} from "@earendil-works/pi-roam/v1/web/coding";
import {
	CommandGroup,
	CommandItem,
	useCommandMenuQuery,
} from "@earendil-works/pi-roam/v1/web/commands";
import {
	appleDevice,
	bindingsOf,
	CommandMenu,
	Commands,
	commandsAt,
	isTextField,
	KeyRules,
	openModalRoute,
	runCommand,
} from "@earendil-works/pi-roam/v1/web/kit";
import type { PaneId } from "@earendil-works/pi-roam/v1/web/layout";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	preferenceView,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { messages } from "./messages.ts";
import { vimPlugin } from "./plugin.ts";
import {
	AnnotateComment,
	AnnotateQuestion,
	AnnotateRemove,
	AnnotateReplace,
	chooseNeighbourPane,
	EditVimKeybindings,
	FocusComposer,
	FocusRequest,
	JumpHints,
	LeaveTerminal,
	NextMessage,
	PART_CHANGES,
	PART_FILES,
	PART_INFO,
	PART_TERMINALS,
	PART_TRAIL,
	type PaneBox,
	type PaneDirection,
	PrevMessage,
	ReviewNotes,
	registerVimCommands,
	resolveNextTabPane,
	resolveNthTabPane,
	resolveSessionStatus,
	ScrollBottom,
	ScrollDown,
	ScrollHalfDown,
	ScrollHalfUp,
	ScrollTop,
	ScrollUp,
	type SessionStatusKind,
	SwitchAllSessions,
	SwitchProject,
	sessionStatusBadge,
	sessionStatusPriority,
	ToggleChanges,
	ToggleFiles,
	ToggleInfo,
	TogglePinpoint,
	ToggleTerminal,
	ToggleTrail,
	toggleSidePart,
	YankAnswer,
	YankCode,
} from "./src/commands.ts";
import {
	collectHintTargets,
	type HintTarget,
	pressHintElement,
	topmostVisibleOverlay,
} from "./src/jump-hints.ts";
import {
	INSERT_ESCAPE_KEYS,
	INSERT_LEADER_KEYS,
	InsertEscapeKey,
	InsertLeaderKey,
	insertEscapePair,
	insertLeaderDisplayLabel,
	LEADER_KEYS,
	LeaderKey,
	leaderDisplayLabel,
	leaderEventKey,
	matchesInsertLeader,
} from "./src/preferences.ts";
import {
	activeChoiceContainer,
	currentFocusedControl,
	focusChoiceControl,
	focusNextAgentRequest,
	isOnFramedField,
	isTypingControl,
	pickChoiceControl,
	pressOrSubmitChoiceControl,
	requestContaining,
	stepChoiceControl,
	stepChoiceControlBeside,
	writeInChoiceField,
} from "./src/request-nav.ts";
import { archiveSidebarRow, focusedSidebarRow } from "./src/sidebar-archive.ts";
import {
	accumulateCount,
	INITIAL_VIM_STATE,
	resolveCount,
	stepVim,
	type VimState,
} from "./src/vim-engine.ts";
import {
	buildLiveLeaderEntries,
	groupWhichKeyEntries,
	normalizeLeaderSecondKey,
	resolveLeaderEntry,
} from "./src/which-key.ts";
import "./vim.css";

interface SharedStore {
	tabs: SessionTabs | undefined;
	composersCount: number;
	inTerminal: boolean;
	vimState: VimState;
	transcriptPending: string;
	toast: string | null;
	listeners: Set<() => void>;
}

const store: SharedStore = {
	tabs: undefined,
	composersCount: 0,
	inTerminal: false,
	vimState: INITIAL_VIM_STATE,
	transcriptPending: "",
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

function setTranscriptPending(next: string): void {
	if (store.transcriptPending === next) return;
	store.transcriptPending = next;
	notifyStore();
}

function setInTerminal(next: boolean): void {
	if (store.inTerminal === next) return;
	store.inTerminal = next;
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

const INSERT_ESCAPE_MS = 200;

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	registerVimCommands(self);
	preferenceView(self, {
		preference: LeaderKey,
		title: messages.message("leaderKeyTitle"),
		description: messages.message("leaderKeyDescription"),
		group: messages.message("vimPreferencesGroup"),
		component: LeaderKeyPicker,
	});
	preferenceView(self, {
		preference: InsertLeaderKey,
		title: messages.message("insertLeaderKeyTitle"),
		description: messages.message("insertLeaderKeyDescription"),
		group: messages.message("vimPreferencesGroup"),
		component: InsertLeaderKeyPicker,
	});
	preferenceView(self, {
		preference: InsertEscapeKey,
		title: messages.message("insertEscapeKeyTitle"),
		description: messages.message("insertEscapeKeyDescription"),
		group: messages.message("vimPreferencesGroup"),
		component: InsertEscapeKeyPicker,
	});
	composerPart(self, {
		slot: "footer",
		part: vimPlugin.id("mode-badge"),
		component: ComposerVimFooter,
	});
	pageHold(self, VimPageHold);
});

function LeaderKeyPicker(named: PreferenceControlProps) {
	const [leaderKey, set] = usePreference(LeaderKey);
	const { t } = useMessages(messages);
	const labelFor = (value: (typeof LEADER_KEYS)[number]): string => {
		switch (value) {
			case "space":
				return t("leaderSpace");
			case ",":
				return t("leaderComma");
			case "\\":
				return t("leaderBackslash");
			case ";":
				return t("leaderSemicolon");
		}
	};
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": LeaderKey.name }}
			onPick={set}
			options={LEADER_KEYS.map((value) => ({ value, label: labelFor(value) }))}
			value={leaderKey}
			{...named}
		/>
	);
}

function InsertLeaderKeyPicker(named: PreferenceControlProps) {
	const [insertLeaderKey, set] = usePreference(InsertLeaderKey);
	const { t } = useMessages(messages);
	const labelFor = (value: (typeof INSERT_LEADER_KEYS)[number]): string => {
		switch (value) {
			case "ctrl+space":
				return t("insertLeaderCtrlSpace");
			case "ctrl+;":
				return t("insertLeaderCtrlSemicolon");
			case "alt+space":
				return t("insertLeaderAltSpace");
			case "none":
				return t("insertLeaderNone");
		}
	};
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": InsertLeaderKey.name }}
			onPick={set}
			options={INSERT_LEADER_KEYS.map((value) => ({
				value,
				label: labelFor(value),
			}))}
			value={insertLeaderKey}
			{...named}
		/>
	);
}

function InsertEscapeKeyPicker(named: PreferenceControlProps) {
	const [insertEscapeKey, set] = usePreference(InsertEscapeKey);
	const { t } = useMessages(messages);
	const labelFor = (value: (typeof INSERT_ESCAPE_KEYS)[number]): string => {
		switch (value) {
			case "none":
				return t("insertEscapeNone");
			case "jk":
				return t("insertEscapeJk");
			case "kj":
				return t("insertEscapeKj");
			case "jj":
				return t("insertEscapeJj");
		}
	};
	return (
		<PreferenceChoice
			data={{ "data-preference-choice": InsertEscapeKey.name }}
			onPick={set}
			options={INSERT_ESCAPE_KEYS.map((value) => ({
				value,
				label: labelFor(value),
			}))}
			value={insertEscapeKey}
			{...named}
		/>
	);
}

function ModeBadgePill() {
	const { t } = useMessages(messages);
	const vimState = useSyncExternalStore(subscribeStore, () => store.vimState);
	const inTerminal = useSyncExternalStore(
		subscribeStore,
		() => store.inTerminal,
	);
	const transcriptPending = useSyncExternalStore(
		subscribeStore,
		() => store.transcriptPending,
	);
	const toast = useSyncExternalStore(subscribeStore, () => store.toast);

	const effectiveMode = inTerminal ? "terminal" : vimState.mode;
	const modeLabel =
		effectiveMode === "terminal"
			? t("modeTerminal")
			: effectiveMode === "normal"
				? t("modeNormal")
				: effectiveMode === "visual"
					? t("modeVisual")
					: effectiveMode === "visual-line"
						? t("modeVisualLine")
						: t("modeInsert");

	const pendingText = `${vimState.pendingCount ?? ""}${vimState.pendingOp}${transcriptPending}`;

	return (
		<span className="pi-vim-badge" data-mode={effectiveMode} data-vim-badge="">
			<span>{modeLabel}</span>
			{pendingText !== "" ? (
				<span className="pi-vim-op">{pendingText}</span>
			) : null}
			{toast !== null ? <span className="pi-vim-toast">{toast}</span> : null}
		</span>
	);
}

function ComposerVimFooter() {
	const tabs = useSessionTabs();
	useLayoutEffect(() => {
		store.tabs = tabs;
		store.composersCount += 1;
		notifyStore();
		return () => {
			store.composersCount = Math.max(0, store.composersCount - 1);
			if (store.tabs === tabs) {
				store.tabs = undefined;
			}
			notifyStore();
		};
	}, [tabs]);

	return <ModeBadgePill />;
}

function VimPageHold() {
	const { t } = useMessages(messages);
	const messageText = useMessageText();
	const menu = useRegistry(CommandMenu);
	const declaredCommands = useRegistry(Commands);
	const keyRules = useRegistry(KeyRules);
	const [leaderKey] = usePreference(LeaderKey);
	const [insertLeaderKey] = usePreference(InsertLeaderKey);
	const [insertEscapeKey] = usePreference(InsertEscapeKey);
	const tabs = useSyncExternalStore(subscribeStore, () => store.tabs);
	const composersCount = useSyncExternalStore(
		subscribeStore,
		() => store.composersCount,
	);
	const inTerminal = useSyncExternalStore(
		subscribeStore,
		() => store.inTerminal,
	);
	const [leaderPending, setLeaderPending] = useState(false);
	const [nativePending, setNativePending] = useState(false);
	const [hints, setHints] = useState<readonly HintTarget[] | null>(null);
	const [hintInput, setHintInput] = useState("");
	const transcriptGPending = useRef(false);
	const sidebarDPending = useRef(false);
	const transcriptCountRef = useRef("");
	const insertEscapeAtRef = useRef(0);
	const terminalBackslashRef = useRef(false);
	const spacePickedRef = useRef(false);

	// Live effective keybindings from Pi Roam's registry (`Commands` + `KeyRules`: defaults + keybindings.json + user UI overrides).
	const liveLeader = useMemo(() => {
		const bindings = bindingsOf(declaredCommands, keyRules, appleDevice());
		return buildLiveLeaderEntries(
			bindings.byCommand,
			(commandId) => {
				const declared = declaredCommands?.get(commandId)?.value;
				return declared === undefined ? undefined : messageText(declared.title);
			},
			leaderKey,
			insertLeaderKey,
		);
	}, [declaredCommands, keyRules, messageText, leaderKey, insertLeaderKey]);

	const matchTogglePinpoint = useKeyMatch(TogglePinpoint);
	const matchAnnotateComment = useKeyMatch(AnnotateComment);
	const matchAnnotateReplace = useKeyMatch(AnnotateReplace);
	const matchAnnotateRemove = useKeyMatch(AnnotateRemove);
	const matchAnnotateQuestion = useKeyMatch(AnnotateQuestion);
	const matchScrollDown = useKeyMatch(ScrollDown);
	const matchScrollUp = useKeyMatch(ScrollUp);
	const matchScrollHalfDown = useKeyMatch(ScrollHalfDown);
	const matchScrollHalfUp = useKeyMatch(ScrollHalfUp);
	const matchScrollBottom = useKeyMatch(ScrollBottom);
	const matchPrevMessage = useKeyMatch(PrevMessage);
	const matchNextMessage = useKeyMatch(NextMessage);

	// Switch session across all projects and workstreams.
	useCommand(SwitchAllSessions, () => ({ page: <AllSessionsSwitchPage /> }));

	// Switch project, workstream or repo across the entire Pi.
	useCommand(SwitchProject, () => ({ page: <AllProjectsSwitchPage /> }));

	// Side-pane toggle commands (active whenever a session area is mounted).
	useCommand(
		ToggleChanges,
		tabs === undefined
			? undefined
			: () => {
					runToggleSidePart(tabs, PART_CHANGES);
				},
	);
	useCommand(
		ToggleTerminal,
		tabs === undefined
			? undefined
			: () => {
					runToggleSidePart(tabs, PART_TERMINALS);
				},
	);
	useCommand(
		ToggleFiles,
		tabs === undefined
			? undefined
			: () => {
					runToggleSidePart(tabs, PART_FILES);
				},
	);
	useCommand(
		ToggleTrail,
		tabs === undefined
			? undefined
			: () => {
					runToggleSidePart(tabs, PART_TRAIL);
				},
	);
	useCommand(
		ToggleInfo,
		tabs === undefined
			? undefined
			: () => {
					runToggleSidePart(tabs, PART_INFO);
				},
	);

	useCommand(FocusComposer, () => {
		const prompt = findComposerPrompt();
		if (prompt !== null) {
			setVimState({
				...store.vimState,
				mode: "insert",
				pendingOp: "",
				pendingCount: "",
				anchor: null,
			});
			prompt.focus();
			const transcriptPane = "transcript" as PaneId;
			if (store.tabs !== undefined && store.tabs.shown !== transcriptPane) {
				store.tabs.show(transcriptPane);
				requestAnimationFrame(() => {
					prompt.focus();
				});
			}
		}
	});

	useCommand(FocusRequest, () => {
		const prompt = findComposerPrompt();
		if (
			prompt !== null &&
			document.activeElement !== null &&
			prompt.contains(document.activeElement)
		) {
			prompt.blur();
		}
		if (store.vimState.mode !== "normal") {
			setVimState({
				...store.vimState,
				mode: "normal",
				pendingOp: "",
				pendingCount: "",
				anchor: null,
			});
		}
		if (!focusNextAgentRequest(document)) {
			showToast(t("noOpenRequests"));
		}
	});

	useCommand(LeaveTerminal, () => {
		leaveTerminalToNormal();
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

	useCommand(TogglePinpoint, () => {
		toggleAnnotatePinpoint();
	});

	useCommand(ReviewNotes, () => {
		openAnnotateReview();
	});

	useCommand(AnnotateComment, () => {
		triggerAnnotateKindAction("comment");
	});
	useCommand(AnnotateReplace, () => {
		triggerAnnotateKindAction("replace");
	});
	useCommand(AnnotateRemove, () => {
		triggerAnnotateKindAction("remove");
	});
	useCommand(AnnotateQuestion, () => {
		triggerAnnotateKindAction("question");
	});

	useCommand(ScrollDown, () => {
		scrollActivePaneLines(1);
	});
	useCommand(ScrollUp, () => {
		scrollActivePaneLines(-1);
	});
	useCommand(ScrollHalfDown, () => {
		scrollActivePaneByHalfPage("down");
	});
	useCommand(ScrollHalfUp, () => {
		scrollActivePaneByHalfPage("up");
	});
	useCommand(ScrollTop, () => {
		scrollActivePaneToEdge("top");
	});
	useCommand(ScrollBottom, () => {
		scrollActivePaneToEdge("bottom");
	});
	useCommand(PrevMessage, () => {
		stepConversationMessage(-1);
	});
	useCommand(NextMessage, () => {
		stepConversationMessage(1);
	});

	useCommand(EditVimKeybindings, () => {
		openVimKeybindingsSettings();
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
			if (primaryId === "pi.layout.previous-tab") {
				if (stepSessionTab(store.tabs, -1)) return true;
			} else if (primaryId === "pi.layout.next-tab") {
				if (stepSessionTab(store.tabs, 1)) return true;
			} else if (primaryId === "pi.layout.tab" && typeof args === "number") {
				if (goToSessionTab(store.tabs, args)) return true;
			} else if (
				primaryId === "pi.layout.focus-left" ||
				primaryId === "pi.layout.focus-right" ||
				primaryId === "pi.layout.focus-up" ||
				primaryId === "pi.layout.focus-down"
			) {
				const dir = primaryId.slice("pi.layout.focus-".length) as PaneDirection;
				if (focusPaneInDirection(store.tabs, dir)) return true;
			} else if (primaryId === vimPlugin.id("focus-request")) {
				const prompt = findComposerPrompt();
				if (
					prompt !== null &&
					document.activeElement !== null &&
					prompt.contains(document.activeElement)
				) {
					prompt.blur();
				}
				if (store.vimState.mode !== "normal") {
					setVimState({
						...store.vimState,
						mode: "normal",
						pendingOp: "",
						pendingCount: "",
						anchor: null,
					});
				}
				if (!focusNextAgentRequest(document)) {
					showToast(t("noOpenRequests"));
				}
				return true;
			}

			let scopeAt: Element | null = document.activeElement;
			if (primaryId === "pi.sessions.archive") {
				// In the sidebar: the focused row's session. Elsewhere: the session shown, even when the focus is outside it.
				const row = focusedSidebarRow(document.activeElement);
				if (row !== null) {
					void archiveSidebarRow(row).then((result) => {
						if (result === "not-allowed") showToast(t("cannotArchive"));
					});
					return true;
				}
				if (!commandsAt(scopeAt).some((item) => item.command === primaryId))
					scopeAt = findComposerPrompt();
				if (
					scopeAt === null ||
					!commandsAt(scopeAt).some((item) => item.command === primaryId)
				) {
					showToast(t("noArchiveHere"));
					return true;
				}
			}

			const handled = commandsAt(scopeAt);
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
		[menu, t],
	);

	useEffect(() => {
		const clearTranscriptPending = () => {
			transcriptGPending.current = false;
			transcriptCountRef.current = "";
			setTranscriptPending("");
		};

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.isComposing || event.keyCode === 229) return;

			// 0. Key recorder in Pi Roam's Keyboard Shortcuts UI: never intercept keys while recording a shortcut.
			const active = document.activeElement;
			if (
				active?.closest('[data-key-field], [data-keys-search="keys"]') != null
			) {
				return;
			}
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
				if (
					event.key.length === 1 &&
					/^[a-zA-Z]$/.test(event.key) &&
					!event.ctrlKey &&
					!event.metaKey &&
					!event.altKey
				) {
					event.preventDefault();
					event.stopPropagation();
					const nextInput = hintInput + event.key.toLowerCase();
					const exact = hints.find((h) => h.label === nextInput);
					if (exact !== undefined) {
						setHints(null);
						setHintInput("");
						const tabEl = exact.element.closest<HTMLElement>("[data-pane-tab]");
						if (
							tabEl !== null &&
							exact.element.closest("[data-pane-close]") === null
						) {
							const paneId = tabEl.dataset.paneTab as PaneId | undefined;
							if (paneId !== undefined) {
								focusSessionPane(store.tabs, paneId);
								return;
							}
						}
						pressHintElement(exact.element);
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

			// 1b. An element that owns its keys (`data-keys-own`: an editor with its own Vim, a dashboard with its own cursor)
			// keeps every key but those of jump hints shown (above, so `f` works there too) and the Insert-mode Leader chord
			// (Ctrl+Space by default) and the key after it: that Leader works everywhere.
			if (
				active?.closest("[data-keys-own]") != null &&
				!leaderPending &&
				!(matchesInsertLeader(event, insertLeaderKey) && !event.repeat)
			) {
				return;
			}

			// 2. Leader pending (<Space> or Ctrl+Space): dispatch second step.
			if (leaderPending) {
				// Held key (e.g. holding Space) does not trigger double-tap `<Leader><Space>`.
				if (event.repeat) {
					event.preventDefault();
					event.stopPropagation();
					return;
				}
				if (
					event.key === "Shift" ||
					event.key === "Control" ||
					event.key === "Alt" ||
					event.key === "Meta"
				) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				setLeaderPending(false);
				if (event.key === "Escape") return;
				const second = normalizeLeaderSecondKey(event);
				if (second === undefined) return;
				const entry = resolveLeaderEntry(second, liveLeader.bySecondKey);
				if (entry !== undefined) {
					runDispatchedCommand(entry.commandId, entry.args);
				}
				return;
			}

			// If Pi Roam's native pending step is active (e.g. mod+;), let Pi Roam's dispatcher handle the second key.
			if (document.querySelector("[data-key-pending]") !== null) {
				return;
			}

			const prompt = findComposerPrompt();
			const inOverlay = isInsideOverlay(active);
			const isTerm = active?.closest("[data-terminal-input]") != null;

			// 2-term. Neovim terminal escape (`Ctrl+\ Ctrl+n`): leave terminal to Normal mode on the pane.
			if (isTerm) {
				if (terminalBackslashRef.current) {
					terminalBackslashRef.current = false;
					if (
						event.ctrlKey &&
						!event.metaKey &&
						!event.altKey &&
						event.key.toLowerCase() === "n"
					) {
						event.preventDefault();
						event.stopPropagation();
						leaveTerminalToNormal();
						return;
					}
				}
				if (
					event.ctrlKey &&
					!event.metaKey &&
					!event.altKey &&
					event.key === "\\"
				) {
					event.preventDefault();
					event.stopPropagation();
					terminalBackslashRef.current = true;
					return;
				}
			} else {
				terminalBackslashRef.current = false;
			}

			// 2a. Annotate Note Editor (`[data-annotate-editor]`): Tab / Shift+Tab cycles note kinds (Comment, Replace, Remove, Question).
			const annotateEditor = document.querySelector<HTMLElement>(
				"[data-annotate-editor]",
			);
			if (
				annotateEditor !== null &&
				event.key === "Tab" &&
				!event.ctrlKey &&
				!event.metaKey &&
				!event.altKey
			) {
				if (cycleAnnotateEditorKind(annotateEditor, event.shiftKey ? -1 : 1)) {
					event.preventDefault();
					event.stopPropagation();
					return;
				}
			}

			// 2a-bis. Annotate Selection Bar (`[data-annotate-bar]`): configurable keys (default c/r/d/x/q/?) pick the note kind on the selected text.
			const annotateBar = document.querySelector<HTMLElement>(
				"[data-annotate-bar]",
			);
			if (
				annotateBar !== null &&
				annotateEditor === null &&
				!event.ctrlKey &&
				!event.metaKey &&
				!event.altKey
			) {
				const kind = matchAnnotateComment(event)
					? "comment"
					: matchAnnotateReplace(event)
						? "replace"
						: matchAnnotateRemove(event)
							? "remove"
							: matchAnnotateQuestion(event)
								? "question"
								: mapKeyToAnnotateKind(event.key);
				if (kind !== undefined) {
					const askBtn = annotateBar.querySelector<HTMLElement>(
						`[data-annotate-ask="${kind}"]`,
					);
					if (askBtn !== null) {
						event.preventDefault();
						event.stopPropagation();
						askBtn.click();
						return;
					}
				}
			}

			// 2b. Configured Insert-mode Leader chord (default Ctrl+Space) anywhere (including Composer Insert mode and Terminal) opens Leader / Which-Key.
			if (
				!inOverlay &&
				!event.repeat &&
				matchesInsertLeader(event, insertLeaderKey)
			) {
				event.preventDefault();
				event.stopPropagation();
				clearTranscriptPending();
				setLeaderPending(true);
				return;
			}

			// 2c. Direct pane & tab navigation chords (Ctrl+h/j/k/l and Shift+Left/Right) work from any pane, including Composer & Terminal.
			if (
				!inOverlay &&
				event.ctrlKey &&
				!event.metaKey &&
				!event.altKey &&
				!event.shiftKey &&
				(event.key === "h" ||
					event.key === "j" ||
					event.key === "k" ||
					event.key === "l")
			) {
				const dir: PaneDirection =
					event.key === "h"
						? "left"
						: event.key === "l"
							? "right"
							: event.key === "k"
								? "up"
								: "down";
				if (
					focusPaneInDirection(store.tabs, dir) ||
					runDispatchedCommand(`pi.layout.focus-${dir}`)
				) {
					event.preventDefault();
					event.stopPropagation();
					return;
				}
			}

			if (
				!inOverlay &&
				event.shiftKey &&
				!event.ctrlKey &&
				!event.metaKey &&
				!event.altKey &&
				(event.key === "ArrowLeft" || event.key === "ArrowRight")
			) {
				const delta = event.key === "ArrowLeft" ? -1 : 1;
				if (
					stepSessionTab(store.tabs, delta) ||
					runDispatchedCommand(
						delta < 0 ? "pi.layout.previous-tab" : "pi.layout.next-tab",
					)
				) {
					event.preventDefault();
					event.stopPropagation();
					return;
				}
			}

			// 2d. Overlay, Menu, Combobox, and Agent Request (`[data-transcript-entry="pi.things.request"]` / `[data-request-pane]`) navigation.
			const choiceRoot = activeChoiceContainer(document);
			const inMenu =
				active?.closest('[role="menu"], [role="listbox"]') != null ||
				topmostVisibleOverlay(document)?.matches(
					'[role="menu"], [role="listbox"]',
				) === true;
			const inCombobox = active?.closest('[role="combobox"]') != null;

			if (inOverlay || choiceRoot !== null || inMenu || inCombobox) {
				// Ctrl+j / Ctrl+n and Ctrl+k / Ctrl+p navigate down/up in command menus, comboboxes, dialogs, and request fields.
				if (
					event.ctrlKey &&
					!event.metaKey &&
					!event.altKey &&
					!event.shiftKey &&
					(event.key === "j" ||
						event.key === "n" ||
						event.key === "k" ||
						event.key === "p")
				) {
					const down = event.key === "j" || event.key === "n";
					event.preventDefault();
					event.stopPropagation();
					if (
						inCombobox ||
						inMenu ||
						active?.closest("[data-command-menu]") != null
					) {
						dispatchSyntheticArrow(down ? "ArrowDown" : "ArrowUp");
					} else {
						stepChoiceControl(down ? 1 : -1, document);
					}
					return;
				}

				// If typing inside a field of a request or dialog: `Escape` or `Ctrl+[` steps out onto its frame first.
				if (
					isTypingControl(active) &&
					!inCombobox &&
					active !== prompt &&
					choiceRoot !== null
				) {
					const escapePair = insertEscapePair(insertEscapeKey);
					if (
						escapePair !== null &&
						!event.ctrlKey &&
						!event.metaKey &&
						!event.altKey
					) {
						const [first, second] = escapePair;
						const quick =
							performance.now() - insertEscapeAtRef.current <= INSERT_ESCAPE_MS;
						insertEscapeAtRef.current = 0;
						if (event.key === second && quick) {
							event.preventDefault();
							event.stopPropagation();
							document.execCommand("delete", false);
							focusChoiceControl(active);
							return;
						}
						if (event.key === first && !event.repeat) {
							insertEscapeAtRef.current = performance.now();
						}
					}
					if (event.key === "Escape" || (event.ctrlKey && event.key === "[")) {
						event.preventDefault();
						event.stopPropagation();
						focusChoiceControl(active);
						return;
					}
					return;
				}

				// Plain keys in a non-typing menu (`[role="menu"], [role="listbox"]`).
				if (
					inMenu &&
					!isTypingControl(active) &&
					!event.ctrlKey &&
					!event.metaKey &&
					!event.altKey
				) {
					if (transcriptGPending.current) {
						transcriptGPending.current = false;
						setTranscriptPending("");
						if (event.key === "g") {
							event.preventDefault();
							event.stopPropagation();
							dispatchSyntheticArrow("Home");
							return;
						}
					}
					switch (event.key) {
						case "j":
							event.preventDefault();
							event.stopPropagation();
							dispatchSyntheticArrow("ArrowDown");
							return;
						case "k":
							event.preventDefault();
							event.stopPropagation();
							dispatchSyntheticArrow("ArrowUp");
							return;
						case "l":
							event.preventDefault();
							event.stopPropagation();
							dispatchSyntheticArrow("ArrowRight");
							return;
						case "h":
							event.preventDefault();
							event.stopPropagation();
							dispatchSyntheticArrow("ArrowLeft");
							return;
						case "G":
							event.preventDefault();
							event.stopPropagation();
							dispatchSyntheticArrow("End");
							return;
						case "g":
							event.preventDefault();
							event.stopPropagation();
							transcriptGPending.current = true;
							setTranscriptPending("g");
							return;
					}
				}

				// Navigating choices inside an agent request or a dialog sheet (when not typing in a field).
				if (
					choiceRoot !== null &&
					!isTypingControl(active) &&
					!event.metaKey &&
					!event.altKey
				) {
					if (event.ctrlKey && (event.key === "d" || event.key === "u")) {
						event.preventDefault();
						event.stopPropagation();
						scrollActivePaneByHalfPage(event.key === "u" ? "up" : "down");
						return;
					}
					if (event.key === "Escape" || (event.ctrlKey && event.key === "[")) {
						if (
							requestContaining(active) !== null &&
							topmostVisibleOverlay(document) === undefined
						) {
							event.preventDefault();
							event.stopPropagation();
							focusPaneDom("transcript" as PaneId);
							return;
						}
						return;
					}
					if (event.ctrlKey) return;

					if (transcriptGPending.current) {
						transcriptGPending.current = false;
						setTranscriptPending("");
						if (event.key === "g") {
							event.preventDefault();
							event.stopPropagation();
							stepChoiceControl("first", document);
							return;
						}
						if (event.key === "r") {
							event.preventDefault();
							event.stopPropagation();
							focusNextAgentRequest(document);
							return;
						}
					}

					switch (event.key) {
						case "j":
							event.preventDefault();
							event.stopPropagation();
							stepChoiceControl(1, document);
							return;
						case "k":
							event.preventDefault();
							event.stopPropagation();
							stepChoiceControl(-1, document);
							return;
						case "h":
							event.preventDefault();
							event.stopPropagation();
							stepChoiceControlBeside("left", document);
							return;
						case "l":
							event.preventDefault();
							event.stopPropagation();
							stepChoiceControlBeside("right", document);
							return;
						case "G":
							event.preventDefault();
							event.stopPropagation();
							stepChoiceControl("last", document);
							return;
						case "g":
							event.preventDefault();
							event.stopPropagation();
							transcriptGPending.current = true;
							setTranscriptPending("g");
							return;
						case " ":
							event.preventDefault();
							event.stopPropagation();
							spacePickedRef.current = true;
							pickChoiceControl(document);
							return;
						case "Enter":
							if (
								currentFocusedControl(document) !== null &&
								(isOnFramedField(document) ||
									requestContaining(active) !== null)
							) {
								event.preventDefault();
								event.stopPropagation();
								pressOrSubmitChoiceControl(document);
								return;
							}
							return;
						case "i":
						case "a":
							if (writeInChoiceField(document)) {
								event.preventDefault();
								event.stopPropagation();
								return;
							}
							return;
						case "f": {
							const collected = collectHintTargets(document.body, {
								width: window.innerWidth,
								height: window.innerHeight,
							});
							if (collected.length > 0) {
								event.preventDefault();
								event.stopPropagation();
								setHintInput("");
								setHints(collected);
							}
							return;
						}
					}
				}
			}

			// 3. Inside the Composer prompt: run Vim state machine (plus optional quick `jk`/`kj`/`jj` insert escape).
			if (
				prompt !== null &&
				active !== null &&
				(active === prompt || prompt.contains(active))
			) {
				if (prompt.hasAttribute("data-popup-open")) {
					return;
				}
				if (
					store.vimState.mode === "insert" &&
					!event.ctrlKey &&
					!event.metaKey &&
					!event.altKey
				) {
					const escapePair = insertEscapePair(insertEscapeKey);
					if (escapePair !== null) {
						const [first, second] = escapePair;
						const quick =
							performance.now() - insertEscapeAtRef.current <= INSERT_ESCAPE_MS;
						insertEscapeAtRef.current = 0;
						if (event.key === second && quick) {
							event.preventDefault();
							event.stopPropagation();
							document.execCommand("delete", false);
							const afterDelete = readDomBuffer(prompt);
							const nextCursor = Math.max(0, afterDelete.cursor);
							setVimState({
								...store.vimState,
								mode: "normal",
								pendingOp: "",
								pendingCount: "",
								anchor: null,
							});
							applyDomCursor(prompt, nextCursor);
							return;
						}
						if (event.key === first && !event.repeat) {
							insertEscapeAtRef.current = performance.now();
						}
					}
				}

				const buffer = readDomBuffer(prompt);
				const stepped = stepVim(
					store.vimState,
					buffer,
					{
						key: event.key,
						ctrlKey: event.ctrlKey,
						metaKey: event.metaKey,
						altKey: event.altKey,
						shiftKey: event.shiftKey,
					},
					leaderEventKey(leaderKey),
				);
				if (!stepped.handled) return;

				event.preventDefault();
				event.stopPropagation();
				setVimState(stepped.state);

				switch (stepped.effect.kind) {
					case "cursor":
						applyDomCursor(
							prompt,
							stepped.effect.cursor,
							stepped.effect.selection,
						);
						break;
					case "edit":
						applyDomEdit(
							prompt,
							stepped.effect.replaceRange,
							stepped.effect.insertText,
							stepped.effect.cursor,
						);
						break;
					case "leader":
						if (!event.repeat) {
							setLeaderPending(true);
						}
						break;
					case "scroll-transcript":
						scrollActivePaneByHalfPage(stepped.effect.direction);
						break;
					case "switch-tab":
						runDispatchedCommand(
							stepped.effect.direction === "prev"
								? "pi.layout.previous-tab"
								: "pi.layout.next-tab",
						);
						break;
					case "focus-request":
						prompt.blur();
						if (!focusNextAgentRequest(document)) {
							showToast(t("noOpenRequests"));
						}
						break;
					case "blur-to-transcript":
						prompt.blur();
						focusPaneDom("transcript" as PaneId);
						break;
					case "none":
						break;
				}
				return;
			}

			// 4. Outside any text field: Normal mode keys (<Space>, counts, j/k, Ctrl+d/u, gg/G, gt/gT, gr, { / }, H/L, rail & file-tree keys).
			if (isTextField(active) || inOverlay) return;
			if (event.metaKey || event.altKey) return;

			if (matchScrollHalfDown(event)) {
				event.preventDefault();
				clearTranscriptPending();
				scrollActivePaneByHalfPage("down");
				return;
			}
			if (matchScrollHalfUp(event)) {
				event.preventDefault();
				clearTranscriptPending();
				scrollActivePaneByHalfPage("up");
				return;
			}

			if (event.ctrlKey) return;

			if (event.key === "Escape") {
				if (transcriptGPending.current || transcriptCountRef.current !== "") {
					event.preventDefault();
					clearTranscriptPending();
				}
				return;
			}

			if (
				event.key === leaderEventKey(leaderKey) &&
				!event.shiftKey &&
				transcriptCountRef.current === "" &&
				!transcriptGPending.current
			) {
				event.preventDefault();
				event.stopPropagation();
				if (!event.repeat) {
					setLeaderPending(true);
				}
				return;
			}

			// 4a. When Annotate Pinpoint (`[data-annotate-pinpoint="on"]`) is active:
			// - Yield j, k, ArrowDown, ArrowUp, Enter, Escape to Annotate's document-level Pinpoint listener.
			// - Support configurable Annotate kind keys (default c / r / d / x / q / ?) to open the note editor on the framed block.
			// - Support TogglePinpoint key (default m) to toggle Pinpoint off.
			if (isAnnotatePinpointActive()) {
				if (matchTogglePinpoint(event)) {
					event.preventDefault();
					event.stopPropagation();
					toggleAnnotatePinpoint();
					return;
				}
				const kind = matchAnnotateComment(event)
					? "comment"
					: matchAnnotateReplace(event)
						? "replace"
						: matchAnnotateRemove(event)
							? "remove"
							: matchAnnotateQuestion(event)
								? "question"
								: mapKeyToAnnotateKind(event.key);
				if (kind !== undefined) {
					if (triggerPinpointWithKind(kind)) {
						event.preventDefault();
						event.stopPropagation();
						return;
					}
				}
				if (
					event.key === "j" ||
					event.key === "k" ||
					event.key === "ArrowDown" ||
					event.key === "ArrowUp" ||
					event.key === "Enter" ||
					event.key === "Escape"
				) {
					return;
				}
			}

			// 4b. Sidebar (`[data-coding-sidebar]`) & File Tree (`[data-files-rows]`) keyboard navigation.
			const inSidebar = active?.closest("[data-coding-sidebar]") != null;
			const inFileTree = active?.closest("[data-files-rows]") != null;

			if (inSidebar || inFileTree) {
				if (!transcriptGPending.current) {
					const nextCount = accumulateCount(
						transcriptCountRef.current,
						event.key,
					);
					if (nextCount !== undefined) {
						event.preventDefault();
						transcriptCountRef.current = nextCount;
						setTranscriptPending(nextCount);
						return;
					}
				}
				const n = resolveCount(transcriptCountRef.current);

				if (transcriptGPending.current) {
					clearTranscriptPending();
					if (event.key === "g") {
						event.preventDefault();
						if (inSidebar) stepSidebarRow("first");
						else dispatchSyntheticArrow("Home");
						return;
					}
				}

				// `dd` on a sidebar row: archive it (through the row's own menu, so only where the rail offers Archive).
				if (
					inSidebar &&
					event.key === "d" &&
					!event.ctrlKey &&
					!event.metaKey &&
					!event.altKey
				) {
					event.preventDefault();
					clearTranscriptPending();
					if (!sidebarDPending.current) {
						sidebarDPending.current = true;
						setTranscriptPending("d");
						return;
					}
					sidebarDPending.current = false;
					const row = focusedSidebarRow(active);
					if (row === null) return;
					const next = neighbourSidebarRow(row);
					void archiveSidebarRow(row).then((result) => {
						if (result === "not-allowed") showToast(t("cannotArchive"));
						else if (result === "archived") next?.focus();
					});
					return;
				}
				sidebarDPending.current = false;

				switch (event.key) {
					case "j":
						event.preventDefault();
						clearTranscriptPending();
						if (inSidebar) stepSidebarRow(n);
						else
							for (let i = 0; i < n; i++) dispatchSyntheticArrow("ArrowDown");
						return;
					case "k":
						event.preventDefault();
						clearTranscriptPending();
						if (inSidebar) stepSidebarRow(-n);
						else for (let i = 0; i < n; i++) dispatchSyntheticArrow("ArrowUp");
						return;
					case "G":
						event.preventDefault();
						clearTranscriptPending();
						if (inSidebar) stepSidebarRow("last");
						else dispatchSyntheticArrow("End");
						return;
					case "g":
						event.preventDefault();
						transcriptGPending.current = true;
						setTranscriptPending(`${transcriptCountRef.current}g`);
						return;
					case "l":
						event.preventDefault();
						clearTranscriptPending();
						if (inFileTree) dispatchSyntheticArrow("ArrowRight");
						else if (active instanceof HTMLElement) active.click();
						return;
					case "h":
						if (inFileTree) {
							event.preventDefault();
							clearTranscriptPending();
							dispatchSyntheticArrow("ArrowLeft");
							return;
						}
						break;
					case "o":
					case "Enter":
						if (active instanceof HTMLElement) {
							event.preventDefault();
							clearTranscriptPending();
							active.click();
							return;
						}
						break;
				}
			}

			// 4c. Count prefixes in transcript/pane Normal mode (e.g. `5j`, `3k`, `2}`).
			if (!transcriptGPending.current) {
				const nextCount = accumulateCount(
					transcriptCountRef.current,
					event.key,
				);
				if (nextCount !== undefined) {
					event.preventDefault();
					transcriptCountRef.current = nextCount;
					setTranscriptPending(nextCount);
					return;
				}
			}

			const n = resolveCount(transcriptCountRef.current);

			if (transcriptGPending.current) {
				clearTranscriptPending();
				if (event.key === "g") {
					event.preventDefault();
					scrollActivePaneToEdge("top");
					return;
				}
				if (event.key === "t") {
					event.preventDefault();
					runDispatchedCommand("pi.layout.next-tab");
					return;
				}
				if (event.key === "T") {
					event.preventDefault();
					runDispatchedCommand("pi.layout.previous-tab");
					return;
				}
				if (event.key === "r") {
					event.preventDefault();
					if (!focusNextAgentRequest(document)) {
						showToast(t("noOpenRequests"));
					}
					return;
				}
			}

			if (matchScrollDown(event)) {
				event.preventDefault();
				clearTranscriptPending();
				scrollActivePaneLines(n);
				return;
			}
			if (matchScrollUp(event)) {
				event.preventDefault();
				clearTranscriptPending();
				scrollActivePaneLines(-n);
				return;
			}
			if (matchScrollBottom(event)) {
				event.preventDefault();
				clearTranscriptPending();
				scrollActivePaneToEdge("bottom");
				return;
			}
			if (matchPrevMessage(event)) {
				event.preventDefault();
				clearTranscriptPending();
				stepConversationMessage(-n);
				return;
			}
			if (matchNextMessage(event)) {
				event.preventDefault();
				clearTranscriptPending();
				stepConversationMessage(n);
				return;
			}
			if (matchTogglePinpoint(event)) {
				clearTranscriptPending();
				if (toggleAnnotatePinpoint()) {
					event.preventDefault();
					event.stopPropagation();
					return;
				}
			}

			switch (event.key) {
				case "g":
					event.preventDefault();
					transcriptGPending.current = true;
					setTranscriptPending(`${transcriptCountRef.current}g`);
					break;
				case "H":
					event.preventDefault();
					clearTranscriptPending();
					runDispatchedCommand("pi.layout.previous-tab");
					break;
				case "L":
					event.preventDefault();
					clearTranscriptPending();
					runDispatchedCommand("pi.layout.next-tab");
					break;
				default:
					if (transcriptCountRef.current !== "") {
						clearTranscriptPending();
					}
					break;
			}
		};

		const onKeyUp = (event: KeyboardEvent) => {
			if (event.key === " " && spacePickedRef.current) {
				spacePickedRef.current = false;
				event.preventDefault();
				event.stopPropagation();
			}
		};

		const onFocusIn = (event: FocusEvent) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			setInTerminal(target.closest("[data-terminal-input]") !== null);
			if (target.closest("[data-pane-kept]") !== null) return;
			const paneBody = target.closest<HTMLElement>(
				"[data-pane-body][data-pane]",
			);
			const domPane = paneBody?.dataset.pane as PaneId | undefined;
			if (domPane !== undefined && isTextField(target)) {
				if (store.tabs !== undefined && store.tabs.shown !== domPane) {
					store.tabs.show(domPane);
				}
			}
			const prompt = findComposerPrompt();
			if (prompt !== null && (target === prompt || prompt.contains(target))) {
				if (store.vimState.mode !== "insert") {
					setVimState({
						...store.vimState,
						mode: "insert",
						pendingOp: "",
						pendingCount: "",
						anchor: null,
					});
				}
			} else if (prompt !== null && store.vimState.mode !== "normal") {
				setVimState({
					...store.vimState,
					mode: "normal",
					pendingOp: "",
					pendingCount: "",
					anchor: null,
				});
			}
		};

		const onPointerDown = (event: PointerEvent) => {
			setLeaderPending(false);
			clearTranscriptPending();
			const target = event.target;
			if (!(target instanceof Element)) return;
			const prompt = findComposerPrompt();
			if (prompt === null) return;
			if (target === prompt || prompt.contains(target)) {
				if (store.vimState.mode !== "insert") {
					setVimState({
						...store.vimState,
						mode: "insert",
						pendingOp: "",
						pendingCount: "",
						anchor: null,
					});
				}
				return;
			}
			const field = target.closest("[data-composer-field]");
			if (
				field !== null &&
				field.contains(prompt) &&
				target.closest(
					'button, a, input, [role="button"], [role="menuitem"]',
				) === null
			) {
				if (store.vimState.mode !== "insert") {
					setVimState({
						...store.vimState,
						mode: "insert",
						pendingOp: "",
						pendingCount: "",
						anchor: null,
					});
				}
				if (
					document.activeElement !== prompt &&
					!prompt.contains(document.activeElement)
				) {
					requestAnimationFrame(() => {
						prompt.focus();
					});
				}
			}
		};

		const onTabClick = (event: MouseEvent) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			const tabEl = target.closest<HTMLElement>("[data-pane-tab]");
			if (tabEl !== null && target.closest("[data-pane-close]") === null) {
				const paneId = tabEl.dataset.paneTab as PaneId | undefined;
				if (paneId !== undefined) {
					focusPaneDom(paneId);
				}
			}
		};

		window.addEventListener("keydown", onKeyDown, true);
		window.addEventListener("keyup", onKeyUp, true);
		window.addEventListener("pointerdown", onPointerDown, true);
		window.addEventListener("focusin", onFocusIn, true);
		window.addEventListener("click", onTabClick, true);
		return () => {
			window.removeEventListener("keydown", onKeyDown, true);
			window.removeEventListener("keyup", onKeyUp, true);
			window.removeEventListener("pointerdown", onPointerDown, true);
			window.removeEventListener("focusin", onFocusIn, true);
			window.removeEventListener("click", onTabClick, true);
		};
	}, [
		hints,
		hintInput,
		insertEscapeKey,
		insertLeaderKey,
		leaderKey,
		leaderPending,
		liveLeader.bySecondKey,
		matchAnnotateComment,
		matchAnnotateQuestion,
		matchAnnotateRemove,
		matchAnnotateReplace,
		matchNextMessage,
		matchPrevMessage,
		matchScrollBottom,
		matchScrollDown,
		matchScrollHalfDown,
		matchScrollHalfUp,
		matchScrollUp,
		matchTogglePinpoint,
		runDispatchedCommand,
		t,
	]);

	const sections = useMemo(
		() => groupWhichKeyEntries(liveLeader.visible),
		[liveLeader.visible],
	);
	const showWhichKey = leaderPending || nativePending;
	const showCornerBadge = composersCount === 0 || inTerminal;
	const leaderHeaderHint =
		insertLeaderKey === "none"
			? leaderDisplayLabel(leaderKey)
			: `${leaderDisplayLabel(leaderKey)} / ${insertLeaderDisplayLabel(insertLeaderKey)}`;

	return (
		<>
			{showCornerBadge && !showWhichKey
				? createPortal(
						<div className="pi-vim-corner" data-vim-corner="">
							<ModeBadgePill />
						</div>,
						document.body,
					)
				: null}
			{showWhichKey
				? createPortal(
						<aside
							aria-label={t("whichKeyTitle")}
							className="pi-vim-which-key"
							data-vim-which-key=""
						>
							<div className="pi-vim-which-key-header">
								<span>
									{t("whichKeyTitle")} ({leaderHeaderHint})
								</span>
								<span className="pi-vim-which-key-hint">ESC to cancel</span>
							</div>
							<div className="pi-vim-which-key-grid">
								{sections.map((section) => (
									<div key={section.group}>
										<div className="pi-vim-which-key-group-title">
											{section.title}
										</div>
										{section.entries.map((entry) => (
											<div className="pi-vim-which-key-row" key={entry.key}>
												<kbd className="pi-vim-which-key-cap">
													{entry.displayKey}
												</kbd>
												<span className="pi-vim-which-key-label">
													{entry.label}
												</span>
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
												<span className="pi-vim-hint-matched">
													{hint.label.slice(0, hintInput.length)}
												</span>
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
	return document.querySelector<HTMLElement>(
		'[role="textbox"][contenteditable="true"]',
	);
}

function dispatchSyntheticArrow(
	key: "ArrowDown" | "ArrowUp" | "ArrowLeft" | "ArrowRight" | "Home" | "End",
): void {
	document.activeElement?.dispatchEvent(
		new KeyboardEvent("keydown", {
			key,
			code: key,
			bubbles: true,
			cancelable: true,
			composed: true,
		}),
	);
}

/** The sidebar row after `row` (before it, at the end), to keep the focus in the sidebar once `row` is archived. */
function neighbourSidebarRow(row: HTMLElement): HTMLElement | null {
	const rows = visibleSidebarRows();
	const at = rows.indexOf(row);
	if (at === -1) return null;
	return rows[at + 1] ?? rows[at - 1] ?? null;
}

function visibleSidebarRows(): HTMLElement[] {
	return Array.from(
		document.querySelectorAll<HTMLElement>(
			"[data-coding-sidebar] :is(a[data-coding-row], a[data-coding-thing])",
		),
	).filter((el) => {
		const rect = el.getBoundingClientRect();
		return rect.width > 0 && rect.height > 0;
	});
}

function stepSidebarRow(delta: number | "first" | "last"): boolean {
	const rows = Array.from(
		document.querySelectorAll<HTMLElement>(
			"[data-coding-sidebar] :is(a[data-coding-row], a[data-coding-thing])",
		),
	).filter((el) => {
		const rect = el.getBoundingClientRect();
		return rect.width > 0 && rect.height > 0;
	});
	if (rows.length === 0) return false;
	const active = document.activeElement;
	const at = rows.findIndex((row) => row.contains(active));
	const nextIndex =
		delta === "first"
			? 0
			: delta === "last"
				? rows.length - 1
				: Math.max(0, Math.min(rows.length - 1, (at === -1 ? 0 : at) + delta));
	rows[nextIndex]?.focus();
	return true;
}

function leaveTerminalToNormal(): void {
	const active = document.activeElement;
	const paneBody = active?.closest<HTMLElement>("[data-pane-body]");
	if (active instanceof HTMLElement) {
		active.blur();
	}
	if (paneBody !== null && paneBody !== undefined) {
		if (!paneBody.hasAttribute("tabindex")) paneBody.tabIndex = -1;
		paneBody.focus({ preventScroll: true });
	}
	setInTerminal(false);
	if (store.vimState.mode !== "normal") {
		setVimState({
			...store.vimState,
			mode: "normal",
			pendingOp: "",
			pendingCount: "",
			anchor: null,
		});
	}
}

function stepConversationMessage(delta: number): void {
	const container = findActiveScrollContainer();
	const root = container ?? document;
	const messagesList = Array.from(
		root.querySelectorAll<HTMLElement>("[data-row-key]"),
	).filter((el) => {
		const rect = el.getBoundingClientRect();
		return rect.width > 0 && rect.height > 0;
	});
	if (messagesList.length === 0) return;

	const viewTop = container?.getBoundingClientRect().top ?? 0;
	const threshold = viewTop + 32;
	let currentIndex = 0;
	for (let i = 0; i < messagesList.length; i++) {
		const rect = messagesList[i]!.getBoundingClientRect();
		if (rect.top <= threshold) {
			currentIndex = i;
		} else {
			break;
		}
	}
	const targetIndex = Math.max(
		0,
		Math.min(messagesList.length - 1, currentIndex + delta),
	);
	messagesList[targetIndex]?.scrollIntoView({
		block: "start",
		behavior: "smooth",
	});
}

type AnnotateNoteKind = "comment" | "replace" | "remove" | "question";
const ANNOTATE_NOTE_KINDS: readonly AnnotateNoteKind[] = [
	"comment",
	"replace",
	"remove",
	"question",
];

export function mapKeyToAnnotateKind(
	key: string,
): AnnotateNoteKind | undefined {
	switch (key) {
		case "c":
			return "comment";
		case "r":
			return "replace";
		case "d":
		case "x":
			return "remove";
		case "q":
		case "?":
			return "question";
		default:
			return undefined;
	}
}

function isAnnotatePinpointActive(): boolean {
	return (
		document.querySelector('[data-annotate-pinpoint="on"]') !== null ||
		document.querySelector("[data-annotate-target]") !== null
	);
}

function toggleAnnotatePinpoint(): boolean {
	const btn = document.querySelector<HTMLElement>("[data-annotate-pinpoint]");
	if (btn === null) return false;
	const wasActive = btn.dataset.annotatePinpoint === "on";
	const prompt = findComposerPrompt();
	if (
		prompt !== null &&
		document.activeElement !== null &&
		(document.activeElement === prompt ||
			prompt.contains(document.activeElement))
	) {
		prompt.blur();
	}
	if (store.vimState.mode !== "normal") {
		setVimState({
			...store.vimState,
			mode: "normal",
			pendingOp: "",
			pendingCount: "",
			anchor: null,
		});
	}
	btn.click();
	if (!wasActive) {
		requestAnimationFrame(() => {
			if (document.querySelector("[data-annotate-target]") === null) {
				document.dispatchEvent(
					new KeyboardEvent("keydown", {
						key: "j",
						bubbles: true,
						cancelable: true,
					}),
				);
			}
		});
	}
	return true;
}

function openAnnotateReview(): boolean {
	const btn = document.querySelector<HTMLElement>("[data-annotate-notes]");
	if (btn === null) return false;
	if (store.vimState.mode !== "normal") {
		setVimState({
			...store.vimState,
			mode: "normal",
			pendingOp: "",
			pendingCount: "",
			anchor: null,
		});
	}
	btn.click();
	return true;
}

function triggerAnnotateKindAction(kind: AnnotateNoteKind): boolean {
	const bar = document.querySelector<HTMLElement>("[data-annotate-bar]");
	if (bar !== null) {
		const askBtn = bar.querySelector<HTMLElement>(
			`[data-annotate-ask="${kind}"]`,
		);
		if (askBtn !== null) {
			askBtn.click();
			return true;
		}
	}
	if (isAnnotatePinpointActive()) {
		return triggerPinpointWithKind(kind);
	}
	return false;
}

function openVimKeybindingsSettings(): void {
	openModalRoute(
		MeModalRoute,
		meRoute.format({ kind: "section", name: "keys" }),
	);
	requestAnimationFrame(() => {
		const input = document.querySelector<HTMLInputElement>(
			'[data-keys-search] input, [data-keys-editor] input[type="search"], [data-keys-editor] input',
		);
		if (input !== null) {
			const setter = Object.getOwnPropertyDescriptor(
				HTMLInputElement.prototype,
				"value",
			)?.set;
			setter?.call(input, "Vim");
			input.dispatchEvent(new Event("input", { bubbles: true }));
			input.focus();
		}
	});
}

function triggerPinpointWithKind(kind: AnnotateNoteKind): boolean {
	if (document.querySelector("[data-annotate-target]") === null) {
		document.dispatchEvent(
			new KeyboardEvent("keydown", {
				key: "j",
				bubbles: true,
				cancelable: true,
			}),
		);
	}
	document.dispatchEvent(
		new KeyboardEvent("keydown", {
			key: "Enter",
			bubbles: true,
			cancelable: true,
		}),
	);
	requestAnimationFrame(() => {
		const editor = document.querySelector<HTMLElement>(
			"[data-annotate-editor]",
		);
		if (editor === null) return;
		const item = editor.querySelector<HTMLElement>(
			`[data-annotate-kind="${kind}"]`,
		);
		item?.click();
		const textarea = editor.querySelector<HTMLTextAreaElement>("textarea");
		textarea?.focus();
	});
	return true;
}

export function isAnnotateItemActive(el: {
	getAttribute(name: string): string | null;
	hasAttribute(name: string): boolean;
}): boolean {
	return (
		el.getAttribute("aria-pressed") === "true" ||
		el.getAttribute("aria-checked") === "true" ||
		el.getAttribute("aria-selected") === "true" ||
		el.hasAttribute("data-pressed") ||
		el.hasAttribute("data-checked") ||
		el.hasAttribute("data-active") ||
		el.getAttribute("data-state") === "checked" ||
		el.getAttribute("data-state") === "on"
	);
}

function cycleAnnotateEditorKind(editor: HTMLElement, delta: -1 | 1): boolean {
	const items = ANNOTATE_NOTE_KINDS.map((kind) =>
		editor.querySelector<HTMLElement>(`[data-annotate-kind="${kind}"]`),
	).filter((el): el is HTMLElement => el !== null);
	if (items.length === 0) return false;
	const activeIdx = items.findIndex((el) => isAnnotateItemActive(el));
	const current = activeIdx === -1 ? 0 : activeIdx;
	const next = (current + delta + items.length) % items.length;
	const target = items[next];
	if (target === undefined) return false;
	target.click();
	requestAnimationFrame(() => {
		const textarea = editor.querySelector<HTMLTextAreaElement>("textarea");
		textarea?.focus();
	});
	return true;
}

function isInsideOverlay(element: Element | null): boolean {
	if (element === null) return false;
	return (
		element.closest(
			'[data-command-scope="overlay"], [data-command-menu], [role="dialog"], [role="menu"], [role="listbox"]',
		) !== null
	);
}

function getEffectiveFocusedPane(
	tabs: SessionTabs | undefined,
): PaneId | undefined {
	const active = document.activeElement;
	if (
		active instanceof Element &&
		active.closest("[data-pane-kept]") === null
	) {
		const paneBody = active.closest<HTMLElement>("[data-pane-body][data-pane]");
		const domPane = paneBody?.dataset.pane as PaneId | undefined;
		if (domPane !== undefined) return domPane;
		const tabEl = active.closest<HTMLElement>("[data-pane-tab]");
		const tabPane = tabEl?.dataset.paneTab as PaneId | undefined;
		if (tabPane !== undefined) return tabPane;
	}
	return tabs?.shown;
}

function focusPaneDom(targetPane: PaneId): void {
	const attempt = (): boolean => {
		const tabEl = document.querySelector<HTMLElement>(
			`[data-pane-tab="${CSS.escape(targetPane)}"]`,
		);
		tabEl?.scrollIntoView({ block: "nearest", inline: "nearest" });

		const body = document.querySelector<HTMLElement>(
			`[data-pane-body][data-pane="${CSS.escape(targetPane)}"]`,
		);
		if (body === null) return false;

		const termInput = body.querySelector<HTMLElement>(
			"[data-terminal-input]:not([readonly])",
		);
		if (termInput !== null) {
			termInput.focus({ preventScroll: true });
			return document.activeElement === termInput;
		}

		body.focus({ preventScroll: true });
		return document.activeElement === body;
	};

	if (attempt()) return;
	let framesLeft = 4;
	const tick = () => {
		if (attempt() || --framesLeft <= 0) return;
		requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
}

function focusSessionPane(
	tabs: SessionTabs | undefined,
	targetPane: PaneId,
): boolean {
	const active = document.activeElement;
	if (active instanceof HTMLElement && active !== document.body) {
		const currentBody = active.closest<HTMLElement>(
			"[data-pane-body][data-pane]",
		);
		if (
			currentBody?.dataset.pane !== targetPane ||
			active.closest("[data-pane-tab]") !== null
		) {
			active.blur();
		}
	}
	if (store.vimState.mode !== "normal") {
		setVimState({
			...store.vimState,
			mode: "normal",
			pendingOp: "",
			pendingCount: "",
			anchor: null,
		});
	}
	tabs?.show(targetPane);
	focusPaneDom(targetPane);
	return true;
}

function stepSessionTab(tabs: SessionTabs | undefined, delta: -1 | 1): boolean {
	if (tabs === undefined) return false;
	const currentPane = getEffectiveFocusedPane(tabs);
	const nextPane = resolveNextTabPane(tabs, currentPane, delta);
	if (nextPane === undefined) return false;
	return focusSessionPane(tabs, nextPane);
}

function goToSessionTab(
	tabs: SessionTabs | undefined,
	index1Based: number,
): boolean {
	if (tabs === undefined) return false;
	const targetPane = resolveNthTabPane(tabs, index1Based);
	if (targetPane === undefined) return false;
	return focusSessionPane(tabs, targetPane);
}

function collectVisiblePaneBoxes(): PaneBox[] {
	const elements = Array.from(
		document.querySelectorAll<HTMLElement>("[data-pane-body][data-pane]"),
	);
	const boxes: PaneBox[] = [];
	for (const el of elements) {
		const pane = el.dataset.pane as PaneId | undefined;
		if (!pane) continue;
		const rect = el.getBoundingClientRect();
		if (rect.width <= 4 || rect.height <= 4) continue;
		boxes.push({
			pane,
			left: rect.left,
			top: rect.top,
			right: rect.right,
			bottom: rect.bottom,
		});
	}
	return boxes;
}

function focusPaneInDirection(
	tabs: SessionTabs | undefined,
	direction: PaneDirection,
): boolean {
	const boxes = collectVisiblePaneBoxes();
	const currentPane = getEffectiveFocusedPane(tabs);
	if (boxes.length <= 1) {
		if (
			(direction === "left" || direction === "right") &&
			tabs !== undefined &&
			tabs.views.length > 1
		) {
			return stepSessionTab(tabs, direction === "left" ? -1 : 1);
		}
		return false;
	}
	const neighbour = chooseNeighbourPane(boxes, currentPane, direction);
	if (neighbour === undefined) return false;
	return focusSessionPane(tabs, neighbour);
}

function runToggleSidePart(tabs: SessionTabs, part: string): void {
	const outcome = toggleSidePart(tabs, part);
	if (outcome === "opened") {
		const paneId = `side:${part}` as PaneId;
		if (store.vimState.mode !== "normal") {
			setVimState({
				...store.vimState,
				mode: "normal",
				pendingOp: "",
				pendingCount: "",
				anchor: null,
			});
		}
		focusPaneDom(paneId);
	} else {
		requestAnimationFrame(() => {
			const nextShown = store.tabs?.shown ?? ("transcript" as PaneId);
			focusPaneDom(nextShown);
		});
	}
}

function isScrollableElement(el: HTMLElement): boolean {
	if (el.scrollHeight <= el.clientHeight + 4) return false;
	const overflowY = window.getComputedStyle(el).overflowY;
	return (
		overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay"
	);
}

function findScrollContainerIn(root: HTMLElement): HTMLElement | null {
	const selectable = root.querySelector<HTMLElement>("[data-selectable]");
	if (selectable !== null) {
		let node: HTMLElement | null = selectable;
		while (node !== null && node !== root.parentElement) {
			if (node.scrollHeight > node.clientHeight + 4) return node;
			node = node.parentElement;
		}
	}
	let best: HTMLElement | null = null;
	let bestArea = 0;
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
	let current: Node | null = walker.currentNode;
	while (current !== null) {
		if (current instanceof HTMLElement && isScrollableElement(current)) {
			const area = current.clientWidth * current.clientHeight;
			if (area > bestArea) {
				best = current;
				bestArea = area;
			}
		}
		current = walker.nextNode();
	}
	if (best !== null) return best;
	return root.scrollHeight > root.clientHeight + 4 ? root : null;
}

function findActiveScrollContainer(): HTMLElement | null {
	const overlay = topmostVisibleOverlay(document);
	if (overlay !== undefined) {
		const inOverlay = findScrollContainerIn(overlay);
		if (inOverlay !== null) return inOverlay;
	}
	const currentPane = getEffectiveFocusedPane(store.tabs);
	if (currentPane !== undefined) {
		const body = document.querySelector<HTMLElement>(
			`[data-pane-body][data-pane="${CSS.escape(currentPane)}"]`,
		);
		if (body !== null) {
			const inBody = findScrollContainerIn(body);
			if (inBody !== null) return inBody;
		}
	}
	const selectable = document.querySelector<HTMLElement>("[data-selectable]");
	if (selectable !== null) {
		let node: HTMLElement | null = selectable;
		while (node !== null) {
			if (node.scrollHeight > node.clientHeight + 8) return node;
			node = node.parentElement;
		}
	}
	return document.querySelector<HTMLElement>(
		'[data-coding-area] [style*="overflow"]',
	);
}

function scrollActivePaneByHalfPage(direction: "up" | "down"): void {
	const container = findActiveScrollContainer();
	if (container === null) return;
	const delta = Math.max(120, Math.round(container.clientHeight * 0.5));
	container.scrollBy({
		top: direction === "up" ? -delta : delta,
		behavior: "smooth",
	});
}

function scrollActivePaneLines(lines: number): void {
	const container = findActiveScrollContainer();
	if (container === null) return;
	container.scrollBy({ top: lines * 72, behavior: "smooth" });
}

function scrollActivePaneToEdge(edge: "top" | "bottom"): void {
	const container = findActiveScrollContainer();
	if (container === null) return;
	container.scrollTo({
		top: edge === "top" ? 0 : container.scrollHeight,
		behavior: "smooth",
	});
}

function findLatestCodeText(): string | null {
	const blocks = Array.from(
		document.querySelectorAll<HTMLElement>("pre code, pre"),
	);
	const last = blocks.at(-1);
	return last?.textContent?.trim() ? last.textContent : null;
}

function findLatestAnswerText(): string | null {
	const regions = Array.from(
		document.querySelectorAll<HTMLElement>("[data-selectable]"),
	);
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

function resolveDomPoint(
	prompt: HTMLElement,
	targetOffset: number,
): { node: Node; offset: number } {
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

function applyDomCursor(
	prompt: HTMLElement,
	cursor: number,
	selection?: readonly [number, number],
): void {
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
const INBOX_REVISION = ["revision"] as const;

function useWaitingWorkspaces(): ReadonlySet<string> {
	const hold = useHeld(RequestInbox, {}, INBOX_REVISION);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const revision = held?.data.revision;
	const [waiting, setWaiting] = useState<ReadonlySet<string>>(() => new Set());

	// biome-ignore lint/correctness/useExhaustiveDependencies: revision triggers re-read of actionable inbox requests.
	useEffect(() => {
		if (held === undefined) return;
		let active = true;
		void held.plain.actionablePage({ limit: 100 }, BACKGROUND_CONTEXT).then(
			(page) => {
				if (!active) return;
				setWaiting(new Set(page.rows.map((row) => row.workspace)));
			},
			() => {},
		);
		return () => {
			active = false;
		};
	}, [held, revision]);

	return waiting;
}

function statusIconOf(status: SessionStatusKind, hasParent: boolean) {
	switch (status) {
		case "waiting":
			return HowToVoteIcon;
		case "failed":
			return ErrorIcon;
		case "working":
			return BoltIcon;
		case "idle":
			return hasParent ? ForumIcon : ChatBubbleIcon;
	}
}

function AllSessionsSwitchPage() {
	const places = useHeld(RolePlaces, ALL_SESSION_PLACES, ROLE_PLACES_LIST);
	const waitingWorkspaces = useWaitingWorkspaces();
	const query = useCommandMenuQuery();
	const links = useLinks();
	const errorText = useErrorText();

	if (places.kind === "loading" || places.kind === "unavailable") return null;
	if (places.kind === "failed") {
		return (
			<CommandGroup
				title={messages.message("errorText", errorText(places.error))}
			>
				{null}
			</CommandGroup>
		);
	}

	const trimmed = query.trim();
	const ranked = places.held.data.list.rows
		.filter((row) => row.name !== "")
		.map((row) => {
			const status = resolveSessionStatus(
				row.workspace,
				row.activity?.attention,
				waitingWorkspaces,
			);
			const priority = sessionStatusPriority(status);
			const badge = sessionStatusBadge(status);
			const placeHint =
				row.path.length > 2
					? row.path
							.slice(1, -1)
							.map((part) => part.name)
							.join(" / ")
					: undefined;
			const hintParts = [badge, placeHint].filter(
				(part): part is string => part !== undefined && part !== "",
			);
			const hint = hintParts.length === 0 ? undefined : hintParts.join(" · ");
			const titleScore = rankLabel(trimmed, row.name);
			const hintScore = hint === undefined ? 0 : rankLabel(trimmed, hint);
			const combinedScore =
				trimmed === ""
					? 1
					: Math.max(
							titleScore,
							hintScore,
							rankLabel(trimmed, `${hint ?? ""} ${row.name}`),
						);
			return {
				row,
				status,
				priority,
				hint,
				hasParent: placeHint !== undefined,
				score: combinedScore,
				touchedAt: row.activity?.touchedAt ?? NO_TIME,
			};
		})
		.filter(({ score }) => score > 0)
		.sort(
			(a, b) =>
				a.priority - b.priority ||
				b.score - a.score ||
				b.touchedAt - a.touchedAt,
		);

	const waitingItems = ranked.filter((item) => item.status === "waiting");
	const activeItems = ranked.filter(
		(item) => item.status === "working" || item.status === "failed",
	);
	const idleItems = ranked.filter((item) => item.status === "idle");

	return (
		<>
			{waitingItems.length > 0 ? (
				<CommandGroup title={messages.message("waitingSessionsGroup")}>
					{waitingItems.map(({ row, hint, status, hasParent }) => (
						<CommandItem
							hint={hint}
							icon={statusIconOf(status, hasParent)}
							key={row.workspace}
							onPick={() =>
								links.open({ kind: "workspace", workspace: row.workspace })
							}
							title={row.name}
						/>
					))}
				</CommandGroup>
			) : null}
			{activeItems.length > 0 ? (
				<CommandGroup title={messages.message("workingSessionsGroup")}>
					{activeItems.map(({ row, hint, status, hasParent }) => (
						<CommandItem
							hint={hint}
							icon={statusIconOf(status, hasParent)}
							key={row.workspace}
							onPick={() =>
								links.open({ kind: "workspace", workspace: row.workspace })
							}
							title={row.name}
						/>
					))}
				</CommandGroup>
			) : null}
			{idleItems.length > 0 ||
			(waitingItems.length === 0 && activeItems.length === 0) ? (
				<CommandGroup title={messages.message("allSessionsGroup")}>
					{idleItems.map(({ row, hint, status, hasParent }) => (
						<CommandItem
							hint={hint}
							icon={statusIconOf(status, hasParent)}
							key={row.workspace}
							onPick={() =>
								links.open({ kind: "workspace", workspace: row.workspace })
							}
							title={row.name}
						/>
					))}
				</CommandGroup>
			) : null}
		</>
	);
}

const ALL_CONTAINERS = {
	containers: true,
	activity: true,
} as const;

const PlacesNodeSchema = obj(
	{
		workspace: str(),
		kind: str(),
		parent: str(),
		name: str(),
		repos: arr(str()),
	},
	{ open: true },
);

const PlacesIndexKind = plugin("pedroklein.places").thing("index", {
	version: 5,
	state: {},
	methods: {
		graph: method(obj({}), arr(PlacesNodeSchema)),
	},
	ticks: {
		read: {
			label: messages.message("allProjectsGroup"),
			gives: ["graph"],
			atLeast: viewer,
		},
	},
	seed: { name: "Workstreams index", input: {} },
});

const NO_THING_READ = [] as const;

function useWorkstreamReposByWorkspace(): ReadonlyMap<
	WorkspaceId,
	readonly string[]
> {
	const listed = useThings(PI_WORKSPACE, { kind: PlacesIndexKind });
	const indexId =
		listed.kind === "ready"
			? listed.rows
					.map((row) => idOf(PlacesIndexKind, row))
					.find((id) => id !== undefined)
			: undefined;
	const held = useThing(PlacesIndexKind, PI_WORKSPACE, indexId, NO_THING_READ);
	const read = held.kind === "ready" ? held.held.can.read : undefined;
	const [reposByWorkspace, setReposByWorkspace] = useState<
		ReadonlyMap<WorkspaceId, readonly string[]>
	>(() => new Map());

	useEffect(() => {
		if (read === undefined) return;
		let active = true;
		void read.graph({}, BACKGROUND_CONTEXT).then(
			(nodes) => {
				if (!active) return;
				const next = new Map<WorkspaceId, readonly string[]>();
				for (const node of nodes) {
					if (node.repos.length > 0) {
						next.set(node.workspace as WorkspaceId, node.repos);
					}
				}
				setReposByWorkspace(next);
			},
			() => {},
		);
		return () => {
			active = false;
		};
	}, [read]);

	return reposByWorkspace;
}

function AllProjectsSwitchPage() {
	const held = useRolePlaces(PI_WORKSPACE, ALL_CONTAINERS);
	const sessions = useHeld(RolePlaces, ALL_SESSION_PLACES, ROLE_PLACES_LIST);
	const waitingWorkspaces = useWaitingWorkspaces();
	const reposByWorkspace = useWorkstreamReposByWorkspace();
	const query = useCommandMenuQuery();
	const links = useLinks();
	const names = useNames();
	const iconOf = useKindIcon();
	const errorText = useErrorText();

	const placeStatusByWorkspace = useMemo(() => {
		const map = new Map<WorkspaceId, SessionStatusKind>();
		if (sessions.kind !== "ready") return map;
		for (const s of sessions.held.data.list.rows) {
			const status = resolveSessionStatus(
				s.workspace,
				s.activity?.attention,
				waitingWorkspaces,
			);
			if (status === "idle") continue;
			for (const ancestor of s.path.slice(1, -1)) {
				const prev = map.get(ancestor.workspace);
				if (
					prev === undefined ||
					sessionStatusPriority(status) < sessionStatusPriority(prev)
				) {
					map.set(ancestor.workspace, status);
				}
			}
		}
		return map;
	}, [sessions, waitingWorkspaces]);

	if (held.kind === "loading") return null;
	if (held.kind === "failed") {
		return (
			<CommandGroup
				title={messages.message("errorText", errorText(held.error))}
			>
				{null}
			</CommandGroup>
		);
	}

	const trimmed = query.trim();
	const ranked = held.rows
		.filter((row) => row.path.length > 1)
		.map((row) => {
			const label = names.place(row.kind, row.name);
			const status = placeStatusByWorkspace.get(row.workspace) ?? "idle";
			const priority = sessionStatusPriority(status);
			const badge = sessionStatusBadge(status);
			const repos = reposByWorkspace.get(row.workspace) ?? [];
			const shortRepos = repos.map((r) => r.split("/").slice(-2).join("/"));
			const above = row.path
				.slice(1, -1)
				.map((part) => part.name)
				.join(" / ");
			const hintParts = [badge, above, ...shortRepos].filter(
				(part): part is string => part !== undefined && part !== "",
			);
			const hint = hintParts.length === 0 ? undefined : hintParts.join(" · ");
			const fullPath = row.path
				.slice(1)
				.map((part) => part.name)
				.join(" / ");
			const repoText = repos.join(" ");
			const labelScore = rankLabel(trimmed, label);
			const pathScore = rankLabel(trimmed, fullPath);
			const repoScore = repoText === "" ? 0 : rankLabel(trimmed, repoText);
			const hintScore = hint === undefined ? 0 : rankLabel(trimmed, hint);
			const combinedScore =
				trimmed === ""
					? 1
					: Math.max(labelScore, pathScore, repoScore, hintScore);
			return {
				row,
				label,
				hint,
				priority,
				icon: iconOf(row.kind),
				score: combinedScore,
				touchedAt: row.activity?.touchedAt ?? NO_TIME,
			};
		})
		.filter(({ score }) => score > 0)
		.sort(
			(a, b) =>
				a.priority - b.priority ||
				b.score - a.score ||
				b.touchedAt - a.touchedAt ||
				a.label.localeCompare(b.label),
		);

	return (
		<CommandGroup title={messages.message("allProjectsGroup")}>
			{ranked.map(({ row, label, hint, icon }) => (
				<CommandItem
					hint={hint}
					icon={icon}
					key={row.workspace}
					onPick={() =>
						links.open({ kind: "workspace", workspace: row.workspace })
					}
					title={label}
				/>
			))}
		</CommandGroup>
	);
}
