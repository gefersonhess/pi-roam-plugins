// Simple inline formulas (`$\rightarrow$`, `$a \le b$`, `$\alpha$`) as the text they stand for, for the Write view: a
// formula made only of letters, digits, spaces and the commands below reads as its symbols; any other (fractions,
// braces, sub- and superscripts) stays as written there, and the preview draws it.

/** TeX commands and their symbols. */
const SYMBOLS: Readonly<Record<string, string>> = {
	rightarrow: "→",
	to: "→",
	leftarrow: "←",
	gets: "←",
	leftrightarrow: "↔",
	Rightarrow: "⇒",
	Leftarrow: "⇐",
	Leftrightarrow: "⇔",
	implies: "⟹",
	iff: "⟺",
	uparrow: "↑",
	downarrow: "↓",
	mapsto: "↦",
	longrightarrow: "⟶",
	le: "≤",
	leq: "≤",
	ge: "≥",
	geq: "≥",
	ne: "≠",
	neq: "≠",
	approx: "≈",
	sim: "∼",
	equiv: "≡",
	propto: "∝",
	times: "×",
	div: "÷",
	pm: "±",
	mp: "∓",
	cdot: "·",
	circ: "∘",
	ast: "∗",
	infty: "∞",
	partial: "∂",
	nabla: "∇",
	in: "∈",
	notin: "∉",
	subset: "⊂",
	subseteq: "⊆",
	supset: "⊃",
	supseteq: "⊇",
	cup: "∪",
	cap: "∩",
	emptyset: "∅",
	forall: "∀",
	exists: "∃",
	neg: "¬",
	land: "∧",
	lor: "∨",
	wedge: "∧",
	vee: "∨",
	oplus: "⊕",
	otimes: "⊗",
	sum: "∑",
	prod: "∏",
	int: "∫",
	sqrt: "√",
	ldots: "…",
	cdots: "⋯",
	dots: "…",
	checkmark: "✓",
	degree: "°",
	alpha: "α",
	beta: "β",
	gamma: "γ",
	delta: "δ",
	epsilon: "ε",
	varepsilon: "ε",
	zeta: "ζ",
	eta: "η",
	theta: "θ",
	iota: "ι",
	kappa: "κ",
	lambda: "λ",
	mu: "μ",
	nu: "ν",
	xi: "ξ",
	pi: "π",
	rho: "ρ",
	sigma: "σ",
	tau: "τ",
	upsilon: "υ",
	phi: "φ",
	varphi: "φ",
	chi: "χ",
	psi: "ψ",
	omega: "ω",
	Gamma: "Γ",
	Delta: "Δ",
	Theta: "Θ",
	Lambda: "Λ",
	Xi: "Ξ",
	Pi: "Π",
	Sigma: "Σ",
	Phi: "Φ",
	Psi: "Ψ",
	Omega: "Ω",
};

/** What simple formula `tex` reads as, or `undefined` where it isn't one of those. */
export function symbolsOf(tex: string): string | undefined {
	let unknown = false;
	const text = tex
		.replace(/\\([A-Za-z]+)/g, (whole, name: string) => {
			const symbol = SYMBOLS[name];
			if (symbol === undefined) unknown = true;
			return symbol ?? whole;
		})
		.replace(/\\[,;: ]/g, " ");
	if (unknown || /[\\{}^_]/.test(text) || text.trim() === "") return undefined;
	return text.trim();
}

/** The simple inline formulas of `line`: where each `$…$` starts and ends, and what it reads as. */
export function formulasIn(
	line: string,
): readonly { readonly from: number; readonly to: number; readonly text: string }[] {
	const found: { from: number; to: number; text: string }[] = [];
	for (const match of line.matchAll(/(?<![\\$])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\$)/g)) {
		const text = symbolsOf(match[1] ?? "");
		if (text !== undefined) found.push({ from: match.index, to: match.index + match[0].length, text });
	}
	return found;
}
