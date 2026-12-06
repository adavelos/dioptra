<script setup>
/* Every partner, with what it was engaged for, has billed, and is still owed. */
import { I18N, Store, T, derive, match, money, openPartner, showPartner, sumOf, terms, ui } from '../ui.js';
import SearchBox from '../components/SearchBox.vue';

const rows = derive(() => Store.partners()
  .filter(p => match(ui.q.partners, [p.name, p.category, I18N.categoryLabel(p.category), p.afm, p.email, p.phone, p.doy]))
  .map(p => {
    const held = Store.commitmentsForPartner(p.id);
    const cs = held.map(Store.commitmentPosition);
    const billed = sumOf(cs, 'billed');
    return { p, n: cs.length, nProj: new Set(held.map(c => c.projectId)).size,
             agreed: sumOf(cs, 'agreed'), billed, out: billed - sumOf(cs, 'paid') };
  }));
</script>

<template>
  <section class="panel">
    <div class="panel-head">
      <div><h3>{{ T('registerPartner') }}</h3><p>{{ T('registerPartnerSub') }}</p></div>
      <div class="toolbar"><SearchBox name="partners" :placeholder="T('searchPartners')" /></div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>{{ T('colPartner') }}</th><th>{{ T('colCategory') }}</th><th>{{ T('colContact') }}</th><th class="r">{{ T('statCommitments') }}</th>
        <th class="r">{{ T('colAgreed') }}</th><th class="r">{{ T('colBilled') }}</th><th class="r">{{ T('colOutstanding') }}</th><th class="r">{{ T('colOpen') }}</th></tr></thead>
      <tbody>
        <tr v-for="r in rows" :key="r.p.id" class="rowlink" @click="showPartner(r.p.id)">
          <td><div class="t-strong">{{ r.p.name }}</div><div class="t-sub">{{ r.p.address || T('dash') }}</div></td>
          <td><span class="chip">{{ I18N.categoryLabel(r.p.category) || T('dash') }}</span></td>
          <td><div style="font-size:12.5px">{{ r.p.phone || T('dash') }}</div><div class="t-sub">{{ r.p.email || T('dash') }}</div></td>
          <td class="r"><span class="num">{{ r.n }}</span><div class="t-sub">{{ T('onNJs', { n: r.nProj, j: r.nProj === 1 ? terms().j : terms().js }) }}</div></td>
          <td class="r">{{ money(r.agreed) }}</td>
          <td class="r">{{ money(r.billed) }}</td>
          <td class="r" :class="{ 'v-warn': r.out > 0 }">{{ money(r.out) }}</td>
          <td class="r"><button class="btn btn-sm" @click.stop="openPartner(r.p.id)">{{ T('commitmentsArrow') }}</button></td>
        </tr>
        <tr v-if="!rows.length"><td colspan="8" class="empty">{{ T('noPartnersMatch') }}</td></tr>
      </tbody>
    </table></div>
  </section>
</template>
