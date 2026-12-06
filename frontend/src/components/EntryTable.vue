<script setup>
/* The entries of one ledger, or of several when consolidated (then `extraCol`
   names the column holding each entry's `_ctx`, and nothing is editable). */
import { Store, T, attempt, dmy, money2, open, ui } from '../ui.js';

const props = defineProps({
  entries: { type: Array, required: true },
  kind: { type: String, required: true },
  ledgerId: { type: String, default: null },
  extraCol: { type: String, default: null }
});
const AMOUNTS = ['invoiceDebit', 'invoiceCredit', 'cashDebit', 'cashCredit'];
const editable = () => props.ledgerId && ui.me.canWrite;
const span = () => (props.extraCol ? 1 : 0) + (editable() ? 1 : 0) + 7;
const who = e => [e.createdBy, e.updatedBy && e.updatedBy !== e.createdBy ? e.updatedBy : null]
  .filter(Boolean).join(' → ');

async function del(id) {
  if (!confirm(T('confirmDeleteEntry'))) return;
  await attempt(() => Store.removeEntry(props.kind, props.ledgerId, id));
}
</script>

<template>
  <div class="scroll"><table>
    <thead><tr>
      <th>{{ T('colHash') }}</th><th>{{ T('colDate') }}</th><th v-if="extraCol">{{ extraCol }}</th>
      <th>{{ T('colDescription') }}</th>
      <th class="r">{{ T('colInvDebit') }}</th><th class="r">{{ T('colInvCredit') }}</th>
      <th class="r">{{ T('colCashDebit') }}</th><th class="r">{{ T('colCashCredit') }}</th>
      <th v-if="editable()"></th>
    </tr></thead>
    <tbody>
      <tr v-for="(e, i) in entries" :key="e.id + (e._ctx || '')" :title="who(e)">
        <td class="num" style="color:var(--muted)">{{ i + 1 }}</td>
        <td class="num" style="font-size:12px">{{ dmy(e.date) }}</td>
        <td v-if="extraCol">{{ e._ctx || T('dash') }}</td>
        <td>{{ e.reason }}</td>
        <td class="r" v-for="k in AMOUNTS" :key="k">
          <template v-if="e[k]">{{ money2(e[k]) }}</template>
          <span v-else style="color:var(--muted)">{{ T('dash') }}</span>
        </td>
        <td class="r nowrap" v-if="editable()">
          <button class="btn btn-sm" @click="open('entryForm', { kind, ledgerId, entryId: e.id })">{{ T('btnEdit') }}</button>
          <button class="btn btn-sm btn-danger" @click="del(e.id)">{{ T('btnDelete') }}</button>
        </td>
      </tr>
      <tr v-if="!entries.length"><td :colspan="span()" class="empty">{{ T('noEntries') }}</td></tr>
    </tbody>
  </table></div>
</template>
