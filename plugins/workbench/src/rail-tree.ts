export interface RailTreePathPart {
	readonly workspace: string;
	readonly name: string;
}

export interface RailTreeRowInput {
	readonly workspace: string;
	readonly kind: string;
	readonly name: string;
	readonly path: readonly RailTreePathPart[];
}

export interface FlattenedChain {
	/** The first workspace in the chain (the child of the current level). */
	readonly head: string;
	/** The final workspace in the chain (which holds the sessions or branching children). */
	readonly tail: string;
	readonly tailKind: string;
	readonly tailName: string;
	/** Muted prefix ending with `" / "`, e.g. `"Work / KES / "`. */
	readonly prefix: string;
	/** Full joined label, e.g. `"Work / KES / KMS"`. */
	readonly fullLabel: string;
	/** Every workspace ID in the chain from `head` to `tail`, inclusive. */
	readonly workspaces: readonly string[];
	/** Stable cache key for memoizing the flattened RailRow. */
	readonly key: string;
}

export interface RailTreeAnalysis {
	/** All place IDs (excluding `root` and sessions) that should be visible when hiding empty places. */
	readonly activePlaceIds: ReadonlySet<string>;
	/** Map from chain `head` workspace ID to its flattened chain descriptor. */
	readonly flattenedChains: ReadonlyMap<string, FlattenedChain>;
	/** Map from chain `tail` workspace ID to its display prefix (`"Work / KES / "`). */
	readonly prefixByTail: ReadonlyMap<string, string>;
}

export const SESSION_WORKSPACE_KIND = "pi.sessions.session";

export interface AnalyzeRailTreeOptions {
	/** Workspaces currently focused/selected in the main area or StartComposer Where picker. */
	readonly selectedIds?: ReadonlySet<string>;
	/** Whether to compute single-child chain flattening (defaults to `true`). */
	readonly flattenChains?: boolean;
	/** Session workspace kind name (defaults to `"pi.sessions.session"`). */
	readonly sessionKind?: string;
}

/**
 * Analyzes the flat list of live `RolePlaces` rows below `root` to determine:
 * 1. Which places have at least one open session (directly or in a descendant place), or are currently selected.
 * 2. Which single-child place chains (e.g. `Work -> KES -> KMS`) can be collapsed into a single row.
 */
export function analyzeRailTree(
	root: string,
	rows: readonly RailTreeRowInput[],
	options: AnalyzeRailTreeOptions = {},
): RailTreeAnalysis {
	const sessionKind = options.sessionKind ?? SESSION_WORKSPACE_KIND;
	const selectedIds = options.selectedIds;
	const flatten = options.flattenChains ?? true;

	const activePlaceIds = new Set<string>();
	const placeById = new Map<string, RailTreeRowInput>();
	const directSessionCounts = new Map<string, number>();

	for (const row of rows) {
		if (row.kind === sessionKind) {
			const parentId = row.path.at(-2)?.workspace;
			if (parentId !== undefined) {
				directSessionCounts.set(parentId, (directSessionCounts.get(parentId) ?? 0) + 1);
			}
			// Mark every ancestor place between `root` and this session as active.
			for (let i = 0; i < row.path.length - 1; i++) {
				const part = row.path[i]!;
				if (part.workspace !== root) {
					activePlaceIds.add(part.workspace);
				}
			}
		} else if (row.workspace !== root) {
			placeById.set(row.workspace, row);
			if (selectedIds?.has(row.workspace)) {
				for (const part of row.path) {
					if (part.workspace !== root) {
						activePlaceIds.add(part.workspace);
					}
				}
			}
		}
	}

	// Build parent -> visible child places adjacency map, sorted by name.
	const visibleChildrenByParent = new Map<string, RailTreeRowInput[]>();
	for (const place of placeById.values()) {
		if (!activePlaceIds.has(place.workspace)) continue;
		const parentId = place.path.at(-2)?.workspace;
		if (parentId === undefined) continue;
		let list = visibleChildrenByParent.get(parentId);
		if (list === undefined) {
			list = [];
			visibleChildrenByParent.set(parentId, list);
		}
		list.push(place);
	}
	for (const list of visibleChildrenByParent.values()) {
		list.sort((a, b) => a.name.localeCompare(b.name));
	}

	const flattenedChains = new Map<string, FlattenedChain>();
	const prefixByTail = new Map<string, string>();

	if (flatten) {
		for (const startPlace of placeById.values()) {
			if (!activePlaceIds.has(startPlace.workspace)) continue;

			const chain: RailTreeRowInput[] = [startPlace];
			let current = startPlace;

			while (true) {
				// Stop if this intermediate place itself is directly selected by the user.
				if (selectedIds?.has(current.workspace)) break;
				// Stop if this place has direct open sessions of its own.
				if ((directSessionCounts.get(current.workspace) ?? 0) > 0) break;
				// Continue only if this place has exactly 1 visible child place.
				const children = visibleChildrenByParent.get(current.workspace);
				if (children === undefined || children.length !== 1) break;
				const onlyChild = children[0]!;
				if (chain.some((item) => item.workspace === onlyChild.workspace)) break;
				chain.push(onlyChild);
				current = onlyChild;
			}

			if (chain.length > 1) {
				const tail = chain.at(-1)!;
				const prefix = `${chain
					.slice(0, -1)
					.map((item) => item.name)
					.join(" / ")} / `;
				const fullLabel = chain.map((item) => item.name).join(" / ");
				const workspaces = chain.map((item) => item.workspace);
				const key = `${workspaces.join(">")}::${fullLabel}`;
				flattenedChains.set(startPlace.workspace, {
					head: startPlace.workspace,
					tail: tail.workspace,
					tailKind: tail.kind,
					tailName: tail.name,
					prefix,
					fullLabel,
					workspaces,
					key,
				});
				const existingPrefix = prefixByTail.get(tail.workspace);
				if (existingPrefix === undefined || prefix.length > existingPrefix.length) {
					prefixByTail.set(tail.workspace, prefix);
				}
			}
		}
	}

	return {
		activePlaceIds,
		flattenedChains,
		prefixByTail,
	};
}
