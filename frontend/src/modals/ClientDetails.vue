<script setup>
import {
  Store, T, attempt, clearSelection, closeModal, derive, go, money, open, showClientProjects, showProject, sumOf, terms, ui
} from '../ui.js';
import ModalShell from '../components/ModalShell.vue';

const props = defineProps({ id: { type: String, required: true } });
const v = derive(() => {
  const c = Store.client(props.id);
  if (!c) return null;
  const ps = Store.projectsOf(c.id).map(p => ({ p, pos: Store.projectPosition(p) }));
  const pos = ps.map(x => x.pos);
  return { c, ps, revenue: sumOf(pos, 'revenue'), received: sumOf(pos, 'received'), receivable: sumOf(pos, 'receivable') };
});
const facts = derive(() => v.value && [
  [T('factAddress'), v.value.c.address], [T('factPhone'), v.value.c.phone], [T('factEmail'), v.value.c.email],
  [T('factVat'), v.value.c.afm, true], [T('factTaxOffice'), v.value.c.doy]
]);

async function del() {
  const c = Store.client(props.id); if (!c) return;
  if (!confirm(T('confirmDeleteNamed', { name: c.name }))) return;
  if (!await attempt(() => Store.deleteClient(c.id))) return;
  closeModal(); clearSelection(); go('clients');
}
</script>

<template>
  <ModalShell v-if="v" :title="v.c.name" :sub="T('subClientRecord')">
    <template #actions v-if="ui.me.canWrite">
      <button class="btn btn-sm btn-danger" @click="del">{{ T('btnDelete') }}</button>
      <button class="btn btn-sm btn-primary" @click="open('clientForm', { id })">{{ T('btnEdit') }}</button>
    </template>
    <div class="facts">
      <div class="fact" v-for="[l, val, mono] in facts" :key="l"><span class="lbl">{{ l }}</span><span class="v" :class="{ mono }">{{ val || T('dash') }}</span></div>
    </div>
    <span class="lbl sec-lbl">{{ T('secPortfolio') }}</span>
    <div class="stats">
      <div class="stat"><span class="lbl">{{ terms().Js }}</span><span class="val">{{ v.ps.length }}</span></div>
      <div class="stat"><span class="lbl">{{ T('colRevenue') }}</span><span class="val">{{ money(v.revenue) }}</span></div>
      <div class="stat"><span class="lbl">{{ T('statReceived') }}</span><span class="val">{{ money(v.received) }}</span></div>
      <div class="stat"><span class="lbl">{{ T('statReceivable') }}</span><span class="val">{{ money(v.receivable) }}</span></div>
    </div>
    <span class="lbl sec-lbl">{{ terms().Js }}</span>
    <div class="scroll"><table>
      <thead><tr><th>{{ terms().J }}</th><th class="r">{{ T('colRevenue') }}</th><th class="r">{{ T('colMarginShort') }}</th><th class="r"></th></tr></thead>
      <tbody>
        <tr v-for="{ p, pos } in v.ps" :key="p.id">
          <td><div class="t-strong">{{ p.title }}</div><div class="t-sub"><span class="code">{{ p.code }}</span> · {{ Store.periodText(p) }}</div></td>
          <td class="r">{{ money(pos.revenue) }}</td>
          <td class="r" :class="'v-' + Store.band(pos.marginPct)">{{ money(pos.margin) }}</td>
          <td class="r"><button class="btn btn-sm" @click="showProject(p.id)">{{ T('btnDetails') }}</button></td>
        </tr>
        <tr v-if="!v.ps.length"><td colspan="4" class="empty">{{ T('noJsYet', { js: terms().js }) }}</td></tr>
      </tbody>
    </table></div>
    <div class="actions">
      <button class="btn" @click="showClientProjects(id)">{{ T('openJsArrow', { Js: terms().Js }) }}</button>
    </div>
  </ModalShell>
</template>
