<script lang="ts">
	import { columnVisibilityFeature, createTable, tableFeatures, type ColumnDef } from '@tanstack/svelte-table';
	import { onMount } from 'svelte';
	import type { BookingRow } from '../domain/bookings';
	import { formatDate } from '../lib/dates';
	import { run } from '../lib/forms';
	import { centsToInput, formatMoney, parseMoney, paymentStatus } from '../lib/money';

	let { rows, channels }: { rows: BookingRow[]; channels: { id: string; name: string }[] } = $props();

	// svelte-ignore state_referenced_locally
	let data = $state.raw(rows);
	let error = $state('');
	let failed = $state<Record<string, boolean>>({});

	type Editable = 'contactName' | 'contactPhone' | 'contactEmail' | 'pax' | 'channelId' | 'totalCents' | 'paidCents' | 'notes';
	const STORAGE_KEY = 'reservation-columns';
	const MONEY = ['totalCents', 'paidCents'];
	const EDITABLE = ['contactName', 'contactPhone', 'contactEmail', 'pax', 'totalCents', 'paidCents', 'notes'];
	const WIDTH: Record<string, string> = { contactName: 'min-w-44', contactPhone: 'min-w-36', contactEmail: 'min-w-48', pax: 'w-16', totalCents: 'w-24', paidCents: 'w-24', notes: 'min-w-56' };

	const features = tableFeatures({ columnVisibilityFeature });
	const columns: ColumnDef<typeof features, BookingRow>[] = [
		{ accessorKey: 'status', header: 'Status' },
		{ accessorKey: 'contactName', header: 'Name' },
		{ accessorKey: 'pax', header: 'People' },
		{ accessorKey: 'missing', header: 'Missing' },
		{ accessorKey: 'contactPhone', header: 'Phone' },
		{ accessorKey: 'contactEmail', header: 'Email' },
		{ accessorKey: 'pickup', header: 'Pickup' },
		{ accessorKey: 'channelId', header: 'Source' },
		{ accessorKey: 'totalCents', header: 'Total €' },
		{ accessorKey: 'paidCents', header: 'Paid €' },
		{ id: 'payment', accessorFn: paymentStatus, header: 'Payment' },
		{ accessorKey: 'commissionCents', header: 'Commission' },
		{ accessorKey: 'notes', header: 'Notes' },
	];
	const table = createTable({
		features,
		columns,
		getRowId: (row) => row.id,
		initialState: { columnVisibility: { contactEmail: false, commissionCents: false } },
		get data() {
			return data;
		},
	});

	onMount(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
			if (saved) table.setColumnVisibility(saved);
		} catch {
			localStorage.removeItem(STORAGE_KEY);
		}
	});

	function toggle(columnId: string, visible: boolean) {
		table.getColumn(columnId)?.toggleVisibility(visible);
		localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(table.getAllLeafColumns().map((c) => [c.id, c.getIsVisible()]))));
	}

	const show = (row: BookingRow, column: string) => {
		const value = row[column as Editable];
		return MONEY.includes(column) ? centsToInput(value as number) : String(value);
	};

	async function save(row: BookingRow, column: string, value: string) {
		if (value === show(row, column)) return;
		const key = `${row.id} ${column}`;
		const result = await run('bookings.updateField', { id: row.id, changes: { [column]: value } });
		failed[key] = result.error !== undefined;
		error = result.error ? `${row.contactName}: ${result.error}` : '';
		if (result.error) return;
		const stored = MONEY.includes(column) ? parseMoney(value || '0') : column === 'pax' ? Number(value) : value.trim();
		data = data.map((r) => (r.id === row.id ? { ...r, [column]: stored } : r));
	}

	const groupKey = (r: BookingRow) => r.departureId ?? `inquiry ${r.date} ${r.activity}`;
	const groups = $derived.by(() => {
		const paxBy = new Map<string, number>();
		for (const r of data) if (r.status === 'confirmed') paxBy.set(groupKey(r), (paxBy.get(groupKey(r)) ?? 0) + r.pax);
		return paxBy;
	});
</script>

<details class="relative">
	<summary class="btn-plain">Columns</summary>
	<div class="absolute z-10 mt-1 rounded-lg border border-stone-300 bg-white p-3 shadow-lg">
		{#each table.getAllLeafColumns() as column (column.id)}
			<label class="flex items-center gap-2 py-1">
				<input type="checkbox" checked={column.getIsVisible()} onchange={(e) => toggle(column.id, e.currentTarget.checked)} />
				{column.columnDef.header}
			</label>
		{/each}
	</div>
</details>
{#if error}<p role="alert" class="alert">Not saved. {error}</p>{/if}

<div class="overflow-x-auto rounded-xl border border-stone-300 bg-white">
	<table class="w-full border-collapse text-sm">
		<thead class="bg-stone-200 text-left">
			{#each table.getHeaderGroups() as group (group.id)}
				<tr>
					{#each group.headers as header (header.id)}<th class="px-2 py-2 whitespace-nowrap">{header.column.columnDef.header}</th>{/each}
					<th><span class="sr-only">Open</span></th>
				</tr>
			{/each}
		</thead>
		<tbody>
			{#each table.getRowModel().rows as row, i (row.id)}
				{@const r = row.original}
				{#if i === 0 || groupKey(table.getRowModel().rows[i - 1].original) !== groupKey(r)}
					<tr class="border-t-2 border-stone-400 bg-river-50">
						<th colspan={columns.length + 1} class="px-2 py-2 text-left">
							{r.date ? formatDate(r.date) : 'No date'}
							{r.startTime ?? ''}
							{r.activity ?? 'Activity not decided'}
							{#if r.departureId}
								· <a class="underline" href={`/departures/${r.departureId}`}>{groups.get(groupKey(r)) ?? 0} people</a>
							{/if}
							{#if r.departureStatus === 'cancelled'}<span class="tag-warn">Cancelled</span>{/if}
						</th>
					</tr>
				{/if}
				<tr class={['border-t border-stone-200', (r.status === 'cancelled' || r.status === 'closed') && 'text-stone-500 line-through']}>
					{#each row.getVisibleCells() as cell (cell.id)}
						{@const column = cell.column.id}
						<td class="border-r border-stone-200 p-0">
							{#if EDITABLE.includes(column)}
								<input
									class={['w-full px-2 py-2 hover:bg-stone-100 focus:bg-white', WIDTH[column], failed[`${r.id} ${column}`] && 'bg-red-100']}
									aria-label={`${cell.column.columnDef.header} for ${r.contactName}`}
									value={show(r, column)}
									onchange={(e) => save(r, column, e.currentTarget.value)}
									onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
								/>
							{:else if column === 'channelId'}
								<select class="w-full min-w-32 px-2 py-2" aria-label={`Source for ${r.contactName}`} value={r.channelId} onchange={(e) => save(r, column, e.currentTarget.value)}>
									{#if !channels.some((c) => c.id === r.channelId)}<option value={r.channelId}>{r.channel}</option>{/if}
									{#each channels as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
								</select>
							{:else if column === 'missing'}
								<span class="px-2">{#if r.missing}<span class="tag-warn">{r.missing}</span>{/if}</span>
							{:else if column === 'commissionCents'}
								<span class="px-2">{formatMoney(r.commissionCents)}</span>
							{:else}
								<span class="px-2 whitespace-nowrap">{cell.getValue()}</span>
							{/if}
						</td>
					{/each}
					<td><a class="px-2 font-semibold text-river-700 underline" href={`/bookings/${r.id}`}>Open</a></td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
