<script setup>
/* Client ledgers: a picker on the left, the chosen ledger (or all of them, consolidated) on the right. */
import { Store, T, derive, match, money, open, showClient, showProject, terms, ui } from '../ui.js';
import SearchBox from '../components/SearchBox.vue';
import SummaryBoxes from '../components/SummaryBoxes.vue';
import EntryTable from '../components/EntryTable.vue';

const items = derive(() => Store.clientLedgers().filter(l => match(ui.q.cled,
  [l.code, Store.project(l.projectId)?.title, Store.client(l.employerId)?.name])));
const sel = derive(() => ui.allClientLedgers ? null
  : (Store.clientLedger(ui.openClientLedgerId) || items.value[0] || null));
const picks = derive(() => items.value.map(l => ({
  l, p: Store.project(l.projectId), c: Store.client(l.employerId), total: Store.totals(l.entries).total
})));
const all = derive(() => {
  const rows = items.value.flatMap(l => {
    const p = Store.project(l.projectId);
    return l.entries.map(e => ({ ...e, _ctx: p?.title || T('dash') }));
  }).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return { rows, totals: Store.totals(rows) };
});
const detail = derive(() => sel.value && {
  p: Store.project(sel.value.projectId), c: Store.client(sel.value.employerId), totals: Store.totals(sel.value.entries)
});
const pick = id => { ui.allClientLedgers = false; ui.openClientLedgerId = id; };
</script>

<template>
  <div class="split">
    <div class="picker">
      <SearchBox name="cled" :placeholder="T('searchLedgers')" />
      <label class="ck"><input type="checkbox" v-model="ui.allClientLedgers"> {{ T('consolidateAll') }}</label>
      <button v-for="x in picks" :key="x.l.id" class="pick" :aria-current="String(!ui.allClientLedgers && sel?.id === x.l.id)" @click="pick(x.l.id)">
        <span class="nm">{{ x.p?.title || x.l.code }}</span>
        <span class="mt"><span>{{ x.c?.name || T('dash') }}</span><span class="amt">{{ money(x.total) }}</span></span>
      </button>
      <div v-if="!picks.length" class="empty">{{ T('noLedgers') }}</div>
    </div>
    <div>
      <section class="panel" v-if="ui.allClientLedgers && items.length">
        <div class="panel-head"><div><h3>{{ T('consolidatedTitle', { n: items.length }) }}</h3>
          <p>{{ T('consolidatedClientSub') }}</p></div></div>
        <SummaryBoxes :totals="all.totals" :label="T('boxNetReceivable')" />
        <EntryTable :entries="all.rows" kind="client" :extra-col="terms().J" />
      </section>
      <section class="panel" v-else-if="sel && detail">
        <div class="panel-head">
          <div><h3>{{ detail.p?.title || T('clientLedgerFallback') }}</h3><p>{{ T('clientLedgerSub') }}</p></div>
          <div class="toolbar"><span class="chip acc">{{ sel.code }}</span>
            <button class="btn" @click="showClient(detail.c?.id)">{{ T('btnClient') }}</button>
            <button class="btn" @click="showProject(detail.p?.id)">{{ terms().J }}</button>
            <button v-if="ui.me.canWrite" class="btn btn-primary" @click="open('entryForm', { kind: 'client', ledgerId: sel.id })">{{ T('btnNewEntry') }}</button></div>
        </div>
        <SummaryBoxes :totals="detail.totals" :label="T('boxReceivable')" />
        <EntryTable :entries="sel.entries" kind="client" :ledger-id="sel.id" />
      </section>
      <section class="panel" v-else><div class="empty">{{ T('noLedgerSelected') }}</div></section>
    </div>
  </div>
</template>
