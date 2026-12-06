<script setup>
import {
  I18N, Store, T, attempt, clearSelection, closeModal, derive, go, money, open, openPartner, sumOf, terms, ui
} from '../ui.js';
import ModalShell from '../components/ModalShell.vue';

const props = defineProps({ id: { type: String, required: true } });
const v = derive(() => {
  const p = Store.partner(props.id);
  if (!p) return null;
  const cs = Store.commitmentsForPartner(p.id).map(x => ({ x, z: Store.commitmentPosition(x), pr: Store.project(x.projectId) }));
  const z = cs.map(c => c.z);
  const billed = sumOf(z, 'billed');
  return { p, cs, agreed: sumOf(z, 'agreed'), billed, out: billed - sumOf(z, 'paid') };
});
const facts = derive(() => v.value && [
  [T('factCategory'), I18N.categoryLabel(v.value.p.category)], [T('factAddress'), v.value.p.address],
  [T('factPhone'), v.value.p.phone], [T('factEmail'), v.value.p.email],
  [T('factVat'), v.value.p.afm, true], [T('factTaxOffice'), v.value.p.doy]
]);

async function del() {
  const p = Store.partner(props.id); if (!p) return;
  if (!confirm(T('confirmDeleteNamed', { name: p.name }))) return;
  if (!await attempt(() => Store.deletePartner(p.id))) return;
  closeModal(); clearSelection(); go('partners');
}
</script>

<template>
  <ModalShell v-if="v" :title="v.p.name" :sub="T('subPartnerRecord')">
    <template #actions v-if="ui.me.canWrite">
      <button class="btn btn-sm btn-danger" @click="del">{{ T('btnDelete') }}</button>
      <button class="btn btn-sm btn-primary" @click="open('partnerForm', { id })">{{ T('btnEdit') }}</button>
    </template>
    <div class="facts">
      <div class="fact" v-for="[l, val, mono] in facts" :key="l"><span class="lbl">{{ l }}</span><span class="v" :class="{ mono }">{{ val || T('dash') }}</span></div>
    </div>
    <span class="lbl sec-lbl">{{ T('secExposure') }}</span>
    <div class="stats">
      <div class="stat"><span class="lbl">{{ T('statCommitments') }}</span><span class="val">{{ v.cs.length }}</span></div>
      <div class="stat"><span class="lbl">{{ T('colAgreed') }}</span><span class="val">{{ money(v.agreed) }}</span></div>
      <div class="stat"><span class="lbl">{{ T('colBilled') }}</span><span class="val">{{ money(v.billed) }}</span></div>
      <div class="stat"><span class="lbl">{{ T('colOutstanding') }}</span><span class="val" :class="{ 'v-warn': v.out > 0 }">{{ money(v.out) }}</span></div>
    </div>
    <span class="lbl sec-lbl">{{ T('secCommitments') }}</span>
    <div class="scroll"><table>
      <thead><tr><th>{{ T('colCode') }}</th><th>{{ terms().J }}</th><th class="r">{{ T('colAgreed') }}</th><th class="r">{{ T('colBilled') }}</th></tr></thead>
      <tbody>
        <tr v-for="{ x, z, pr } in v.cs" :key="x.id">
          <td><span class="code">{{ x.code }}</span></td>
          <td>{{ pr?.title || T('dash') }}<div class="t-sub">{{ x.scope || T('dash') }}</div></td>
          <td class="r">{{ money(z.agreed) }}</td>
          <td class="r" :class="{ 'v-neg': z.overrun }">{{ money(z.billed) }}</td>
        </tr>
        <tr v-if="!v.cs.length"><td colspan="4" class="empty">{{ T('noCommitmentsHeld') }}</td></tr>
      </tbody>
    </table></div>
    <div class="actions">
      <button class="btn" @click="openPartner(id)">{{ T('openCommitmentsArrow') }}</button>
    </div>
  </ModalShell>
</template>
