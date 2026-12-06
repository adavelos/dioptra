<script setup>
import { reactive } from 'vue';
import { Store, T, attempt, closeModal } from '../ui.js';
import ModalShell from '../components/ModalShell.vue';

const props = defineProps({
  kind: { type: String, required: true },
  ledgerId: { type: String, required: true },
  entryId: { type: String, default: null }
});
const client = props.kind === 'client';
const ledger = client ? Store.clientLedger(props.ledgerId) : Store.partnerLedger(props.ledgerId);
const e0 = props.entryId && ledger ? ledger.entries.find(x => x.id === props.entryId) : null;
const amt = k => (e0 && Number(e0[k] || 0)) || '';
const v = reactive({
  date: e0?.date || '', reason: e0?.reason || '',
  invoiceDebit: amt('invoiceDebit'), invoiceCredit: amt('invoiceCredit'),
  cashDebit: amt('cashDebit'), cashCredit: amt('cashCredit')
});

async function save() {
  if (!await attempt(() => e0 ? Store.updateEntry(props.kind, props.ledgerId, e0.id, { ...v })
                              : Store.addEntry(props.kind, props.ledgerId, { ...v }))) return;
  closeModal();
}
</script>

<template>
  <ModalShell :title="e0 ? T('titleEditEntry') : client ? T('titleNewClientEntry') : T('titleNewPartnerEntry')"
              :sub="client ? T('subClientEntry') : T('subPartnerEntry')">
    <form id="f" class="fgrid" @submit.prevent="save">
      <div class="field"><span class="lbl">{{ T('lblDate') }}</span>
        <input type="date" name="date" v-model="v.date" required></div>
      <div class="field"><input name="reason" :placeholder="T('phDescription')" v-model="v.reason" required></div>
      <div class="field"><input type="number" step="0.01" name="invoiceDebit" :placeholder="T('phInvDebit')" v-model="v.invoiceDebit"></div>
      <div class="field"><input type="number" step="0.01" name="invoiceCredit" :placeholder="T('phInvCredit')" v-model="v.invoiceCredit"></div>
      <div class="field"><input type="number" step="0.01" name="cashDebit" :placeholder="T('phCashDebit')" v-model="v.cashDebit"></div>
      <div class="field"><input type="number" step="0.01" name="cashCredit" :placeholder="T('phCashCredit')" v-model="v.cashCredit"></div>
      <div class="note" v-if="e0">{{ T('noteEntryEdit') }}</div>
      <div class="actions"><button type="button" class="btn" @click="closeModal">{{ T('btnCancel') }}</button>
        <button class="btn btn-primary">{{ e0 ? T('btnSaveChanges') : T('btnRecordEntry') }}</button></div>
    </form>
  </ModalShell>
</template>
