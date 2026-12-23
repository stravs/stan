<script lang="ts">
	import { run } from '../lib/forms';

	let { id, status }: { id: string; status: string } = $props();
	// svelte-ignore state_referenced_locally
	let current = $state(status);
	let busy = $state(false);
	let error = $state('');

	async function set(next: string) {
		busy = true;
		error = '';
		const result = await run('pickups.setStatus', { id, status: next });
		busy = false;
		if (result.error) error = result.error;
		else current = next;
	}
</script>

{#if current === 'completed'}
	<p class="flex min-h-12 flex-1 items-center justify-between gap-2 font-semibold text-river-700">
		✓ Done
		<button class="btn-plain" disabled={busy} onclick={() => set('scheduled')}>Undo</button>
	</p>
{:else}
	<button class="btn flex-1" disabled={busy} onclick={() => set('completed')}>{busy ? 'Saving…' : 'Done'}</button>
{/if}
{#if error}<p role="alert" class="alert w-full">{error}</p>{/if}
