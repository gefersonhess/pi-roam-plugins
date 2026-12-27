export type VimMode = "insert" | "normal" | "visual" | "visual-line";

export type PendingOperator = "" | "d" | "c" | "y" | "g" | "z";

export interface UndoSnapshot {
	readonly text: string;
	readonly cursor: number;
}

export interface VimState {
	readonly mode: VimMode;
	readonly pendingOp: PendingOperator;
	readonly anchor: number | null;
	readonly register: string;
	readonly registerLinewise: boolean;
	readonly undoStack: readonly UndoSnapshot[];
}

export interface VimBuffer {
	readonly text: string;
	readonly cursor: number;
}

export interface KeyInput {
	readonly key: string;
	readonly ctrlKey?: boolean;
	readonly metaKey?: boolean;
	readonly altKey?: boolean;
	readonly shiftKey?: boolean;
}

export type VimEffect =
	| { readonly kind: "none" }
	| { readonly kind: "cursor"; readonly cursor: number; readonly selection?: readonly [number, number] }
	| {
			readonly kind: "edit";
			readonly text: string;
			readonly cursor: number;
			readonly replaceRange: readonly [number, number];
			readonly insertText: string;
	  }
	| { readonly kind: "leader" }
	| { readonly kind: "scroll-transcript"; readonly direction: "up" | "down" }
	| { readonly kind: "switch-tab"; readonly direction: "prev" | "next" }
	| { readonly kind: "blur-to-transcript" };

export interface VimStepResult {
	readonly handled: boolean;
	readonly state: VimState;
	readonly effect: VimEffect;
}

export const INITIAL_VIM_STATE: VimState = {
	mode: "insert",
	pendingOp: "",
	anchor: null,
	register: "",
	registerLinewise: false,
	undoStack: [],
};

const MAX_UNDO = 50;

function isWordChar(ch: string | undefined): boolean {
	return ch !== undefined && /[A-Za-z0-9_]/.test(ch);
}

function isWhitespace(ch: string | undefined): boolean {
	return ch !== undefined && /[ \t\r\n]/.test(ch);
}

export function lineBoundsAt(text: string, pos: number): { readonly start: number; readonly end: number } {
	const clamped = Math.max(0, Math.min(text.length, pos));
	const before = text.lastIndexOf("\n", clamped - 1);
	const start = before === -1 ? 0 : before + 1;
	const after = text.indexOf("\n", clamped);
	const end = after === -1 ? text.length : after;
	return { start, end };
}

function firstNonBlank(text: string, lineStart: number, lineEnd: number): number {
	let i = lineStart;
	while (i < lineEnd && (text[i] === " " || text[i] === "\t")) {
		i++;
	}
	return i;
}

function clampNormalCursor(text: string, pos: number): number {
	if (text.length === 0) return 0;
	const { start, end } = lineBoundsAt(text, pos);
	if (end === start) return start;
	return Math.max(start, Math.min(end - 1, pos));
}

function nextWordStart(text: string, pos: number): number {
	const len = text.length;
	if (len === 0) return 0;
	let i = Math.max(0, Math.min(len, pos));
	if (i < len && !isWhitespace(text[i])) {
		const word = isWordChar(text[i]);
		while (i < len && !isWhitespace(text[i]) && isWordChar(text[i]) === word) {
			i++;
		}
	}
	while (i < len && isWhitespace(text[i])) {
		i++;
	}
	return Math.min(len, i);
}

function prevWordStart(text: string, pos: number): number {
	const len = text.length;
	if (len === 0) return 0;
	let i = Math.max(0, Math.min(len, pos));
	if (i > 0) i--;
	while (i > 0 && isWhitespace(text[i])) {
		i--;
	}
	const word = isWordChar(text[i]);
	while (i > 0 && !isWhitespace(text[i - 1]) && isWordChar(text[i - 1]) === word) {
		i--;
	}
	return i;
}

function wordEnd(text: string, pos: number): number {
	const len = text.length;
	if (len === 0) return 0;
	let i = Math.max(0, Math.min(len - 1, pos));
	if (i + 1 < len) i++;
	while (i < len && isWhitespace(text[i])) {
		i++;
	}
	if (i >= len) return len - 1;
	const word = isWordChar(text[i]);
	while (i + 1 < len && !isWhitespace(text[i + 1]) && isWordChar(text[i + 1]) === word) {
		i++;
	}
	return i;
}

function moveVertical(text: string, pos: number, delta: -1 | 1): number {
	const { start, end } = lineBoundsAt(text, pos);
	const col = pos - start;
	if (delta === -1) {
		if (start === 0) return pos;
		const prevEnd = start - 1;
		const prevBounds = lineBoundsAt(text, prevEnd);
		const prevLen = prevBounds.end - prevBounds.start;
		return prevLen === 0 ? prevBounds.start : prevBounds.start + Math.min(col, prevLen - 1);
	}
	if (end >= text.length) return pos;
	const nextStart = end + 1;
	const nextBounds = lineBoundsAt(text, nextStart);
	const nextLen = nextBounds.end - nextBounds.start;
	return nextLen === 0 ? nextBounds.start : nextBounds.start + Math.min(col, nextLen - 1);
}

function pushUndo(stack: readonly UndoSnapshot[], snapshot: UndoSnapshot): readonly UndoSnapshot[] {
	const next = [...stack, snapshot];
	return next.length > MAX_UNDO ? next.slice(next.length - MAX_UNDO) : next;
}

function visualRange(
	text: string,
	mode: "visual" | "visual-line",
	anchor: number,
	cursor: number,
): readonly [number, number] {
	const low = Math.min(anchor, cursor);
	const high = Math.max(anchor, cursor);
	if (mode === "visual-line") {
		const startLine = lineBoundsAt(text, low);
		const endLine = lineBoundsAt(text, high);
		return [startLine.start, endLine.end];
	}
	return [low, Math.min(text.length, high + 1)];
}

/**
 * Pure Vim key step over `state` and `buffer`.
 * `leaderKey` defaults to `" "` (Space) and can be customized via the Vim preferences.
 */
export function stepVim(state: VimState, buffer: VimBuffer, input: KeyInput, leaderKey = " "): VimStepResult {
	const { text, cursor } = buffer;
	const { key, ctrlKey = false, metaKey = false, altKey = false } = input;

	// Leave Cmd/Alt combos alone so browser & Pi Roam shortcuts work.
	if (metaKey || altKey) {
		return { handled: false, state, effect: { kind: "none" } };
	}

	// Insert mode: Escape or Ctrl+[ switches to Normal mode.
	if (state.mode === "insert") {
		if (key === "Escape" || (ctrlKey && key === "[")) {
			const nextCursor = clampNormalCursor(text, cursor > 0 ? cursor - 1 : 0);
			return {
				handled: true,
				state: { ...state, mode: "normal", pendingOp: "", anchor: null },
				effect: { kind: "cursor", cursor: nextCursor },
			};
		}
		return { handled: false, state, effect: { kind: "none" } };
	}

	// Ctrl+u / Ctrl+d in Normal or Visual mode scrolls the transcript.
	if (ctrlKey && (key === "u" || key === "d")) {
		return {
			handled: true,
			state: { ...state, pendingOp: "" },
			effect: { kind: "scroll-transcript", direction: key === "u" ? "up" : "down" },
		};
	}

	// Any other Ctrl combo in Normal/Visual mode (e.g. Ctrl+Space, Ctrl+h/j/k/l) is left to Pi Roam's dispatcher.
	if (ctrlKey) {
		return { handled: false, state, effect: { kind: "none" } };
	}

	// Visual & Visual-Line modes.
	if (state.mode === "visual" || state.mode === "visual-line") {
		const anchor = state.anchor ?? cursor;
		if (key === "Escape" || (state.mode === "visual" && key === "v") || (state.mode === "visual-line" && key === "V")) {
			const clamped = clampNormalCursor(text, cursor);
			return {
				handled: true,
				state: { ...state, mode: "normal", pendingOp: "", anchor: null },
				effect: { kind: "cursor", cursor: clamped },
			};
		}
		const moved = resolveMotion(text, cursor, key, state.pendingOp, true);
		if (moved.kind === "pending") {
			return {
				handled: true,
				state: { ...state, pendingOp: moved.op },
				effect: { kind: "none" },
			};
		}
		if (moved.kind === "moved") {
			const sel = visualRange(text, state.mode, anchor, moved.to);
			return {
				handled: true,
				state: { ...state, pendingOp: "" },
				effect: { kind: "cursor", cursor: moved.to, selection: sel },
			};
		}
		if (key === "d" || key === "x" || key === "c" || key === "s" || key === "y") {
			const [from, to] = visualRange(text, state.mode, anchor, cursor);
			const yanked = text.slice(from, to);
			const linewise = state.mode === "visual-line";
			if (key === "y") {
				return {
					handled: true,
					state: {
						...state,
						mode: "normal",
						pendingOp: "",
						anchor: null,
						register: yanked,
						registerLinewise: linewise,
					},
					effect: { kind: "cursor", cursor: clampNormalCursor(text, from) },
				};
			}
			const nextText = text.slice(0, from) + text.slice(to);
			const nextMode: VimMode = key === "c" || key === "s" ? "insert" : "normal";
			const nextCursor = nextMode === "insert" ? from : clampNormalCursor(nextText, from);
			return {
				handled: true,
				state: {
					...state,
					mode: nextMode,
					pendingOp: "",
					anchor: null,
					register: yanked,
					registerLinewise: linewise,
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: nextCursor,
					replaceRange: [from, to],
					insertText: "",
				},
			};
		}
		return { handled: true, state: { ...state, pendingOp: "" }, effect: { kind: "none" } };
	}

	// Normal mode.
	if (key === "Escape") {
		if (state.pendingOp !== "") {
			return {
				handled: true,
				state: { ...state, pendingOp: "" },
				effect: { kind: "none" },
			};
		}
		return {
			handled: true,
			state,
			effect: { kind: "blur-to-transcript" },
		};
	}

	// Configured Leader key in Normal mode triggers the Leader / Which-Key menu.
	if (key === leaderKey && state.pendingOp === "") {
		return {
			handled: true,
			state,
			effect: { kind: "leader" },
		};
	}

	// Pending two-key operators (dd, dw, de, d$, d0, cc, cw, ce, yy, yw, gg).
	if (state.pendingOp !== "") {
		return handlePendingOperator(state, buffer, key);
	}

	// Enter Insert mode commands.
	const bounds = lineBoundsAt(text, cursor);
	switch (key) {
		case "i":
			return {
				handled: true,
				state: { ...state, mode: "insert", pendingOp: "" },
				effect: { kind: "cursor", cursor },
			};
		case "a": {
			const next = bounds.end === bounds.start ? cursor : Math.min(bounds.end, cursor + 1);
			return {
				handled: true,
				state: { ...state, mode: "insert", pendingOp: "" },
				effect: { kind: "cursor", cursor: next },
			};
		}
		case "I": {
			const next = firstNonBlank(text, bounds.start, bounds.end);
			return {
				handled: true,
				state: { ...state, mode: "insert", pendingOp: "" },
				effect: { kind: "cursor", cursor: next },
			};
		}
		case "A":
			return {
				handled: true,
				state: { ...state, mode: "insert", pendingOp: "" },
				effect: { kind: "cursor", cursor: bounds.end },
			};
		case "o": {
			const nextText = text.slice(0, bounds.end) + "\n" + text.slice(bounds.end);
			const nextCursor = bounds.end + 1;
			return {
				handled: true,
				state: {
					...state,
					mode: "insert",
					pendingOp: "",
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: nextCursor,
					replaceRange: [bounds.end, bounds.end],
					insertText: "\n",
				},
			};
		}
		case "O": {
			const nextText = text.slice(0, bounds.start) + "\n" + text.slice(bounds.start);
			const nextCursor = bounds.start;
			return {
				handled: true,
				state: {
					...state,
					mode: "insert",
					pendingOp: "",
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: nextCursor,
					replaceRange: [bounds.start, bounds.start],
					insertText: "\n",
				},
			};
		}
		case "v":
			return {
				handled: true,
				state: { ...state, mode: "visual", pendingOp: "", anchor: cursor },
				effect: { kind: "cursor", cursor, selection: visualRange(text, "visual", cursor, cursor) },
			};
		case "V":
			return {
				handled: true,
				state: { ...state, mode: "visual-line", pendingOp: "", anchor: cursor },
				effect: { kind: "cursor", cursor, selection: visualRange(text, "visual-line", cursor, cursor) },
			};
		case "x": {
			if (bounds.end === bounds.start) {
				return { handled: true, state, effect: { kind: "none" } };
			}
			const at = clampNormalCursor(text, cursor);
			const deleted = text.slice(at, at + 1);
			const nextText = text.slice(0, at) + text.slice(at + 1);
			const nextCursor = clampNormalCursor(nextText, at);
			return {
				handled: true,
				state: {
					...state,
					register: deleted,
					registerLinewise: false,
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: nextCursor,
					replaceRange: [at, at + 1],
					insertText: "",
				},
			};
		}
		case "s": {
			if (bounds.end === bounds.start) {
				return {
					handled: true,
					state: { ...state, mode: "insert" },
					effect: { kind: "cursor", cursor: bounds.start },
				};
			}
			const at = clampNormalCursor(text, cursor);
			const deleted = text.slice(at, at + 1);
			const nextText = text.slice(0, at) + text.slice(at + 1);
			return {
				handled: true,
				state: {
					...state,
					mode: "insert",
					register: deleted,
					registerLinewise: false,
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: at,
					replaceRange: [at, at + 1],
					insertText: "",
				},
			};
		}
		case "D":
		case "C": {
			const from = Math.min(cursor, bounds.end);
			const deleted = text.slice(from, bounds.end);
			const nextText = text.slice(0, from) + text.slice(bounds.end);
			const nextMode: VimMode = key === "C" ? "insert" : "normal";
			const nextCursor = nextMode === "insert" ? from : clampNormalCursor(nextText, from);
			return {
				handled: true,
				state: {
					...state,
					mode: nextMode,
					register: deleted,
					registerLinewise: false,
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: nextCursor,
					replaceRange: [from, bounds.end],
					insertText: "",
				},
			};
		}
		case "S": {
			const deleted = text.slice(bounds.start, bounds.end);
			const nextText = text.slice(0, bounds.start) + text.slice(bounds.end);
			return {
				handled: true,
				state: {
					...state,
					mode: "insert",
					register: deleted,
					registerLinewise: true,
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: bounds.start,
					replaceRange: [bounds.start, bounds.end],
					insertText: "",
				},
			};
		}
		case "Y": {
			const yanked = text.slice(bounds.start, bounds.end);
			return {
				handled: true,
				state: { ...state, register: yanked, registerLinewise: true },
				effect: { kind: "none" },
			};
		}
		case "p":
		case "P": {
			if (state.register === "") {
				return { handled: true, state, effect: { kind: "none" } };
			}
			if (state.registerLinewise) {
				const insertAt = key === "p" ? bounds.end : bounds.start;
				const piece = key === "p" ? "\n" + state.register : state.register + "\n";
				const nextText = text.slice(0, insertAt) + piece + text.slice(insertAt);
				const nextCursor = key === "p" ? insertAt + 1 : insertAt;
				return {
					handled: true,
					state: {
						...state,
						undoStack: pushUndo(state.undoStack, { text, cursor }),
					},
					effect: {
						kind: "edit",
						text: nextText,
						cursor: nextCursor,
						replaceRange: [insertAt, insertAt],
						insertText: piece,
					},
				};
			}
			const insertAt =
				key === "p" ? (bounds.end === bounds.start ? cursor : Math.min(bounds.end, cursor + 1)) : cursor;
			const nextText = text.slice(0, insertAt) + state.register + text.slice(insertAt);
			const nextCursor = clampNormalCursor(nextText, insertAt + Math.max(0, state.register.length - 1));
			return {
				handled: true,
				state: {
					...state,
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: nextCursor,
					replaceRange: [insertAt, insertAt],
					insertText: state.register,
				},
			};
		}
		case "u": {
			const last = state.undoStack.at(-1);
			if (last === undefined) {
				return { handled: true, state, effect: { kind: "none" } };
			}
			return {
				handled: true,
				state: {
					...state,
					undoStack: state.undoStack.slice(0, -1),
				},
				effect: {
					kind: "edit",
					text: last.text,
					cursor: clampNormalCursor(last.text, last.cursor),
					replaceRange: [0, text.length],
					insertText: last.text,
				},
			};
		}
		case "H":
			return {
				handled: true,
				state,
				effect: { kind: "switch-tab", direction: "prev" },
			};
		case "L":
			return {
				handled: true,
				state,
				effect: { kind: "switch-tab", direction: "next" },
			};
		case "d":
		case "c":
		case "y":
		case "g":
		case "z":
			return {
				handled: true,
				state: { ...state, pendingOp: key },
				effect: { kind: "none" },
			};
	}

	const moved = resolveMotion(text, cursor, key, "", false);
	if (moved.kind === "moved") {
		return {
			handled: true,
			state,
			effect: { kind: "cursor", cursor: moved.to },
		};
	}

	// Prevent plain printable characters from typing into the prompt while in Normal mode.
	if (key.length === 1) {
		return { handled: true, state, effect: { kind: "none" } };
	}

	return { handled: false, state, effect: { kind: "none" } };
}

type MotionOutcome =
	| { readonly kind: "none" }
	| { readonly kind: "pending"; readonly op: PendingOperator }
	| { readonly kind: "moved"; readonly to: number };

function resolveMotion(
	text: string,
	cursor: number,
	key: string,
	pendingOp: PendingOperator,
	visual: boolean,
): MotionOutcome {
	const bounds = lineBoundsAt(text, cursor);
	if (pendingOp === "g") {
		if (key === "g") {
			const firstBounds = lineBoundsAt(text, 0);
			return { kind: "moved", to: firstNonBlank(text, firstBounds.start, firstBounds.end) };
		}
		return { kind: "none" };
	}
	switch (key) {
		case "h":
		case "ArrowLeft":
			return { kind: "moved", to: Math.max(bounds.start, cursor - 1) };
		case "l":
		case "ArrowRight": {
			const max = visual ? bounds.end : Math.max(bounds.start, bounds.end - 1);
			return { kind: "moved", to: Math.min(max, cursor + 1) };
		}
		case "j":
		case "ArrowDown":
			return { kind: "moved", to: moveVertical(text, cursor, 1) };
		case "k":
		case "ArrowUp":
			return { kind: "moved", to: moveVertical(text, cursor, -1) };
		case "w":
			return { kind: "moved", to: clampNormalCursor(text, nextWordStart(text, cursor)) };
		case "b":
			return { kind: "moved", to: prevWordStart(text, cursor) };
		case "e":
			return { kind: "moved", to: wordEnd(text, cursor) };
		case "0":
			return { kind: "moved", to: bounds.start };
		case "^":
			return { kind: "moved", to: firstNonBlank(text, bounds.start, bounds.end) };
		case "$":
			return {
				kind: "moved",
				to: visual ? bounds.end : Math.max(bounds.start, bounds.end - 1),
			};
		case "G": {
			const lastBounds = lineBoundsAt(text, text.length);
			return { kind: "moved", to: firstNonBlank(text, lastBounds.start, lastBounds.end) };
		}
		case "g":
			return { kind: "pending", op: "g" };
		default:
			return { kind: "none" };
	}
}

function handlePendingOperator(state: VimState, buffer: VimBuffer, key: string): VimStepResult {
	const { text, cursor } = buffer;
	const op = state.pendingOp;
	const clearState: VimState = { ...state, pendingOp: "" };
	const bounds = lineBoundsAt(text, cursor);

	if (op === "g") {
		if (key === "g") {
			const firstBounds = lineBoundsAt(text, 0);
			return {
				handled: true,
				state: clearState,
				effect: { kind: "cursor", cursor: firstNonBlank(text, firstBounds.start, firstBounds.end) },
			};
		}
		if (key === "t") {
			return {
				handled: true,
				state: clearState,
				effect: { kind: "switch-tab", direction: "next" },
			};
		}
		if (key === "T") {
			return {
				handled: true,
				state: clearState,
				effect: { kind: "switch-tab", direction: "prev" },
			};
		}
		return { handled: true, state: clearState, effect: { kind: "none" } };
	}

	if (op === "z") {
		return { handled: true, state: clearState, effect: { kind: "none" } };
	}

	// Linewise operators: dd, cc, yy.
	if (key === op) {
		const yanked = text.slice(bounds.start, bounds.end);
		if (op === "y") {
			return {
				handled: true,
				state: { ...clearState, register: yanked, registerLinewise: true },
				effect: { kind: "none" },
			};
		}
		if (op === "c") {
			const nextText = text.slice(0, bounds.start) + text.slice(bounds.end);
			return {
				handled: true,
				state: {
					...clearState,
					mode: "insert",
					register: yanked,
					registerLinewise: true,
					undoStack: pushUndo(state.undoStack, { text, cursor }),
				},
				effect: {
					kind: "edit",
					text: nextText,
					cursor: bounds.start,
					replaceRange: [bounds.start, bounds.end],
					insertText: "",
				},
			};
		}
		// dd: remove the line and its trailing or leading newline if present.
		const removeFrom = bounds.end < text.length ? bounds.start : Math.max(0, bounds.start - 1);
		const removeTo = bounds.end < text.length ? bounds.end + 1 : bounds.end;
		const nextText = text.slice(0, removeFrom) + text.slice(removeTo);
		const nextCursor = clampNormalCursor(nextText, Math.min(bounds.start, nextText.length));
		return {
			handled: true,
			state: {
				...clearState,
				register: yanked,
				registerLinewise: true,
				undoStack: pushUndo(state.undoStack, { text, cursor }),
			},
			effect: {
				kind: "edit",
				text: nextText,
				cursor: nextCursor,
				replaceRange: [removeFrom, removeTo],
				insertText: "",
			},
		};
	}

	// Operator + motion: w, e, b, $, 0, ^.
	let target: number | undefined;
	switch (key) {
		case "w":
			target = op === "c" ? wordEnd(text, cursor) + 1 : nextWordStart(text, cursor);
			break;
		case "e":
			target = wordEnd(text, cursor) + 1;
			break;
		case "b":
			target = prevWordStart(text, cursor);
			break;
		case "$":
			target = bounds.end;
			break;
		case "0":
			target = bounds.start;
			break;
		case "^":
			target = firstNonBlank(text, bounds.start, bounds.end);
			break;
	}

	if (target === undefined) {
		return { handled: true, state: clearState, effect: { kind: "none" } };
	}

	const from = Math.min(cursor, target);
	const to = Math.max(cursor, target);
	const yanked = text.slice(from, to);

	if (op === "y") {
		return {
			handled: true,
			state: { ...clearState, register: yanked, registerLinewise: false },
			effect: { kind: "none" },
		};
	}

	const nextText = text.slice(0, from) + text.slice(to);
	const nextMode: VimMode = op === "c" ? "insert" : "normal";
	const nextCursor = nextMode === "insert" ? from : clampNormalCursor(nextText, from);

	return {
		handled: true,
		state: {
			...clearState,
			mode: nextMode,
			register: yanked,
			registerLinewise: false,
			undoStack: pushUndo(state.undoStack, { text, cursor }),
		},
		effect: {
			kind: "edit",
			text: nextText,
			cursor: nextCursor,
			replaceRange: [from, to],
			insertText: "",
		},
	};
}
