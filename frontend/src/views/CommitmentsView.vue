<script setup>
/* One project's commitments: each partner engaged on it, at its agreed value. */
import { watchEffect } from 'vue';
import {
  I18N, Store, T, attempt, closeModal, derive, go, match, money2, open, openPartnerLedger, pct,
  showClient, showPartner, terms, ui
} from '../ui.js';
import StatStrip from '../components/StatStrip.vue';
import SearchBox from '../components/SearchBox.vue';

const p = derive(() => Store.project(ui.openProjectId));
watchEffect(() => { if (!p.value) go('projects'); });

const head = derive(() => {
  if (!p.value) return null;
  const pos = Store.projectPosition(p.value), b = Store.band(pos.marginPct);
  return {
    c: Store.client(p.value.employerId),
    stats: [
      { l: T('statContractedRevenue'), v: money2(pos.revenue), n: T('noteInvoicedCash') },
      { l: T('statCommittedCost'), v: money2(pos.committed), n: T('noteCommittedCost', { count: pos.count, pct: pct(pos.use) }) },
      { l: T('statProjectedMargin'), v: money2(pos.margin), n: T('noteMarginBand', { pct: pct(pos.marginPct), band: Store.bandLabel(b) }), tone: b },
      { l: T('statPayable'), v: money2(pos.payable), n: T('notePayable') }
    ]
  };
});
const rows = derive(() => !p.value ? [] : Store.commitmentsOf(p.value.id)
  .filter(x => match(ui.q.commitments, [x.code, x.scope, x.type, I18N.typeLabel(x.type), Store.partner(x.partnerId)?.name]))
  .map(x => ({ x, pt: Store.partner(x.partnerId), q: Store.commitmentPosition(x) })));

/* Each one states what else goes with it before it asks: the partner ledger and its entries. */
async function del(id) {
  const c = Store.commitment(id); if (!c) return;
  const pos = Store.commitmentPosition(c);
  const n = pos.ledger ? pos.ledger.entries.length : 0;
  const also = n ? T('alsoLedgerEntries', { n, entry: n === 1 ? T('entryWord') : T('entriesWord') }) : '';
  if (!confirm(T('confirmDeleteCommitment', { code: c.code, also }))) return;
  if (!await attempt(() => Store.deleteCommitment(id))) return;
  closeModal();
  /* the open ledger may have just been destroyed */
  if (pos.ledger && ui.openPartnerLedgerId === pos.ledger.id) ui.openPartnerLedgerId = null;
}
</script>

<template>
  <template v-if="p && head">
    <section class="tblock">
      <div class="cell"><span class="lbl">{{ T('cellClient') }}</span>
        <button class="btn-link" @click="showClient(head.c?.id)">{{ head.c?.name || T('dash') }}</button></div>
      <div class="cell"><span class="lbl">{{ T('cellLocation') }}</span><span class="v">{{ p.location || T('dash') }}</span></div>
      <div class="cell"><span class="lbl">{{ T('cellPeriod') }}</span><span class="v mono">{{ Store.periodText(p) }}</span></div>
      <div class="cell"><span class="lbl">{{ T('cellDuration') }}</span><span class="v">{{ Store.durationText(p) }}</span></div>
    </section>
    <StatStrip :items="head.stats" />
    <section class="panel">
      <div class="panel-head">
        <div><h3>{{ T('panelCommitments') }}</h3><p>{{ T('panelCommitmentsSub') }}</p></div>
        <div class="toolbar"><SearchBox name="commitments" :placeholder="T('searchCommitments')" />
          <button v-if="ui.me.canWrite" class="btn btn-primary" data-act="new-commitment" @click="open('commitmentForm')">{{ T('actAssignPartner') }}</button></div>
      </div>
      <div class="scroll"><table>
        <thead><tr><th>{{ T('colCode') }}</th><th>{{ T('colPartner') }}</th><th v-html="T('colTypeScope')"></th>
          <th class="r">{{ T('colAgreed') }}</th><th class="r">{{ T('colBilled') }}</th><th class="r">{{ T('colPaid') }}</th>
          <th class="r">{{ T('colOutstanding') }}</th><th class="r">{{ T('colLeftToBill') }}</th><th class="r">{{ T('colLedger') }}</th></tr></thead>
        <tbody>
          <tr v-for="{ x, pt, q } in rows" :key="x.id">
            <td><span class="code">{{ x.code }}</span></td>
            <td><button class="btn-link" @click="showPartner(pt?.id)">{{ pt?.name || T('dash') }}</button>
              <div class="t-sub">{{ I18N.categoryLabel(pt?.category) || T('dash') }}</div></td>
            <td><span class="chip">{{ I18N.typeLabel(x.type) }}</span><div class="t-sub">{{ x.scope || T('dash') }}</div></td>
            <td class="r">{{ money2(q.agreed) }}</td>
            <td class="r">{{ money2(q.billed) }}</td>
            <td class="r">{{ money2(q.paid) }}</td>
            <td class="r" :class="{ 'v-warn': q.outstanding > 0 }">{{ money2(q.outstanding) }}</td>
            <td class="r" :class="{ 'v-neg': q.overrun }">{{ money2(q.remaining) }}</td>
            <td class="r nowrap">
              <button v-if="q.ledger" class="btn btn-sm" @click="openPartnerLedger(q.ledger.id)">{{ T('ledgerArrow') }}</button>
              <span v-else class="t-sub">{{ T('dash') }}</span>
              <template v-if="ui.me.canWrite">
                <button class="btn btn-sm" @click="open('commitmentForm', { id: x.id })">{{ T('btnEdit') }}</button>
                <button class="btn btn-sm btn-danger" @click="del(x.id)">{{ T('btnDelete') }}</button>
              </template>
            </td>
          </tr>
          <tr v-if="!rows.length"><td colspan="9" class="empty">{{ T('noCommitmentsYet', { j: terms().j }) }}
            <button v-if="ui.me.canWrite" class="btn btn-sm btn-primary" data-act="new-commitment" @click="open('commitmentForm')">{{ T('actAssignPartner') }}</button></td></tr>
        </tbody>
      </table></div>
    </section>
  </template>
</template>
