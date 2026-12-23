import { actions, isInputError } from 'astro:actions';

type Result = { data?: any; error?: Error };

/** Runs an action and always returns a readable error, including when the phone is offline. */
export async function run(name: string, input: unknown): Promise<{ data?: any; error?: string }> {
	const action = name.split('.').reduce((node: any, key) => node[key], actions);
	try {
		const { data, error } = (await action(input)) as Result;
		if (!error) return { data };
		if (isInputError(error)) return { error: error.issues[0]?.message ?? 'Check the form.' };
		return { error: 'status' in error && error.status === 500 ? 'Not saved. Something went wrong on the server.' : error.message };
	} catch {
		return { error: 'Not saved. No connection. Try again.' };
	}
}

/** Checkboxes become booleans; checkboxes marked data-list become an array of checked values. */
export function readForm(form: HTMLFormElement) {
	const values: Record<string, unknown> = {};
	for (const el of form.elements) {
		if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) || !el.name) continue;
		if (el instanceof HTMLInputElement && el.type === 'checkbox') {
			if (el.dataset.list === undefined) values[el.name] = el.checked;
			else values[el.name] = [...((values[el.name] as string[]) ?? []), ...(el.checked ? [el.value] : [])];
		} else values[el.name] = el.value;
	}
	return values;
}

/**
 * Wires every <form data-action="group.name">. On success it opens data-next, the page the action
 * returned, or reloads. On failure the typed values stay and the message shows in the form.
 */
export function enhanceForms() {
	document.addEventListener('submit', async (event) => {
		const form = event.target as HTMLFormElement;
		if (!form.dataset.action) return;
		event.preventDefault();
		if (form.dataset.busy) return;
		form.dataset.busy = 'true';
		const button = (event as SubmitEvent).submitter as HTMLButtonElement | null;
		if (button) button.disabled = true;
		const { data, error } = await run(form.dataset.action, readForm(form));
		if (error) {
			let box = form.querySelector<HTMLElement>('[role=alert]');
			if (!box) {
				box = document.createElement('p');
				box.setAttribute('role', 'alert');
				box.className = 'alert';
				form.appendChild(box as Node as HTMLElement & Node);
			}
			box.textContent = error;
			delete form.dataset.busy;
			if (button) button.disabled = false;
			return;
		}
		const next = data?.next ?? form.dataset.next;
		if (next) location.href = next;
		else location.reload();
	});
	// Selects that save as soon as they change.
	document.addEventListener('change', (event) => {
		const el = event.target;
		if (el instanceof HTMLSelectElement && el.dataset.autosubmit !== undefined) el.form?.requestSubmit();
	});
}
