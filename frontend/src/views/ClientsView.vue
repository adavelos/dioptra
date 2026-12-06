<script setup>
/* Every client, with the revenue, margin and receivable of its projects. */
import { Store, T, derive, match, money, showClient, showClientProjects, sumOf, terms, ui } from '../ui.js';
import SearchBox from '../components/SearchBox.vue';

const rows = derive(() => Store.clients()
  .filter(c => match(ui.q.clients, [c.name, c.afm, c.email, c.phone, c.address, c.doy]))
  .map(c => {
    const ps = Store.projectsOf(c.id).map(Store.projectPosition);
    const rev = sumOf(ps, 'revenue'), mar = sumOf(ps, 'margin');
    return { c, n: ps.length, rev, mar, recv: sumOf(ps, 'receivable'), b: Store.band(rev ? mar / rev * 100 : 0) };
  }));
</script>

<template>
  <section class="panel">
    <div class="panel-head">
      <div><h3>{{ T('registerClient') }}</h3><p>{{ T('registerClientSub', { j: terms().j }) }}</p></div>
      <div class="toolbar"><SearchBox name="clients" :placeholder="T('searchClients')" /></div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>{{ T('colClient') }}</th><th>{{ T('colVatOffice') }}</th><th>{{ T('colContact') }}</th><th class="r">{{ terms().Js }}</th>
        <th class="r">{{ T('colRevenue') }}</th><th class="r">{{ T('colMarginShort') }}</th><th class="r">{{ T('statReceivable') }}</th><th class="r">{{ T('colOpen') }}</th></tr></thead>
      <tbody>
        <tr v-for="r in rows" :key="r.c.id" class="rowlink" @click="showClient(r.c.id)">
          <td><div class="t-strong">{{ r.c.name }}</div><div class="t-sub">{{ r.c.address || T('dash') }}</div></td>
          <td><div class="num" style="font-size:12px">{{ r.c.afm || T('dash') }}</div><div class="t-sub">{{ r.c.doy || T('dash') }}</div></td>
          <td><div style="font-size:12.5px">{{ r.c.phone || T('dash') }}</div><div class="t-sub">{{ r.c.email || T('dash') }}</div></td>
          <td class="r"><span class="num">{{ r.n }}</span></td>
          <td class="r">{{ money(r.rev) }}</td>
          <td class="r" :class="'v-' + r.b">{{ money(r.mar) }}</td>
          <td class="r" :class="{ 'v-warn': r.recv > 0 }">{{ money(r.recv) }}</td>
          <td class="r"><button class="btn btn-sm" @click.stop="showClientProjects(r.c.id)">{{ T('jsArrow', { Js: terms().Js }) }}</button></td>
        </tr>
        <tr v-if="!rows.length"><td colspan="8" class="empty">{{ T('noClientsMatch') }}</td></tr>
      </tbody>
    </table></div>
  </section>
</template>
