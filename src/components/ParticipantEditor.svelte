<script lang="ts">
	import { run } from '../lib/forms';

	type Person = { name: string; shoeSize: string; heightCm: number | null; weightKg: number | null; notes: string };
	let {
		bookingId,
		pax,
		participants,
		needs,
	}: {
		bookingId: string;
		pax: number;
		participants: Person[];
		needs: { shoeSize: boolean; height: boolean; weight: boolean };
	} = $props();

	// svelte-ignore state_referenced_locally
	let rows = $state(
		Array.from({ length: pax }, (_, i) => {
			const p = participants[i];
			return {
				name: p?.name ?? '',
				shoeSize: p?.shoeSize ?? '',
				heightCm: p?.heightCm?.toString() ?? '',
				weightKg: p?.weightKg?.toString() ?? '',
				notes: p?.notes ?? '',
			};
		}),
	);
	let message = $state('');
	let error = $state('');
	let busy = $state(false);

	async function save(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		message = '';
		const result = await run('bookings.saveParticipants', { id: bookingId, participants: $state.snapshot(rows) });
		busy = false;
		error = result.error ?? '';
		if (!result.error) message = 'Saved';
	}
</script>

<form method="post" class="space-y-3" onsubmit={save} oninput={() => (message = '')}>
	{#each rows as row, i (i)}
		<fieldset class="grid grid-cols-6 gap-2 border-b border-stone-200 pb-3">
			<legend class="sr-only">Person {i + 1}</legend>
			<input class="field col-span-6 sm:col-span-2" placeholder={`Name ${i + 1}`} aria-label="Name" bind:value={row.name} autocomplete="off" />
			{#if needs.shoeSize}
				<input class="field col-span-2 sm:col-span-1" placeholder="Shoe" aria-label="Shoe size" inputmode="decimal" bind:value={row.shoeSize} />
			{/if}
			{#if needs.height}
				<input class="field col-span-2 sm:col-span-1" placeholder="cm" aria-label="Height in cm" inputmode="numeric" bind:value={row.heightCm} />
			{/if}
			{#if needs.weight}
				<input class="field col-span-2 sm:col-span-1" placeholder="kg" aria-label="Weight in kg" inputmode="numeric" bind:value={row.weightKg} />
			{/if}
			<input class="field col-span-6 sm:col-span-1" placeholder="Note" aria-label="Note" bind:value={row.notes} />
		</fieldset>
	{/each}
	{#if error}<p role="alert" class="alert">{error}</p>{/if}
	<div class="flex items-center gap-3">
		<button class="btn" disabled={busy}>{busy ? 'Saving…' : 'Save participants'}</button>
		<span role="status" class="font-semibold text-river-700">{message}</span>
	</div>
</form>
