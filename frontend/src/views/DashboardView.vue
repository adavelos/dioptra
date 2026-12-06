<script setup>
/* The portfolio: headline figures, margin per project, and what needs attention. */
import { Store, T, derive, money, openProject, pct, showProject, sumOf, terms } from '../ui.js';
import MarginBar from '../components/MarginBar.vue';
import StatStrip from '../components/StatStrip.vue';

const d = derive(() => {
  const all = Store.projects().map(p => ({ p, pos: Store.projectPosition(p) }));
  const pos = all.map(x => x.pos);
  const rev = sumOf(pos, 'revenue'), com = sumOf(pos, 'committed'), mar = rev - com;
  const risky = all.filter(x => Store.band(x.pos.marginPct) !== 'pos').sort((a, b) => a.pos.marginPct - b.pos.marginPct);
  return {
    all, risky,
    stats: [
      { l: T('statContractedRevenueD'), v: money(rev), n: T('noteProjectsClients', { n: Store.projects().length, js: terms().js, clients: Store.clients().length }) },
      { l: T('statCommittedCost'), v: money(com), n: T('noteCommitmentsN', { n: Store.commitments().length }) },
      { l: T('statProjectedMargin'), v: money(mar), n: T('noteMarginOfRevenue', { pct: pct(rev ? mar / rev * 100 : 0) }), tone: Store.band(rev ? mar / rev * 100 : 0) },
      { l: T('statNetWorkingCapital'), v: money(sumOf(pos, 'receivable') - sumOf(pos, 'payable')), n: T('noteReceivableLessPayable') }
    ]
  };
});
</script>

<template>
  <StatStrip :items="d.stats" />
  <section class="panel">
    <div class="panel-head"><div><h3>{{ T('marginByJ', { j: terms().j }) }}</h3><p>{{ T('marginByJSub') }}</p></div></div>
    <div class="scroll"><table>
      <thead><tr><th>{{ terms().J }}</th><th>{{ T('colClient') }}</th><th class="r">{{ T('colRevenue') }}</th><th class="r">{{ T('colCommitted') }}</th>
        <th>{{ T('colMarginShort') }}</th><th class="r">{{ T('colStatus') }}</th></tr></thead>
      <tbody>
        <tr v-for="{ p, pos } in d.all" :key="p.id" class="rowlink" @click="showProject(p.id)">
          <td><div class="t-strong">{{ p.title }}</div><div class="t-sub"><span class="code">{{ p.code }}</span></div></td>
          <td>{{ Store.client(p.employerId)?.name || T('dash') }}</td>
          <td class="r">{{ money(pos.revenue) }}</td><td class="r">{{ money(pos.committed) }}</td>
          <td><MarginBar :pos="pos" /></td>
          <td class="r"><span class="chip" :class="Store.band(pos.marginPct)">{{ Store.bandLabel(Store.band(pos.marginPct)) }}</span></td>
        </tr>
        <tr v-if="!d.all.length"><td colspan="6" class="empty">{{ T('noJs', { js: terms().js }) }}</td></tr>
      </tbody>
    </table></div>
  </section>
  <section class="panel">
    <div class="panel-head"><div><h3>{{ T('needsAttention') }}</h3>
      <p>{{ d.risky.length ? T('needsAttentionSub', { n: d.risky.length, j: d.risky.length === 1 ? terms().j : terms().js }) : T('allHealthySub', { j: terms().j }) }}</p></div></div>
    <div class="scroll" v-if="d.risky.length"><table>
      <thead><tr><th>{{ terms().J }}</th><th class="r">{{ T('colMarginShort') }}</th><th class="r">{{ T('colCommitted') }}</th><th class="r">{{ T('colLeftToCommit') }}</th><th class="r"></th></tr></thead>
      <tbody>
        <tr v-for="{ p, pos } in d.risky" :key="p.id">
          <td class="t-strong">{{ p.title }}</td>
          <td class="r" :class="'v-' + Store.band(pos.marginPct)">{{ pct(pos.marginPct) }}</td>
          <td class="r">{{ money(pos.committed) }}</td>
          <td class="r">{{ money(pos.margin) }}</td>
          <td class="r"><button class="btn btn-sm" @click="openProject(p.id)">{{ T('reviewArrow') }}</button></td>
        </tr>
      </tbody>
    </table></div>
    <div class="empty" v-else>{{ T('nothingFlagged') }}</div>
  </section>
</template>
