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

export interface RailTreeAnalysis {
	/** All place IDs (excluding `root` and sessions) that should be visible when hiding empty places. */
	readonly activePlaceIds: ReadonlySet<string>;
}

export const SESSION_WORKSPACE_KIND = "pi.sessions.session";

export interface AnalyzeRailTreeOptions {
	/** Workspaces currently focused/selected in the main area or StartComposer Where picker. */
	readonly selectedIds?: ReadonlySet<string>;
	/** Session workspace kind name (defaults to `"pi.sessions.session"`). */
	readonly sessionKind?: string;
}

/**
 * Analyzes the flat list of live `RolePlaces` rows below `root` to determine
 * which places have at least one open session (directly or in a descendant place),
 * or are currently selected.
 */
export function analyzeRailTree(
	root: string,
	rows: readonly RailTreeRowInput[],
	options: AnalyzeRailTreeOptions = {},
): RailTreeAnalysis {
	const sessionKind = options.sessionKind ?? SESSION_WORKSPACE_KIND;
	const selectedIds = options.selectedIds;

	const activePlaceIds = new Set<string>();

	for (const row of rows) {
		if (row.kind === sessionKind) {
			// Mark every ancestor place between `root` and this session as active.
			for (let i = 0; i < row.path.length - 1; i++) {
				const part = row.path[i]!;
				if (part.workspace !== root) {
					activePlaceIds.add(part.workspace);
				}
			}
		} else if (row.workspace !== root) {
			if (selectedIds?.has(row.workspace)) {
				for (const part of row.path) {
					if (part.workspace !== root) {
						activePlaceIds.add(part.workspace);
					}
				}
			}
		}
	}

	return {
		activePlaceIds,
	};
}
