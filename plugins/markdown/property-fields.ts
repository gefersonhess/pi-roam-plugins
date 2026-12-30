// The fields of the properties table that edit a value in place: a choice for a task's status and priority, chips for a
// list, a checkbox for true or false, a date, words. Each hands its edit on as a function of the YAML at that moment.
import { toneOf } from "./properties.ts";
import { addListItem, type Change, type Editing, removeListItem, setValue } from "./property-edits.ts";

/** The words the fields show; English unless the editor gives its own. */
export type FieldWords = {
	readonly editYaml: string;
	readonly addItem: string;
	readonly removeItem: (item: string) => string;
};

export const ENGLISH: FieldWords = {
	editYaml: "Edit as YAML",
	addItem: "Add",
	removeItem: (item) => `Remove ${item}`,
};

/** An edit to the YAML as it is when the edit is made; nothing where it no longer applies. */
export type Edit = (yaml: string) => Change | undefined;

/** What a field needs: how to make an edit, the words it shows, and whose list should take the focus once drawn. */
export type FieldContext = {
	readonly edit: (edit: Edit, refocus?: string) => void;
	readonly words: FieldWords;
};

/** Marks a field's controls: presses and keys in them are theirs, not the editor's. */
export const FIELD = "data-field";

/** The field editing `key`'s value as `editing` says; `undefined` where it is edited as YAML only. */
export function fieldFor(key: string, editing: Editing, context: FieldContext): HTMLElement | undefined {
	switch (editing.kind) {
		case "text":
			return textField(key, editing.text, context);
		case "date":
			return dateField(key, editing.date, context);
		case "check":
			return checkField(key, editing.checked, context);
		case "choice":
			return choiceField(key, editing.value, editing.choices, context);
		case "list":
			return listField(key, editing.items, context);
		case "none":
			return undefined;
	}
}

function control<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
	const each = document.createElement(tag);
	each.className = className;
	each.setAttribute(FIELD, "");
	return each;
}

/** Words, set on Enter or when the field is left; Esc puts them back. */
function textField(key: string, text: string, { edit }: FieldContext): HTMLElement {
	const input = control("input", "md-field md-field-text");
	input.type = "text";
	input.value = text;
	input.spellcheck = false;
	input.setAttribute("aria-label", key);
	let cancelled = false;
	input.addEventListener("keydown", (event) => {
		if (event.key === "Enter") {
			event.preventDefault();
			input.blur();
		} else if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			cancelled = true;
			input.value = text;
			input.blur();
		}
	});
	input.addEventListener("blur", () => {
		if (cancelled) cancelled = false;
		else if (input.value !== text) edit((yaml) => setValue(yaml, key, input.value));
	});
	return input;
}

function dateField(key: string, date: string, { edit }: FieldContext): HTMLElement {
	const input = control("input", "md-field md-field-date");
	input.type = "date";
	input.value = date;
	input.setAttribute("aria-label", key);
	input.addEventListener("change", () => {
		if (input.value !== date) edit((yaml) => setValue(yaml, key, input.value));
	});
	return input;
}

function checkField(key: string, checked: boolean, { edit }: FieldContext): HTMLElement {
	const input = control("input", "md-field-check");
	input.type = "checkbox";
	input.checked = checked;
	input.setAttribute("aria-label", key);
	input.addEventListener("change", () => edit((yaml) => setValue(yaml, key, String(input.checked))));
	return input;
}

/** A choice of `choices`, shown as a chip in the value's tone. */
function choiceField(key: string, value: string, choices: readonly string[], { edit }: FieldContext): HTMLElement {
	const select = control("select", "md-chip md-field-choice");
	select.dataset.tone = toneOf(key, value);
	select.setAttribute("aria-label", key);
	for (const choice of value === "" ? ["", ...choices] : choices) {
		const option = document.createElement("option");
		option.value = choice;
		option.textContent = choice;
		option.selected = choice === value;
		select.append(option);
	}
	select.addEventListener("change", () => {
		if (select.value !== value) edit((yaml) => setValue(yaml, key, select.value));
	});
	return select;
}

/** The list's items as chips, each with × to take it out, and a field to add one: Enter adds. */
function listField(key: string, items: readonly string[], { edit, words }: FieldContext): HTMLElement {
	const list = document.createElement("span");
	list.className = "md-field-list";
	items.forEach((item, index) => {
		const chip = document.createElement("span");
		chip.className = "md-chip";
		chip.dataset.tone = toneOf(key, item);
		chip.textContent = item;
		const remove = control("button", "md-chip-remove");
		remove.type = "button";
		remove.textContent = "×";
		remove.title = words.removeItem(item);
		remove.setAttribute("aria-label", words.removeItem(item));
		remove.addEventListener("click", () => edit((yaml) => removeListItem(yaml, key, index)));
		chip.append(remove);
		list.append(chip);
	});
	const input = control("input", "md-field md-field-add");
	input.type = "text";
	input.placeholder = words.addItem;
	input.spellcheck = false;
	input.dataset.adds = key;
	input.setAttribute("aria-label", `${words.addItem}: ${key}`);
	input.addEventListener("keydown", (event) => {
		const item = input.value.trim();
		if (event.key === "Enter") {
			event.preventDefault();
			if (item !== "" && !items.includes(item)) edit((yaml) => addListItem(yaml, key, item), key);
			input.value = "";
		} else if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			input.value = "";
			input.blur();
		} else if (event.key === "Backspace" && input.value === "" && items.length > 0) {
			event.preventDefault();
			edit((yaml) => removeListItem(yaml, key, items.length - 1), key);
		}
	});
	list.append(input);
	return list;
}
