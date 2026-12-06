<script setup>
/* Create or edit a project: a client picked or created in place, a location
   from the lookup, a month-range period, and the contracted value. */
import { computed, nextTick, reactive, ref } from 'vue';
import { Store, T, attempt, closeModal, money2, norm, showProject, terms } from '../ui.js';
import ModalShell from '../components/ModalShell.vue';
import ClientFields from '../components/ClientFields.vue';
import MonthPicker from '../components/MonthPicker.vue';

const props = defineProps({ id: { type: String, default: null } });
const p = props.id ? Store.project(props.id) : null;
const clients = Store.clients();

const v = reactive({ title: p?.title || '', location: p?.location || '' });
const nc = reactive({ name: '', address: '', phone: '', email: '', afm: '', doy: '' });
const clientSel = ref(p ? p.employerId : (clients[0]?.id || '__new'));
const newClient = computed(() => clientSel.value === '__new');
const periodStart = ref(p?.periodStart || '');
const periodEnd = ref(p?.periodEnd || '');
const inv = ref(p ? Number(p.agreedInvoice || 0) : 0);
const cash = ref(p ? Number(p.agreedCash || 0) : 0);
const form = ref(null);

const period = computed(() => {
  const a = periodStart.value, b = periodEnd.value;
  if (!a || !b) return { warn: false, text: T('hintPickBoth') };
  if (b < a) return { warn: true, text: T('hintOrder') };
  const n = Store.monthSpan(a, b);
  return { warn: false, text: `${Store.monthLabel(a)} – ${Store.monthLabel(b)} · ${n} ${n === 1 ? T('monthWord') : T('monthWords')}` };
});
const revenue = computed(() => money2(Number(inv.value || 0) + Number(cash.value || 0)));

async function useNew() {
  clientSel.value = '__new';
  await nextTick();
  form.value?.querySelector('[name="nc_name"]')?.focus();
}
function useExisting() {
  if (!clients.length) return alert(T('alertNoClients'));
  clientSel.value = clients[0].id;
}

async function save() {

  /* Creating the client in place: it must succeed before the project is
     written, so a rejected client never leaves a half-saved project.

     A mutation resolves to the refreshed workspace, not to the record it
     wrote: the database mints the id, so the new client is found by the
     name just sent rather than from a return value. */
  let employerId = clientSel.value;
  if (employerId === '__new') {
    if (!await attempt(() => Store.createClient({ ...nc }))) return;
    const created = Store.clients().find(c => norm(c.name) === norm(nc.name));
    if (!created) return alert(T('alertClientNotReadBack'));
    employerId = created.id;
  }
  const data = { title: v.title, employerId, location: v.location,
    periodStart: periodStart.value, periodEnd: periodEnd.value,
    agreedInvoice: inv.value, agreedCash: cash.value };

  if (!await attempt(() => p ? Store.updateProject(p.id, data) : Store.createProject(data))) return;
  p ? showProject(p.id) : closeModal();
}
</script>

<template>
  <ModalShell :title="p ? T('titleEdit', { name: p.title }) : T('titleNewJ', { j: terms().j })"
              :sub="p ? T('subUpdateProject', { j: terms().j }) : T('subNewProject', { j: terms().j })">
    <form id="f" class="fgrid" ref="form" @submit.prevent="save">
      <div class="field wide"><input name="title" :placeholder="T('phJTitle', { J: terms().J })" v-model="v.title" required></div>

      <div class="field wide"><span class="lbl">{{ T('lblClient') }}</span>
        <select name="employerId" id="clientSel" v-model="clientSel" @change="newClient && useNew()">
          <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
          <option value="__new">{{ T('optNewClient') }}</option>
        </select></div>

      <div class="inline-new" id="inlineClient" :style="{ display: newClient ? 'grid' : 'none' }">
        <div class="hd"><span class="lbl">{{ T('newClientHead') }}</span>
          <button type="button" class="btn btn-sm" @click="useExisting">{{ T('btnUseExisting') }}</button></div>
        <ClientFields :model="nc" prefix="nc_" :disabled="!newClient" :required="newClient" />
      </div>

      <div class="field wide"><input name="location" list="dlLocations" :placeholder="T('phLocation')" v-model="v.location"></div>

      <div class="field wide"><span class="lbl">{{ T('lblPeriod') }}</span>
        <div class="duo">
          <div><span class="sub">{{ T('subFirstMonth') }}</span><MonthPicker id="pStart" name="periodStart" v-model="periodStart" /></div>
          <div><span class="sub">{{ T('subLastMonth') }}</span><MonthPicker id="pEnd" name="periodEnd" v-model="periodEnd" /></div>
        </div>
        <div class="readout" id="periodOut" :class="{ warn: period.warn }">
          <span class="v soft" id="periodHint">{{ period.text }}</span></div></div>

      <div class="field wide"><span class="lbl">{{ T('lblContractedValue') }}</span>
        <div class="duo">
          <label><span class="sub">{{ T('subInvoiced') }}</span>
            <input type="number" step="0.01" min="0" name="agreedInvoice" id="aInv" v-model="inv"></label>
          <label><span class="sub">{{ T('subCash') }}</span>
            <input type="number" step="0.01" min="0" name="agreedCash" id="aCash" v-model="cash"></label>
        </div>
        <div class="readout"><span class="v" id="revTot">{{ revenue }}</span></div></div>

      <div class="actions">
        <button type="button" class="btn" @click="p ? showProject(p.id) : closeModal()">{{ T('btnCancel') }}</button>
        <button class="btn btn-primary">{{ p ? T('btnSaveChanges') : T('btnSaveJ', { j: terms().j }) }}</button></div>
    </form>
  </ModalShell>
</template>
