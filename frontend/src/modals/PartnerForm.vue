<script setup>
import { reactive } from 'vue';
import { I18N, Store, T, attempt, closeModal, showPartner } from '../ui.js';
import ModalShell from '../components/ModalShell.vue';

const props = defineProps({ id: { type: String, default: null } });
const p = props.id ? Store.partner(props.id) : null;
const FIELDS = ['name', 'address', 'phone', 'email', 'afm', 'doy', 'identityNo'];
const v = reactive({ ...Object.fromEntries(FIELDS.map(k => [k, p?.[k] || ''])),
                     category: p?.category || I18N.categoryKeys()[0] });

async function save() {
  if (!await attempt(() => p ? Store.updatePartner(p.id, { ...v }) : Store.createPartner({ ...v }))) return;
  p ? showPartner(p.id) : closeModal();
}
</script>

<template>
  <ModalShell :title="p ? T('titleEdit', { name: p.name }) : T('titleNewPartner')" :sub="p ? T('subUpdatePartner') : T('subNewPartner')">
    <form id="f" class="fgrid" @submit.prevent="save">
      <div class="field wide"><input name="name" :placeholder="T('phName')" v-model="v.name" required></div>
      <div class="field"><span class="lbl">{{ T('lblCategory') }}</span>
        <select name="category" v-model="v.category">
          <option v-for="k in I18N.categoryKeys()" :key="k" :value="k">{{ I18N.categoryLabel(k) }}</option>
        </select></div>
      <div class="field"><input name="address" :placeholder="T('phAddress')" v-model="v.address"></div>
      <div class="field"><input name="phone" :placeholder="T('phPhone')" v-model="v.phone"></div>
      <div class="field"><input type="email" name="email" :placeholder="T('phEmail')" v-model="v.email"></div>
      <div class="field"><input name="afm" :placeholder="T('phVat')" v-model="v.afm"></div>
      <div class="field"><input name="doy" list="dlTaxOffices" :placeholder="T('phTaxOffice')" v-model="v.doy"></div>
      <div class="actions">
        <button type="button" class="btn" @click="p ? showPartner(p.id) : closeModal()">{{ T('btnCancel') }}</button>
        <button class="btn btn-primary">{{ p ? T('btnSaveChanges') : T('btnSavePartner') }}</button></div>
    </form>
  </ModalShell>
</template>
