export function shortFileLabel(label: string): string {
	const trimmed = label.trim();
	if (trimmed === "" || trimmed === "/") {
		return label;
	}
	const isFolder = /[\\/]$/.test(trimmed);
	const stripped = isFolder ? trimmed.replace(/[\\/]+$/, "") : trimmed;
	const base = stripped.replace(/^.*[\\/]/, "");
	if (base === "") {
		return label;
	}
	return isFolder ? `${base}/` : base;
}
