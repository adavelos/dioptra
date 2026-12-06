<script setup>
/* The home screen: every project, its client, revenue, committed cost and margin. */
import { Store, T, derive, match, money, openProject, showClient, showProject, terms, ui } from '../ui.js';
import MarginBar from '../components/MarginBar.vue';
import SearchBox from '../components/SearchBox.vue';

const fc = derive(() => ui.filterClientId ? Store.client(ui.filterClientId) : null);
const rows = derive(() => Store.projects()
  .filter(p => match(ui.q.projects, [p.code, p.title, p.location, Store.client(p.employerId)?.name]))
  .filter(p => !fc.value || p.employerId === fc.value.id)
  .map(p => {
    const pos = Store.projectPosition(p);
    return { p, c: Store.client(p.employerId), pos, b: Store.band(pos.marginPct) };
  }));
</script>

<template>
  <section class="panel">
    <div class="panel-head">
      <div><h3>{{ T('registerJ', { J: terms().J }) }}</h3><p>{{ T('registerJSub', { j: terms().j }) }}</p></div>
      <div class="toolbar">
        <span class="filter-chip" v-if="fc">{{ T('clientFilterChip', { name: fc.name }) }}
          <button :title="T('clearFilter')" @click="ui.filterClientId = null">✕</button></span>
        <SearchBox name="projects" :placeholder="T('searchProjects', { js: terms().js })" />
      </div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>{{ T('colCode') }}</th><th>{{ terms().J }}</th><th>{{ T('colClient') }}</th>
        <th class="r">{{ T('colRevenue') }}</th><th class="r">{{ T('colCommitted') }}</th><th>{{ T('colMargin') }}</th>
        <th class="r">{{ T('colStatus') }}</th><th class="r">{{ T('colCmts') }}</th><th class="r">{{ T('colOpen') }}</th></tr></thead>
      <tbody>
        <tr v-for="{ p, c, pos, b } in rows" :key="p.id" class="rowlink" @click="showProject(p.id)">
          <td><span class="code">{{ p.code }}</span></td>
          <td><div class="t-strong">{{ p.title }}</div><div class="t-sub">{{ p.location || T('dash') }} · {{ Store.periodText(p) }}</div></td>
          <td><button class="btn-link" @click.stop="showClient(c?.id)">{{ c?.name || T('dash') }}</button></td>
          <td class="r">{{ money(pos.revenue) }}</td>
          <td class="r">{{ money(pos.committed) }}</td>
          <td><MarginBar :pos="pos" /></td>
          <td class="r"><span class="chip" :class="b">{{ Store.bandLabel(b) }}</span></td>
          <td class="r"><span class="num">{{ pos.count }}</span></td>
          <td class="r"><button class="btn btn-sm" @click.stop="openProject(p.id)">{{ T('commitmentsArrow') }}</button></td>
        </tr>
        <tr v-if="!rows.length"><td colspan="9" class="empty">{{ T('noJsMatch', { js: terms().js }) }}</td></tr>
      </tbody>
    </table></div>
  </section>
</template>
