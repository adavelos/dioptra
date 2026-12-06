<script setup>
/* Partner ledgers: one per commitment. Credits are what the partner billed, debits what was paid. */
import { Store, T, derive, match, money, money2, open, showPartner, showProject, terms, ui } from '../ui.js';
import SearchBox from '../components/SearchBox.vue';
import SummaryBoxes from '../components/SummaryBoxes.vue';
import EntryTable from '../components/EntryTable.vue';

const ctx = l => {
  const c = Store.commitment(l.commitmentId);
  return { c, partner: Store.partner(c?.partnerId), project: Store.project(c?.projectId) };
};
const items = derive(() => Store.partnerLedgers().filter(l => {
  const x = ctx(l); return match(ui.q.pled, [l.code, x.c?.code, x.c?.scope, x.partner?.name, x.project?.title]);
}));
const sel = derive(() => ui.allPartnerLedgers ? null
  : (Store.partnerLedger(ui.openPartnerLedgerId) || items.value[0] || null));
const picks = derive(() => items.value.map(l => ({ l, x: ctx(l), total: Store.totals(l.entries).total })));
const all = derive(() => {
  const rows = items.value.flatMap(l => {
    const x = ctx(l);
    return l.entries.map(e => ({ ...e, _ctx: `${x.partner?.name || T('dash')} · ${x.project?.title || T('dash')}` }));
  }).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return { rows, totals: Store.totals(rows) };
});
const detail = derive(() => {
  if (!sel.value) return null;
  const x = ctx(sel.value);
  return { ...x, q: x.c ? Store.commitmentPosition(x.c) : null, totals: Store.totals(sel.value.entries) };
});
const pick = id => { ui.allPartnerLedgers = false; ui.openPartnerLedgerId = id; };
</script>

<template>
  <div class="split">
    <div class="picker">
      <SearchBox name="pled" :placeholder="T('searchPartnersCmts')" />
      <label class="ck"><input type="checkbox" v-model="ui.allPartnerLedgers"> {{ T('consolidateAll') }}</label>
      <button v-for="p in picks" :key="p.l.id" class="pick" :aria-current="String(!ui.allPartnerLedgers && sel?.id === p.l.id)" @click="pick(p.l.id)">
        <span class="nm">{{ p.x.partner?.name || p.l.code }}</span>
        <span class="mt"><span>{{ p.x.project?.title || T('dash') }}</span><span class="amt">{{ money(-p.total) }}</span></span>
      </button>
      <div v-if="!picks.length" class="empty">{{ T('noLedgers') }}</div>
    </div>
    <div>
      <section class="panel" v-if="ui.allPartnerLedgers && items.length">
        <div class="panel-head"><div><h3>{{ T('consolidatedTitle', { n: items.length }) }}</h3>
          <p>{{ T('consolidatedPartnerSub') }}</p></div></div>
        <SummaryBoxes :totals="all.totals" :label="T('boxNetPosition')" />
        <EntryTable :entries="all.rows" kind="partner" :extra-col="T('partnerAndJ', { J: terms().J })" />
      </section>
      <section class="panel" v-else-if="sel && detail">
        <div class="panel-head">
          <div><h3>{{ detail.partner?.name || T('partnerLedgerFallback') }}</h3><p>{{ T('partnerLedgerSub') }}</p></div>
          <div class="toolbar"><span class="chip acc">{{ sel.code }}</span>
            <button class="btn" @click="showPartner(detail.partner?.id)">{{ T('btnPartner') }}</button>
            <button class="btn" @click="showProject(detail.project?.id)">{{ terms().J }}</button>
            <button v-if="ui.me.canWrite" class="btn btn-primary" @click="open('entryForm', { kind: 'partner', ledgerId: sel.id })">{{ T('btnNewEntry') }}</button></div>
        </div>
        <div class="tblock" style="border-left:none;border-right:none;border-radius:0">
          <div class="cell"><span class="lbl">{{ T('cellCommitment') }}</span><span class="v mono">{{ detail.c?.code || T('dash') }}</span></div>
          <div class="cell"><span class="lbl">{{ T('cellType') }}</span><span class="v">{{ detail.c?.type || T('dash') }}</span></div>
          <div class="cell"><span class="lbl">{{ terms().J }}</span><span class="v">{{ detail.project?.title || T('dash') }}</span></div>
          <div class="cell"><span class="lbl">{{ T('cellAgreedValue') }}</span><span class="v mono">{{ money2(detail.q?.agreed || 0) }}</span></div>
        </div>
        <SummaryBoxes :totals="detail.totals" :label="T('boxNetPosition')" />
        <div class="panel-body" v-if="detail.q && detail.q.overrun"><span class="chip neg">{{ T('chipOverrun') }}</span>
          <span style="font-size:12.5px;color:var(--muted);margin-left:8px">{{ T('overrunNote', { billed: money2(detail.q.billed), agreed: money2(detail.q.agreed), over: money2(-detail.q.remaining) }) }}</span></div>
        <EntryTable :entries="sel.entries" kind="partner" :ledger-id="sel.id" />
      </section>
      <section class="panel" v-else><div class="empty">{{ T('noLedgerSelected') }}</div></section>
    </div>
  </div>
</template>
