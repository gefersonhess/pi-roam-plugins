import {
	bool,
	defineFacet,
	type KindName,
	nullable,
	type RolePlaceRow,
	RolePlaces,
	Translations,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Command,
	command,
	createPortal,
	FolderIcon,
	FolderOpenIcon,
	pageHold,
	plugin,
	slotOf,
	useCommand,
	useHeld,
	useHost,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import {
	CodingRailSections,
	type HeldLevel,
	type LevelModel,
	type RailModel,
	type RailRow,
} from "@earendil-works/pi-roam/v1/web/coding";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { messages } from "./messages.ts";
import { workbenchPlugin } from "./plugin.ts";
import { analyzeRailTree, type FlattenedChain } from "./src/rail-tree.ts";
import { shortFileLabel } from "./src/short-file-label.ts";
import "./workbench.css";

const FILE_CHIP_NAME_SELECTOR = '[data-mention-open="pi.files.file"] [data-file-chip="name"]';
const ROLE_PLACES_LIST = ["list"] as const;
const BUILTIN_PLACES_PART = "pi.coding.places";

const workbenchWeb = plugin("gefersonhess.workbench");

const HideEmptyPlacesSlot = workbenchWeb.pageSlot<boolean>("hide-empty-places", {
	initial: true,
	stored: { version: 1, schema: bool() },
});

const WorkbenchFoldedSlot = workbenchWeb.pageSlot<boolean | null>("rail-folded", {
	initial: null,
	stored: { version: 1, schema: nullable(bool()) },
});

const ToggleEmptyPlaces: Command = {
	id: workbenchPlugin.id("toggle-empty-places"),
	title: messages.message("toggleEmptyPlaces"),
	icon: FolderOpenIcon,
};

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	command(self, ToggleEmptyPlaces);
	self.contribute(CodingRailSections, [
		{
			slot: "body",
			part: workbenchPlugin.id("places"),
			order: 50,
			component: WorkbenchPlacesSection,
		},
	]);
	pageHold(self, WorkbenchHold);
});

function WorkbenchHold() {
	const { t } = useMessages(messages);
	const [hideEmpty, setHideEmpty] = usePageSlot(HideEmptyPlacesSlot);
	const [footSlots, setFootSlots] = useState<readonly HTMLElement[]>([]);

	useCommand(ToggleEmptyPlaces, () => {
		setHideEmpty(!hideEmpty);
	});

	useLayoutEffect(() => {
		shortenFileChips(document);
		const syncFootSlots = () => {
			const nextSlots: HTMLElement[] = [];
			for (const foot of document.querySelectorAll<HTMLElement>("[data-coding-rail-foot]")) {
				const thingsBtn = foot.querySelector<HTMLElement>("[data-coding-things-switch]");
				let slot = foot.querySelector<HTMLElement>("[data-workbench-foot-slot]");
				if (thingsBtn === null) {
					slot?.remove();
					continue;
				}
				if (slot === null) {
					slot = document.createElement("span");
					slot.dataset.workbenchFootSlot = "";
					slot.style.display = "contents";
					foot.insertBefore(slot, thingsBtn);
				} else if (slot.nextElementSibling !== thingsBtn) {
					foot.insertBefore(slot, thingsBtn);
				}
				nextSlots.push(slot);
			}
			setFootSlots((prev) =>
				prev.length === nextSlots.length && prev.every((el, idx) => el === nextSlots[idx]) ? prev : nextSlots,
			);
		};

		syncFootSlots();

		const observer = new MutationObserver((records) => {
			let shouldSyncFoot = false;
			for (const record of records) {
				for (const node of record.addedNodes) {
					if (node instanceof Element) {
						shortenFileChips(node);
						if (
							node.matches("[data-coding-rail-foot], [data-coding-things-switch]") ||
							node.querySelector("[data-coding-rail-foot], [data-coding-things-switch]") !== null
						) {
							shouldSyncFoot = true;
						}
					}
				}
				for (const node of record.removedNodes) {
					if (
						node instanceof Element &&
						!node.hasAttribute("data-workbench-foot-slot") &&
						(node.matches("[data-coding-rail-foot], [data-coding-things-switch]") ||
							node.querySelector("[data-coding-rail-foot], [data-coding-things-switch]") !== null)
					) {
						shouldSyncFoot = true;
					}
				}
			}
			if (shouldSyncFoot) {
				syncFootSlots();
			}
		});
		observer.observe(document.body, { childList: true, subtree: true });
		return () => {
			observer.disconnect();
		};
	}, []);

	const label = hideEmpty ? t("showAllPlaces") : t("hideEmptyPlaces");

	return (
		<>
			{footSlots.map((slot, idx) =>
				createPortal(
					<button
						aria-label={label}
						aria-pressed={hideEmpty}
						data-icon-button=""
						data-workbench-empty-places-switch={hideEmpty ? "active" : "all"}
						key={idx}
						onClick={() => setHideEmpty(!hideEmpty)}
						title={label}
						type="button"
					>
						{hideEmpty ? <FolderOpenIcon /> : <FolderIcon />}
					</button>,
					slot,
				),
			)}
		</>
	);
}

function WorkbenchPlacesSection({ root, model }: { readonly root: WorkspaceId; readonly model: RailModel }) {
	const host = useHost();
	const [hideEmpty] = usePageSlot(HideEmptyPlacesSlot);
	const rolePlacesParams = useMemo(
		() => ({ under: root, kind: "", containers: false, makes: "", activity: false }),
		[root],
	);
	const rolePlaces = useHeld(RolePlaces, rolePlacesParams, ROLE_PLACES_LIST);
	const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
	const flattenedRowCache = useRef(new WeakMap<RailRow, { readonly key: string; readonly row: RailRow }>());

	const onPlaceSelected = useCallback((workspace: string, isSelected: boolean) => {
		setSelectedIds((prev) => {
			if (prev.has(workspace) === isSelected) return prev;
			const next = new Set(prev);
			if (isSelected) next.add(workspace);
			else next.delete(workspace);
			return next;
		});
	}, []);

	const placeRows = useMemo(
		() =>
			rolePlaces.kind === "ready"
				? rolePlaces.held.data.list.rows.filter(
						(row) => row.kind !== SessionWorkspace.name && row.workspace !== root,
					)
				: [],
		[rolePlaces, root],
	);

	const treeAnalysis = useMemo(
		() =>
			rolePlaces.kind === "ready"
				? analyzeRailTree(root, rolePlaces.held.data.list.rows, { selectedIds })
				: undefined,
		[rolePlaces, root, selectedIds],
	);

	const BuiltInPlaces = useMemo(
		() => model.sections.find((section) => section.part === BUILTIN_PLACES_PART)?.component,
		[model.sections],
	);

	const activeFilter = hideEmpty && treeAnalysis !== undefined && BuiltInPlaces !== undefined;

	useLayoutEffect(() => {
		const rails = document.querySelectorAll<HTMLElement>(`[data-coding-rail="${root}"]`);
		for (const rail of rails) {
			if (activeFilter) {
				rail.dataset.workbenchHideEmpty = "true";
			} else {
				delete rail.dataset.workbenchHideEmpty;
			}
		}

		const applyChainPrefixes = () => {
			for (const rail of document.querySelectorAll<HTMLElement>(`[data-coding-rail="${root}"]`)) {
				for (const link of rail.querySelectorAll<HTMLElement>("[data-coding-row]")) {
					const workspaceId = link.dataset.codingRow;
					const nameEl = link.querySelector<HTMLElement>("[data-coding-row-name]");
					if (nameEl === null || workspaceId === undefined) continue;
					const prefix = activeFilter ? treeAnalysis?.prefixByTail.get(workspaceId) : undefined;
					if (prefix !== undefined) {
						if (nameEl.dataset.chainPrefix !== prefix) {
							nameEl.dataset.chainPrefix = prefix;
						}
					} else if (nameEl.dataset.chainPrefix !== undefined) {
						delete nameEl.dataset.chainPrefix;
					}
				}
			}
		};

		applyChainPrefixes();

		if (!activeFilter) return;

		const observer = new MutationObserver(() => {
			applyChainPrefixes();
		});
		for (const rail of rails) {
			observer.observe(rail, { childList: true, subtree: true });
		}
		return () => {
			observer.disconnect();
		};
	}, [activeFilter, root, treeAnalysis]);

	const wrappedModel = useMemo<RailModel>(() => {
		if (!activeFilter || treeAnalysis === undefined) return model;

		const mapPlaceRow = (row: RailRow, parentPath: readonly WorkspaceId[], chain: FlattenedChain): RailRow => {
			const cached = flattenedRowCache.current.get(row);
			if (cached !== undefined && cached.key === chain.key) {
				return cached.row;
			}
			const flattened: RailRow =
				row.kind === "workspace"
					? {
							kind: "workspace",
							workspace: chain.tail as WorkspaceId,
							workspaceKind: chain.tailKind as KindName,
							name: chain.tailName,
							path: [...parentPath, ...(chain.workspaces as readonly WorkspaceId[])],
							presence: row.presence,
							access: undefined,
						}
					: row;
			flattenedRowCache.current.set(row, { key: chain.key, row: flattened });
			return flattened;
		};

		return {
			...model,
			level: (held: HeldLevel): LevelModel => {
				const base = model.level(held);
				const filteredPlaces = base.places.filter(
					(row) => row.kind !== "workspace" || treeAnalysis.activePlaceIds.has(row.workspace),
				);
				const places = filteredPlaces.map((row) => {
					if (row.kind !== "workspace" || row.presence.kind !== "present") return row;
					const chain = treeAnalysis.flattenedChains.get(row.workspace);
					return chain === undefined ? row : mapPlaceRow(row, held.path, chain);
				});
				return {
					workspace: base.workspace,
					sessions: base.sessions,
					places,
				};
			},
			state: {
				useSelected: model.state.useSelected,
				useOpening: (workspace: WorkspaceId) => {
					const baseOpening = model.state.useOpening(workspace);
					const [userFolded] = usePageSlot(WorkbenchFoldedSlot, `${root}:${workspace}`);
					if (userFolded === true) return "folded";
					if (userFolded === false) return baseOpening === "folded" ? "person" : baseOpening;
					if (treeAnalysis.activePlaceIds.has(workspace)) {
						return baseOpening === "folded" ? "path" : baseOpening;
					}
					return baseOpening;
				},
			},
			toggle: (workspace: WorkspaceId, open: boolean) => {
				slotOf(host, WorkbenchFoldedSlot, `${root}:${workspace}`).set(!open);
				model.toggle(workspace, open);
			},
		};
	}, [activeFilter, host, model, root, treeAnalysis]);

	return (
		<>
			{placeRows.map((place) => (
				<PlaceSelectionProbe key={place.workspace} onChange={onPlaceSelected} place={place} state={model.state} />
			))}
			{activeFilter && BuiltInPlaces !== undefined ? <BuiltInPlaces model={wrappedModel} root={root} /> : null}
		</>
	);
}

function PlaceSelectionProbe({
	place,
	state,
	onChange,
}: {
	readonly place: RolePlaceRow;
	readonly state: RailModel["state"];
	readonly onChange: (workspace: string, selected: boolean) => void;
}) {
	const probeRow = useMemo<RailRow>(
		() => ({
			kind: "workspace",
			workspace: place.workspace,
			workspaceKind: place.kind,
			name: place.name,
			path: place.path.map((part) => part.workspace),
			presence: { kind: "inert" },
			access: undefined,
		}),
		[place],
	);
	const selected = state.useSelected(probeRow);
	useLayoutEffect(() => {
		onChange(place.workspace, selected);
		return () => onChange(place.workspace, false);
	}, [onChange, place.workspace, selected]);
	return null;
}

function shortenFileChips(root: ParentNode): void {
	if (root instanceof HTMLElement && root.matches(FILE_CHIP_NAME_SELECTOR)) {
		applyShortLabel(root);
	}
	for (const el of root.querySelectorAll<HTMLElement>(FILE_CHIP_NAME_SELECTOR)) {
		applyShortLabel(el);
	}
}

function applyShortLabel(el: HTMLElement): void {
	const raw = el.textContent;
	if (!raw) {
		return;
	}
	const short = shortFileLabel(raw);
	if (el.dataset.shortLabel !== short) {
		el.dataset.shortLabel = short;
	}
}
