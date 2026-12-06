<script setup>
/* The shell: the rail, the page head, the open screen, and the dialog host.
   Screens and dialogs are components; this file only routes between them. */
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { Api } from './api.js';
import {
  I18N, Store, T, attempt, clearSelection, closeModal, derive, go, open, terms, ui
} from './ui.js';
import Modal from './components/Modal.vue';
import ProjectsView from './views/ProjectsView.vue';
import CommitmentsView from './views/CommitmentsView.vue';
import ClientsView from './views/ClientsView.vue';
import PartnersView from './views/PartnersView.vue';
import PartnerCommitmentsView from './views/PartnerCommitmentsView.vue';
import ClientLedgersView from './views/ClientLedgersView.vue';
import PartnerLedgersView from './views/PartnerLedgersView.vue';
import DashboardView from './views/DashboardView.vue';

const VIEWS = {
  projects: ProjectsView, commitments: CommitmentsView, clients: ClientsView, partners: PartnersView,
  'partner-commitments': PartnerCommitmentsView, 'client-ledgers': ClientLedgersView,
  'partner-ledgers': PartnerLedgersView, dashboard: DashboardView
};
const view = computed(() => VIEWS[ui.route] || ProjectsView);

/* ── page chrome ─────────────────────────────────────────────────────── */
const META = {
  projects: () => [terms().Js, T('metaProjectsSub', { j: terms().j })],
  commitments: () => [T('metaCommitmentsTitle'), T('metaCommitmentsSub', { j: terms().j })],
  clients: () => [T('metaClientsTitle'), T('metaClientsSub', { j: terms().j })],
  partners: () => [T('metaPartnersTitle'), T('metaPartnersSub')],
  'partner-commitments': () => [T('metaPartnerCmtsTitle'), T('metaPartnerCmtsSub', { js: terms().js })],
  'client-ledgers': () => [T('metaClientLedgersTitle'), T('metaClientLedgersSub', { j: terms().j })],
  'partner-ledgers': () => [T('metaPartnerLedgersTitle'), T('metaPartnerLedgersSub')],
  dashboard: () => [T('metaDashboardTitle'), T('metaDashboardSub', { js: terms().js })]
};
const chrome = derive(() => {
  const proj = ui.route === 'commitments' ? Store.project(ui.openProjectId) : null;
  const part = ui.route === 'partner-commitments' ? Store.partner(ui.openPartnerId) : null;
  const [title, sub] = (META[ui.route] || META.projects)();
  return { proj, part, title: proj ? proj.title : part ? part.name : title, sub };
});
const tally = derive(() => ({
  projects: Store.projects().length, clients: Store.clients().length, partners: Store.partners().length,
  cled: Store.clientLedgers().length, pled: Store.partnerLedgers().length
}));
const pools = derive(() => ({ locations: Store.locationPool(), taxOffices: Store.taxOfficePool() }));
const isActive = route => ui.route === route
  || (ui.route === 'commitments' && route === 'projects')
  || (ui.route === 'partner-commitments' && route === 'partners');

function nav(route) {
  if (route === 'projects') ui.filterClientId = null;
  go(route);
}
function back(route) {
  if (route === 'projects') ui.filterClientId = null;
  go(route);
}

/* ── page actions ────────────────────────────────────────────────────── */
async function openProjectLedger() {
  /* One ledger per project, created on first visit rather than erroring. The
     call returns the refreshed workspace, so the ledger is read back from the
     store rather than from a return value. */
  if (!await attempt(() => Store.ensureClientLedger(ui.openProjectId))) return;
  const ledger = Store.clientLedgerOf(ui.openProjectId);
  if (!ledger) return alert(T('alertLedgerNotOpened'));
  ui.allClientLedgers = false; ui.openClientLedgerId = ledger.id; go('client-ledgers');
}

/* ── workspace and language ──────────────────────────────────────────── */
async function setMode(mode) {
  if (mode === Store.mode) return;
  Store.setMode(mode);
  ui.mode = mode;
  /* only the active workspace is held in memory: pull the other one in */
  if (!await attempt(() => Api.reload())) return;
  clearSelection();
  go('projects');
}
function setLang(lang) {
  if (!I18N.setLang(lang)) return;
  document.documentElement.setAttribute('lang', lang);
  ui.lang = lang;
}

/* ── tools ───────────────────────────────────────────────────────────── */
const importFile = ref(null);

function toggleTheme() {
  const el = document.documentElement;
  const dark = el.getAttribute('data-theme') === 'dark'
    || (!el.hasAttribute('data-theme') && matchMedia('(prefers-color-scheme:dark)').matches);
  el.setAttribute('data-theme', dark ? 'light' : 'dark');
}
function exportJson() {
  const blob = new Blob([JSON.stringify(Store.serialize(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (Store.mode === 'ypiresies' ? 'services' : 'projects') + '-data.json';
  a.click(); URL.revokeObjectURL(a.href);
}
/* Goes through the server, not Store.load: loading into memory alone would
   look like a successful import until the next page load, when it vanished. */
function importJson(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const r = new FileReader();
  r.onload = async () => {
    let payload;
    try { payload = JSON.parse(r.result); }
    catch { return alert(T('alertBadJson')); }
    if (!confirm(T('confirmImport'))) return;
    if (!await attempt(() => Api.import(payload))) return;
    clearSelection(); go('projects');
  };
  r.readAsText(file);
}
async function resetWorkspace() {
  if (!confirm(T('confirmReset'))) return;
  if (!await attempt(() => Store.reset())) return;
  clearSelection(); go('projects');
}
/* Replaces the workspace, rather than adding to it: sample data carries its
   own ids and codes, and merging it into real records would collide. */
async function loadSampleData() {
  if (!confirm(T('confirmSample'))) return;
  if (!await attempt(() => Api.import(Store.sample(Store.mode)))) return;
  clearSelection(); go('projects');
}

/* ── keyboard ────────────────────────────────────────────────────────── */
function onKey(e) {
  if (e.key !== 'Escape' || !ui.modal) return;
  /* Escape dismisses an open month picker before it dismisses the dialog */
  if (document.querySelector('.mpick-pop:not([hidden])')) return;
  closeModal();
}
onMounted(async () => {
  document.documentElement.setAttribute('lang', I18N.lang);
  document.addEventListener('keydown', onKey);
  /* Empty is the default state: nothing is seeded. */
  await attempt(() => Api.init());
});
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));

const roleLabel = computed(() => T({ admin: 'roleAdmin', editor: 'roleEditor', reader: 'roleReader' }[ui.me.role]));
</script>

<template>
  <div class="app">
    <nav class="rail">
      <div class="rail-brand">
        <div>
          <div class="mark">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M3 20h18M6 20V9l6-5 6 5v11M9.5 20v-5h5v5"/>
            </svg>
            <h1>Dioptra</h1>
          </div>
          <div class="sub">{{ T('appSub') }}</div>
        </div>
        <div class="seg" id="langSeg">
          <button v-for="l in [['en','EN'],['el','ΕΛ']]" :key="l[0]" :data-lang="l[0]"
                  :aria-pressed="String(ui.lang === l[0])" @click="setLang(l[0])">{{ l[1] }}</button>
        </div>
      </div>

      <div class="rail-group">
        <div class="lbl">{{ T('groupDelivery') }}</div>
        <button class="nav-item" data-route="projects" :aria-current="isActive('projects') ? 'page' : null" @click="nav('projects')">
          <span>{{ terms().Js }}</span><span class="tally" data-tally="projects">{{ tally.projects }}</span></button>
        <button class="nav-item" data-route="clients" :aria-current="isActive('clients') ? 'page' : null" @click="nav('clients')">
          <span>{{ T('navClients') }}</span><span class="tally" data-tally="clients">{{ tally.clients }}</span></button>
        <button class="nav-item" data-route="partners" :aria-current="isActive('partners') ? 'page' : null" @click="nav('partners')">
          <span>{{ T('navPartners') }}</span><span class="tally" data-tally="partners">{{ tally.partners }}</span></button>
      </div>

      <div class="rail-group">
        <div class="lbl">{{ T('groupLedgers') }}</div>
        <button class="nav-item" data-route="client-ledgers" :aria-current="isActive('client-ledgers') ? 'page' : null" @click="nav('client-ledgers')">
          <span>{{ T('navClientLedgers') }}</span><span class="tally" data-tally="cled">{{ tally.cled }}</span></button>
        <button class="nav-item" data-route="partner-ledgers" :aria-current="isActive('partner-ledgers') ? 'page' : null" @click="nav('partner-ledgers')">
          <span>{{ T('navPartnerLedgers') }}</span><span class="tally" data-tally="pled">{{ tally.pled }}</span></button>
      </div>

      <div class="rail-group">
        <div class="lbl">{{ T('groupReview') }}</div>
        <button class="nav-item" data-route="dashboard" :aria-current="isActive('dashboard') ? 'page' : null" @click="nav('dashboard')">
          <span>{{ T('navDashboard') }}</span></button>
      </div>

      <div class="rail-foot">
        <div class="seg" id="modeSeg">
          <button data-mode="erga" :aria-pressed="String(ui.mode === 'erga')" @click="setMode('erga')">{{ T('modeErga') }}</button>
          <button data-mode="ypiresies" :aria-pressed="String(ui.mode === 'ypiresies')" @click="setMode('ypiresies')">{{ T('modeYpiresies') }}</button>
        </div>
        <button class="btn" id="feedbackBtn" @click="open('feedback')">{{ T('btnFeedback') }}</button>
        <div class="tools" id="tools" v-if="ui.ready">
          <button class="tool" id="themeBtn" :title="T('titleTheme')" @click="toggleTheme">◐</button>
          <button class="tool" id="exportBtn" :title="T('titleExport')" @click="exportJson">↓</button>
          <template v-if="ui.me.isAdmin">
            <button class="tool" id="importBtn" :title="T('titleImport')" @click="importFile.click()">↑</button>
            <button class="tool" id="backupBtn" :title="T('titleBackup')" @click="Api.backup()">⛃</button>
            <button v-if="ui.me.dev" class="tool" id="sampleBtn" :title="T('titleSample')" @click="loadSampleData">⛁</button>
            <button class="tool danger" id="resetBtn" :title="T('titleReset')" @click="resetWorkspace">✕</button>
            <input type="file" id="importFile" ref="importFile" accept="application/json" style="display:none" @change="importJson">
          </template>
        </div>
        <div class="who" v-if="ui.ready">
          <span>{{ T('signedInAs', { user: ui.me.user }) }} · {{ roleLabel }}</span>
          <span class="mono" id="buildStamp">{{ T('buildLabel', { build: ui.me.build }) }}</span>
        </div>
      </div>
    </nav>

    <main class="main">
      <div class="readonly" v-if="ui.ready && !ui.me.canWrite">{{ T('readOnlyBanner') }}</div>
      <header class="page-head">
        <div>
          <div class="eyebrow" id="eyebrow">
            <template v-if="chrome.proj">
              <button class="crumb" @click="back('projects')">{{ T('crumbBack', { label: terms().Js }) }}</button>
              <span class="code">{{ chrome.proj.code }}</span>
            </template>
            <template v-else-if="chrome.part">
              <button class="crumb" @click="back('partners')">{{ T('crumbBack', { label: T('navPartners') }) }}</button>
              <span class="code">{{ I18N.categoryLabel(chrome.part.category) || T('partnerFallback') }}</span>
            </template>
            <span v-else class="lbl">{{ ui.mode === 'ypiresies' ? T('workspaceServices') : T('workspaceProjects') }}</span>
          </div>
          <h2 id="pageTitle">{{ chrome.title }}</h2>
          <p id="pageSub">{{ chrome.sub }}</p>
        </div>
        <div class="toolbar" id="pageActions" v-if="ui.me.canWrite">
          <button v-if="ui.route === 'projects'" class="btn btn-primary" data-act="new-project"
                  @click="open('projectForm')">{{ T('actNewJ', { j: terms().j }) }}</button>
          <template v-if="ui.route === 'commitments'">
            <button class="btn" data-act="edit-open-project" @click="open('projectForm', { id: ui.openProjectId })">{{ T('actEditJ', { j: terms().j }) }}</button>
            <button class="btn" data-act="open-project-ledger" @click="openProjectLedger">{{ T('actClientLedger') }}</button>
            <button class="btn btn-primary" data-act="new-commitment" @click="open('commitmentForm')">{{ T('actAssignPartner') }}</button>
          </template>
          <button v-if="ui.route === 'clients'" class="btn btn-primary" data-act="new-client"
                  @click="open('clientForm')">{{ T('actNewClient') }}</button>
          <button v-if="ui.route === 'partners'" class="btn btn-primary" data-act="new-partner"
                  @click="open('partnerForm')">{{ T('actNewPartner') }}</button>
          <button v-if="ui.route === 'partner-commitments'" class="btn" data-act="edit-open-partner"
                  @click="open('partnerForm', { id: ui.openPartnerId })">{{ T('actEditPartner') }}</button>
        </div>
      </header>
      <div class="content" id="root">
        <component :is="view" v-if="ui.ready" />
      </div>
    </main>
  </div>

  <Modal />

  <!-- Rebuilt with the books, so newly typed values are offered next time. -->
  <datalist id="dlLocations"><option v-for="v in pools.locations" :key="v" :value="v" /></datalist>
  <datalist id="dlTaxOffices"><option v-for="v in pools.taxOffices" :key="v" :value="v" /></datalist>
</template>
