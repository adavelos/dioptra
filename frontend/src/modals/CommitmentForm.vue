<script setup>
/* Assign a partner to the open project, or edit a commitment. Editing never
   moves a commitment to another project: money is already recorded against
   the one it has. Partner, terms and value are editable; where it hangs is not. */
import { onMounted, reactive } from 'vue';
import { I18N, Store, T, attempt, closeModal, open, terms, ui } from '../ui.js';
import ModalShell from '../components/ModalShell.vue';

const props = defineProps({ id: { type: String, default: null } });
const c = props.id ? Store.commitment(props.id) : null;
const p = Store.project(c ? c.projectId : ui.openProjectId);
const partners = Store.partners();
const existing = p ? Store.commitmentsOf(p.id).length : 0;
const v = reactive({
  partnerId: c?.partnerId || partners[0]?.id || '', type: c?.type || I18N.typeKeys()[0],
  agreedAmount: c ? Number(c.agreedAmount || 0) : '', scope: c?.scope || '', startDate: c?.startDate || ''
});

/* A commitment needs a partner to name, so offer to create one rather than
   dead-ending on an alert. */
onMounted(() => {
  if (!p) return closeModal();
  if (!partners.length) {
    if (confirm(T('confirmNoPartners'))) open('partnerForm');
    else closeModal();
  }
});

async function save() {
  if (!await attempt(() => c ? Store.updateCommitment(c.id, { ...v })
                             : Store.createCommitment({ ...v, projectId: p.id }))) return;
  closeModal();
}
</script>

<template>
  <ModalShell v-if="p && partners.length" :title="c ? T('titleEditCode', { code: c.code }) : T('titleAssignPartner')"
              :sub="c ? T('subCommitmentEdit', { title: p.title, j: terms().j }) : T('subCommitmentNew', { title: p.title, j: terms().j })">
    <form id="f" class="fgrid" @submit.prevent="save">
      <div class="field wide"><span class="lbl">{{ T('lblPartner') }}</span>
        <select name="partnerId" v-model="v.partnerId">
          <option v-for="x in partners" :key="x.id" :value="x.id">{{ T('optPartner', { name: x.name, category: I18N.categoryLabel(x.category) }) }}</option>
        </select></div>
      <div class="field"><span class="lbl">{{ T('lblType') }}</span>
        <select name="type" v-model="v.type">
          <option v-for="k in I18N.typeKeys()" :key="k" :value="k">{{ I18N.typeLabel(k) }}</option>
        </select></div>
      <div class="field"><input type="number" step="0.01" min="0" name="agreedAmount" :placeholder="T('phAgreedValue')" v-model="v.agreedAmount" required></div>
      <div class="field wide"><input name="scope" :placeholder="T('phScope')" v-model="v.scope"></div>
      <div class="field"><span class="lbl">{{ T('lblStartDate') }}</span>
        <input type="date" name="startDate" v-model="v.startDate"></div>
      <div class="note">{{ c
        ? T('noteCommitmentEdit', { j: terms().j })
        : existing
        ? T('noteCommitmentExisting', { j: terms().j, n: existing, commitment: existing === 1 ? T('commitmentWord') : T('commitmentsWord') })
        : T('noteCommitmentFirst', { j: terms().j }) }}</div>
      <div class="actions"><button type="button" class="btn" @click="closeModal">{{ T('btnCancel') }}</button>
        <button class="btn btn-primary">{{ c ? T('btnSaveChanges') : T('btnCreateCommitment') }}</button></div>
    </form>
  </ModalShell>
</template>
