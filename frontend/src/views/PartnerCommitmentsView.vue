<script setup>
/* One partner's commitments, across every project that engages it. */
import { watchEffect } from 'vue';
import {
  I18N, Store, T, derive, go, match, money2, openPartnerLedger, pct, showProject, sumOf, terms, ui
} from '../ui.js';
import StatStrip from '../components/StatStrip.vue';
import SearchBox from '../components/SearchBox.vue';

const p = derive(() => Store.partner(ui.openPartnerId));
watchEffect(() => { if (!p.value) go('partners'); });

const stats = derive(() => {
  if (!p.value) return [];
  const cs = Store.commitmentsForPartner(p.value.id), q = cs.map(Store.commitmentPosition);
  const agreed = sumOf(q, 'agreed'), billed = sumOf(q, 'billed'), paid = sumOf(q, 'paid');
  return [
    { l: T('statCommitments'), v: String(cs.length), n: T('noteOnNJs', { n: new Set(cs.map(c => c.projectId)).size, js: terms().js }) },
    { l: T('statAgreedValue'), v: money2(agreed), n: T('noteAgreedValue') },
    { l: T('statBilledToYou'), v: money2(billed), n: T('noteBilledPct', { pct: pct(agreed ? billed / agreed * 100 : 0) }) },
    { l: T('statOutstanding'), v: money2(billed - paid), n: T('noteBilledNotPaid'), tone: (billed - paid) > 0 ? 'warn' : '' }
  ];
});
const rows = derive(() => !p.value ? [] : Store.commitmentsForPartner(p.value.id)
  .filter(x => match(ui.q.partnerCmts, [x.code, x.scope, x.type, I18N.typeLabel(x.type), Store.project(x.projectId)?.title]))
  .map(x => ({ x, pr: Store.project(x.projectId), cl: Store.client(x.employerId), z: Store.commitmentPosition(x) })));
</script>

<template>
  <template v-if="p">
    <section class="tblock">
      <div class="cell"><span class="lbl">{{ T('cellCategory') }}</span><span class="v">{{ I18N.categoryLabel(p.category) || T('dash') }}</span></div>
      <div class="cell"><span class="lbl">{{ T('cellVat') }}</span><span class="v mono">{{ p.afm || T('dash') }}</span></div>
      <div class="cell"><span class="lbl">{{ T('cellTaxOffice') }}</span><span class="v">{{ p.doy || T('dash') }}</span></div>
      <div class="cell"><span class="lbl">{{ T('cellContact') }}</span><span class="v">{{ p.phone || T('dash') }}</span></div>
    </section>
    <StatStrip :items="stats" />
    <section class="panel">
      <div class="panel-head">
        <div><h3>{{ T('panelCommitmentsHeld') }}</h3><p>{{ T('panelCommitmentsHeldSub') }}</p></div>
        <div class="toolbar"><SearchBox name="partnerCmts" :placeholder="T('searchJsScope', { js: terms().js })" /></div>
      </div>
      <div class="scroll"><table>
        <thead><tr><th>{{ T('colCode') }}</th><th>{{ terms().J }}</th><th v-html="T('colTypeScope')"></th><th class="r">{{ T('colAgreed') }}</th>
          <th class="r">{{ T('colBilled') }}</th><th class="r">{{ T('colPaid') }}</th><th class="r">{{ T('colOutstanding') }}</th><th class="r">{{ T('colLedger') }}</th></tr></thead>
        <tbody>
          <tr v-for="{ x, pr, cl, z } in rows" :key="x.id">
            <td><span class="code">{{ x.code }}</span></td>
            <td><button class="btn-link" @click="showProject(pr?.id)">{{ pr?.title || T('dash') }}</button>
              <div class="t-sub">{{ cl?.name || T('dash') }}</div></td>
            <td><span class="chip">{{ I18N.typeLabel(x.type) }}</span><div class="t-sub">{{ x.scope || T('dash') }}</div></td>
            <td class="r">{{ money2(z.agreed) }}</td>
            <td class="r">{{ money2(z.billed) }}</td>
            <td class="r">{{ money2(z.paid) }}</td>
            <td class="r" :class="{ 'v-warn': z.outstanding > 0 }">{{ money2(z.outstanding) }}</td>
            <td class="r"><button v-if="z.ledger" class="btn btn-sm" @click="openPartnerLedger(z.ledger.id)">{{ T('ledgerArrow') }}</button>
              <span v-else class="t-sub">{{ T('dash') }}</span></td>
          </tr>
          <tr v-if="!rows.length"><td colspan="8" class="empty">{{ T('noCommitmentsHeld') }}</td></tr>
        </tbody>
      </table></div>
    </section>
  </template>
</template>
