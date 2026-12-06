<script setup>
import { reactive } from 'vue';
import { Store, T, attempt, closeModal, showClient } from '../ui.js';
import ModalShell from '../components/ModalShell.vue';
import ClientFields from '../components/ClientFields.vue';

const props = defineProps({ id: { type: String, default: null } });
const c = props.id ? Store.client(props.id) : null;
const FIELDS = ['name', 'address', 'phone', 'email', 'afm', 'doy'];
const v = reactive(Object.fromEntries(FIELDS.map(k => [k, c?.[k] || ''])));

async function save() {
  if (!await attempt(() => c ? Store.updateClient(c.id, { ...v }) : Store.createClient({ ...v }))) return;
  c ? showClient(c.id) : closeModal();
}
</script>

<template>
  <ModalShell :title="c ? T('titleEdit', { name: c.name }) : T('titleNewClient')" :sub="c ? T('subUpdateClient') : T('subNewClient')">
    <form id="f" class="fgrid" @submit.prevent="save">
      <ClientFields :model="v" />
      <div class="actions">
        <button type="button" class="btn" @click="c ? showClient(c.id) : closeModal()">{{ T('btnCancel') }}</button>
        <button class="btn btn-primary">{{ c ? T('btnSaveChanges') : T('btnSaveClient') }}</button></div>
    </form>
  </ModalShell>
</template>
