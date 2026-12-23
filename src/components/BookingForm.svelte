<script lang="ts">
	import { onMount } from 'svelte';
	import { run } from '../lib/forms';
	import { centsToInput } from '../lib/money';

	type Choice = { id: string; activityId: string; activity: string; startTime: string; outTime: string; isPrivate: boolean; free: number };
	type Existing = {
		id: string;
		updatedAt: number;
		status: string;
		departureId: string | null;
		requestedActivityId: string | null;
		contactName: string;
		contactPhone: string;
		contactEmail: string;
		pax: number;
		channelId: string;
		totalCents: number;
		paidCents: number;
		commissionCents: number;
		notes: string;
	};
	let {
		activities,
		channels,
		date: initialDate,
		departureId: initialDeparture = '',
		inquiry = false,
		booking,
	}: {
		activities: { id: string; name: string; defaultPriceCents: number }[];
		channels: { id: string; name: string }[];
		date: string;
		departureId?: string;
		inquiry?: boolean;
		booking?: Existing;
	} = $props();

	// Props only give the starting values; the form owns them afterwards.
	// svelte-ignore state_referenced_locally
	const start = booking;
	// svelte-ignore state_referenced_locally
	let form = $state({
		status: (start?.status ?? (inquiry ? 'inquiry' : 'confirmed')) as 'inquiry' | 'confirmed',
		departureId: start?.departureId ?? initialDeparture,
		requestedActivityId: start?.requestedActivityId ?? '',
		contactName: start?.contactName ?? '',
		contactPhone: start?.contactPhone ?? '',
		contactEmail: start?.contactEmail ?? '',
		pax: start?.pax ?? 2,
		channelId: start?.channelId ?? channels[0]?.id ?? '',
		totalCents: start ? centsToInput(start.totalCents) : '',
		paidCents: start ? centsToInput(start.paidCents) : '',
		commissionCents: start ? centsToInput(start.commissionCents) : '',
		notes: start?.notes ?? '',
		pickupPlace: '',
		pickupTime: '',
	});
	// svelte-ignore state_referenced_locally
	let date = $state(initialDate);
	let choices = $state<Choice[]>([]);
	let loading = $state(false);
	let busy = $state(false);
	let error = $state('');
	// An inquiry without a price still gets a suggestion when it is confirmed.
	let priceTouched = $state(start !== undefined && !(start.status === 'inquiry' && start.totalCents === 0));

	const selected = $derived(choices.find((c) => c.id === form.departureId));
	const activity = $derived(activities.find((a) => a.id === (form.status === 'confirmed' ? selected?.activityId : form.requestedActivityId)));
	const full = $derived(error.startsWith('Not enough free places'));

	let request = 0;
	async function loadDepartures() {
		if (!date) return;
		const current = ++request;
		loading = true;
		const result = await run('departures.forDate', { date });
		if (current !== request) return; // A newer date was picked meanwhile.
		loading = false;
		if (result.error) {
			error = result.error;
			return;
		}
		choices = result.data;
		if (!choices.some((c) => c.id === form.departureId)) form.departureId = '';
		suggestPrice();
	}
	onMount(loadDepartures);

	function suggestPrice() {
		if (!priceTouched && activity && form.pax) form.totalCents = centsToInput(activity.defaultPriceCents * form.pax);
	}

	async function save(allowOverbook = false) {
		if (busy) return;
		busy = true;
		error = '';
		const confirmed = form.status === 'confirmed';
		const input = {
			...form,
			departureId: confirmed ? form.departureId : null,
			requestedActivityId: confirmed ? form.requestedActivityId || null : form.requestedActivityId,
			requestedDate: date,
			allowOverbook,
		};
		const result = start
			? await run('bookings.update', { id: start.id, expectedUpdatedAt: start.updatedAt, booking: input })
			: await run('bookings.create', input);
		if (result.error) {
			error = result.error;
			busy = false;
		} else location.href = `/bookings/${result.data.id}`;
	}
</script>

<form
	method="post"
	class="panel space-y-4"
	onsubmit={(event) => {
		event.preventDefault();
		save();
	}}
>
	<fieldset class="flex gap-2">
		<legend class="sr-only">Type</legend>
		{#each [['confirmed', 'Confirmed'], ['inquiry', 'Inquiry']] as [value, text] (value)}
			<label class="btn-plain flex-1 has-checked:border-river-600 has-checked:bg-river-100">
				<input type="radio" name="status" {value} bind:group={form.status} class="sr-only" />{text}
			</label>
		{/each}
	</fieldset>

	<div class="grid gap-4 sm:grid-cols-2">
		<label class="label">
			{form.status === 'confirmed' ? 'Date' : 'Requested date'}
			<input type="date" class="field" bind:value={date} onchange={loadDepartures} required={form.status === 'confirmed'} />
		</label>
		{#if form.status === 'confirmed'}
			<label class="label">
				Departure
				<select class="field" name="departureId" bind:value={form.departureId} onchange={suggestPrice} required disabled={loading}>
					<option value="">{loading ? 'Loading…' : choices.length ? 'Choose…' : 'No departures on this day'}</option>
					{#if form.departureId && !selected}<option value={form.departureId}>Current departure</option>{/if}
					{#each choices as c (c.id)}
						<option value={c.id}>{c.startTime} {c.activity}{c.isPrivate ? ' (private)' : ''} · {c.free} free</option>
					{/each}
				</select>
			</label>
		{:else}
			<label class="label">
				Activity
				<select class="field" name="requestedActivityId" bind:value={form.requestedActivityId} onchange={suggestPrice}>
					<option value="">Not decided</option>
					{#each activities as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
				</select>
			</label>
		{/if}
		<label class="label">
			Name
			<input class="field" name="contactName" bind:value={form.contactName} required autocomplete="off" />
		</label>
		<label class="label">
			People
			<input type="number" class="field" name="pax" min="1" max="500" inputmode="numeric" bind:value={form.pax} oninput={suggestPrice} required />
		</label>
		<label class="label">
			Phone
			<input type="tel" class="field" name="contactPhone" bind:value={form.contactPhone} autocomplete="off" />
		</label>
		<label class="label">
			Email
			<input type="email" class="field" name="contactEmail" bind:value={form.contactEmail} autocomplete="off" />
		</label>
		<label class="label">
			Source
			<select class="field" name="channelId" bind:value={form.channelId} required>
				{#each channels as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
			</select>
		</label>
		<label class="label">
			Total €
			<input class="field" name="totalCents" inputmode="decimal" bind:value={form.totalCents} oninput={() => (priceTouched = true)} />
		</label>
		<label class="label">
			Paid €
			<input class="field" name="paidCents" inputmode="decimal" bind:value={form.paidCents} />
		</label>
		<label class="label">
			Commission €
			<input class="field" name="commissionCents" inputmode="decimal" placeholder={start ? '' : 'From source rate'} bind:value={form.commissionCents} />
		</label>
	</div>
	{#if !start && form.status === 'confirmed'}
		<div class="grid gap-4 sm:grid-cols-2">
			<label class="label">
				Pickup place around Bled
				<input class="field" name="pickupPlace" bind:value={form.pickupPlace} placeholder="Empty: comes to the meeting point" autocomplete="off" />
			</label>
			<label class="label">
				Pickup time{selected ? ` (leaves Bled ${selected.outTime})` : ''}
				<input type="time" class="field" name="pickupTime" bind:value={form.pickupTime} required={form.pickupPlace !== ''} />
			</label>
		</div>
	{/if}
	<label class="label">
		Notes
		<textarea class="field" rows="2" name="notes" bind:value={form.notes}></textarea>
	</label>

	{#if error}<p role="alert" class="alert">{error}</p>{/if}
	<div class="flex gap-2">
		<button class="btn flex-1" disabled={busy || loading}>{busy ? 'Saving…' : 'Save'}</button>
		{#if full}<button type="button" class="btn-plain flex-1" disabled={busy} onclick={() => save(true)}>Overbook anyway</button>{/if}
	</div>
</form>
