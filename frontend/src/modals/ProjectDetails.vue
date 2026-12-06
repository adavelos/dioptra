<script setup>
import {
  I18N, Store, T, attempt, clearSelection, closeModal, derive, go, money, money2, open, openProject,
  pct, showClient, terms, ui
} from '../ui.js';
import ModalShell from '../components/ModalShell.vue';

const props = defineProps({ id: { type: String, required: true } });
const v = derive(() => {
  const p = Store.project(props.id);
  if (!p) return null;
  const pos = Store.projectPosition(p);
  return {
    p, pos, b: Store.band(pos.marginPct), c: Store.client(p.employerId),
    cs: Store.commitmentsOf(p.id).map(x => ({ x, q: Store.commitmentPosition(x), pt: Store.partner(x.partnerId) }))
  };
});

/* Opens the project's commitments page, then the form on top of it, so the
   user lands somewhere that makes sense whether they cancel or save. */
function assignPartner() { openProject(props.id); open('commitmentForm'); }

/* Cascades, exactly as the schema does: its commitments, both kinds of ledger
   and every entry underneath. So the count is said out loud before asking. */
async function del() {
  const p = Store.project(props.id); if (!p) return;
  const n = Store.commitmentsOf(p.id).length;
  const also = n ? T('alsoCommitments', { n, commitment: n === 1 ? T('commitmentWord') : T('commitmentsWord') }) : '';
  if (!confirm(T('confirmDeleteProject', { title: p.title, also }))) return;
  if (!await attempt(() => Store.deleteProject(p.id))) return;
  closeModal(); clearSelection(); go('projects');
}
</script>

<template>
  <ModalShell v-if="v" :title="v.p.title" :sub="T('subProjectRecord', { J: terms().J })">
    <template #actions v-if="ui.me.canWrite">
      <button class="btn btn-sm btn-danger" @click="del">{{ T('btnDelete') }}</button>
      <button class="btn btn-sm btn-primary" @click="open('projectForm', { id })">{{ T('btnEdit') }}</button>
    </template>
    <div class="facts">
      <div class="fact"><span class="lbl">{{ T('factJCode', { J: terms().J }) }}</span><span class="v mono">{{ v.p.code }}</span></div>
      <div class="fact"><span class="lbl">{{ T('factClient') }}</span>
        <span class="v"><button class="btn-link" @click="showClient(v.c?.id)">{{ v.c?.name || T('dash') }}</button></span></div>
      <div class="fact"><span class="lbl">{{ T('factLocation') }}</span><span class="v">{{ v.p.location || T('dash') }}</span></div>
      <div class="fact"><span class="lbl">{{ T('factPeriod') }}</span><span class="v mono">{{ Store.periodText(v.p) }}</span></div>
      <div class="fact"><span class="lbl">{{ T('factDuration') }}</span><span class="v">{{ Store.durationText(v.p) }}</span></div>
      <div class="fact"><span class="lbl">{{ T('factContractedInvoiced') }}</span><span class="v mono">{{ money2(v.p.agreedInvoice) }}</span></div>
      <div class="fact"><span class="lbl">{{ T('factContractedCash') }}</span><span class="v mono">{{ money2(v.p.agreedCash) }}</span></div>
      <div class="fact"><span class="lbl">{{ T('factContractedRevenue') }}</span><span class="v mono">{{ money2(v.pos.revenue) }}</span></div>
    </div>
    <span class="lbl sec-lbl">{{ T('secPosition') }}</span>
    <div class="stats">
      <div class="stat"><span class="lbl">{{ T('colCommitted') }}</span><span class="val">{{ money(v.pos.committed) }}</span><span class="note">{{ T('noteCommitmentsN', { n: v.cs.length }) }}</span></div>
      <div class="stat"><span class="lbl">{{ T('colMarginShort') }}</span><span class="val" :class="'v-' + v.b">{{ money(v.pos.margin) }}</span><span class="note">{{ pct(v.pos.marginPct) }} · {{ Store.bandLabel(v.b) }}</span></div>
      <div class="stat"><span class="lbl">{{ T('statReceivable') }}</span><span class="val">{{ money(v.pos.receivable) }}</span><span class="note">{{ T('noteInvoicedNotReceived') }}</span></div>
      <div class="stat"><span class="lbl">{{ T('statPayableShort') }}</span><span class="val">{{ money(v.pos.payable) }}</span><span class="note">{{ T('noteBilledNotPaid2') }}</span></div>
    </div>
    <span class="lbl sec-lbl">{{ T('secCommitments') }}</span>
    <div class="scroll"><table>
      <thead><tr><th>{{ T('colCode') }}</th><th>{{ T('colPartner') }}</th><th>{{ T('lblType') }}</th><th class="r">{{ T('colAgreed') }}</th><th class="r">{{ T('colBilled') }}</th></tr></thead>
      <tbody>
        <tr v-for="{ x, q, pt } in v.cs" :key="x.id">
          <td><span class="code">{{ x.code }}</span></td>
          <td>{{ pt?.name || T('dash') }}<div class="t-sub">{{ x.scope || T('dash') }}</div></td>
          <td><span class="chip">{{ I18N.typeLabel(x.type) }}</span></td>
          <td class="r">{{ money(q.agreed) }}</td>
          <td class="r" :class="{ 'v-neg': q.overrun }">{{ money(q.billed) }}</td>
        </tr>
        <tr v-if="!v.cs.length"><td colspan="5" class="empty">{{ T('noPartnersAssigned') }}</td></tr>
      </tbody>
    </table></div>
    <div class="actions">
      <button class="btn" @click="openProject(id)">{{ T('openCommitmentsArrow') }}</button>
      <button v-if="ui.me.canWrite" class="btn btn-primary" @click="assignPartner">{{ T('actAssignPartner') }}</button>
    </div>
  </ModalShell>
</template>
