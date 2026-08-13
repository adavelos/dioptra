/* ══════════════════════════════════════════════════════════════════════════
   app.js — views, forms and wiring
   ══════════════════════════════════════════════════════════════════════════

   The UI layer. It holds no domain data: every record and every derived
   figure comes from Store. What lives here is what the user sees and does —
   which screen is open, what is typed into a search box, how a number is
   formatted for display.

   Screens
     projects            grid, home screen; row → details modal
     commitments         drill-down from one project
     clients             grid; row → details modal
     partners            grid; row → details modal
     partner-commitments drill-down from one partner
     client-ledgers      list + detail
     partner-ledgers     list + detail
     dashboard           portfolio roll-up
   ══════════════════════════════════════════════════════════════════════════ */

'use strict';

/* ── view state — which screen, which record, what is typed ─────────── */
const app = {
  route: 'projects',
  openProjectId: null,
  openPartnerId: null,
  openClientLedgerId: null,
  openPartnerLedgerId: null,
  filterClientId: null,
  allClientLedgers: false,
  allPartnerLedgers: false,
  q: { projects:'', clients:'', partners:'', commitments:'', partnerCmts:'', cled:'', pled:'' }
};

/* ── presentation formatters ────────────────────────────────────────── */
const money  = v => new Intl.NumberFormat('en-IE',
  { style:'currency', currency:'EUR', maximumFractionDigits:0 }).format(Number(v || 0));
const money2 = v => new Intl.NumberFormat('en-IE',
  { style:'currency', currency:'EUR' }).format(Number(v || 0));
const pct = v => (Number(v) || 0).toFixed(1) + '%';
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  m => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[m]));
/* Matches store.js's own name comparison, for finding a record the database
   just minted an id for. */
const norm = s => String(s ?? '').trim().toLowerCase();
const dmy = s => {
  const p = String(s || '').split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : (s || '—');
};

const root = document.getElementById('root');

/* ── shared fragments ───────────────────────────────────────────────── */

/* Committed cost as a share of revenue, with the margin beneath it. */
function marginBar(pos) {
  const b = Store.band(pos.marginPct);
  return `<div class="mbar">
    <div class="mbar-track"><div class="mbar-fill ${b}" style="width:${pos.use.toFixed(1)}%"></div></div>
    <div class="mbar-meta"><span class="v-${b}">${money(pos.margin)}</span><span class="pct">${pct(pos.marginPct)}</span></div>
  </div>`;
}

/* Datalists are rebuilt each render so newly typed values are offered next time. */
function refreshLookups() {
  document.getElementById('dlLocations').innerHTML =
    Store.locationPool().map(v => `<option value="${esc(v)}">`).join('');
  document.getElementById('dlTaxOffices').innerHTML =
    Store.taxOfficePool().map(v => `<option value="${esc(v)}">`).join('');
}

/* Mutations report failure by rejecting; this puts the message in front of
   the user without every call site repeating the same try/catch.

   The `await` is not decoration. Without it a rejected write resolves to a
   truthy promise, the caller carries on as though it succeeded, and the user
   is told nothing — which is precisely how silently-discarded records get
   shipped. Every call site must `await attempt(...)`. */
async function attempt(fn) {
  try { await fn(); return true; }
  catch (err) { alert(err.message); return false; }
}

/* ───────────────────────── page chrome ───────────────────────── */
const META = {
  projects:()=>[Store.terms().Js, `Every ${Store.terms().j} belongs to one client. Click a row for its details; open commitments from the last column.`],
  commitments:()=>['Commitments',`Partners engaged on this ${Store.terms().j}, each at an agreed value. A partner may hold several.`],
  clients:()=>['Clients',`The paying parties. Click a row for details; open their ${Store.terms().j} list from the last column.`],
  partners:()=>['Partners','Subcontractors, suppliers and others. Click a row for details; open their commitments from the last column.'],
  'partner-commitments':()=>['Commitments',`Every commitment this partner holds, across all ${Store.terms().js}.`],
  'client-ledgers':()=>['Client Ledgers',`One ledger per ${Store.terms().j}. Debits are what you invoiced; credits are what the client paid.`],
  'partner-ledgers':()=>['Partner Ledgers','One ledger per commitment. Credits are what the partner billed you; debits are what you paid.'],
  dashboard:()=>['Dashboard',`Portfolio roll-up across all ${Store.terms().js}, clients and partners.`]
};
function setChrome(){
  const t = Store.terms();
  const proj = app.route==='commitments' ? Store.project(app.openProjectId) : null;
  const part = app.route==='partner-commitments' ? Store.partner(app.openPartnerId) : null;
  const [title, sub] = META[app.route]();
  document.getElementById('pageTitle').textContent = proj ? proj.title : part ? part.name : title;
  document.getElementById('pageSub').textContent = sub;

  let eyebrow = `<span class="lbl">${esc(Store.mode==='ypiresies'?'Services workspace':'Projects workspace')}</span>`;
  if(proj) eyebrow = `<button class="crumb" data-back="projects">← ${esc(t.Js)}</button><span class="code">${esc(proj.code)}</span>`;
  if(part) eyebrow = `<button class="crumb" data-back="partners">← Partners</button><span class="code">${esc(part.category||'Partner')}</span>`;
  document.getElementById('eyebrow').innerHTML = eyebrow;

  const A = {
    projects:`<button class="btn btn-primary" data-act="new-project">New ${t.j}</button>`,
    commitments:`<button class="btn" data-act="edit-open-project">Edit ${t.j}</button>
                 <button class="btn" data-act="open-project-ledger">Client ledger</button>
                 <button class="btn btn-primary" data-act="new-commitment">Assign partner</button>`,
    clients:`<button class="btn btn-primary" data-act="new-client">New client</button>`,
    partners:`<button class="btn btn-primary" data-act="new-partner">New partner</button>`,
    'partner-commitments':`<button class="btn" data-act="edit-open-partner">Edit partner</button>`,
    'client-ledgers':'', 'partner-ledgers':'', dashboard:''
  };
  document.getElementById('pageActions').innerHTML = A[app.route] || '';

  document.querySelectorAll('.nav-item').forEach(b=>{
    const active = b.dataset.route===app.route
      || (app.route==='commitments' && b.dataset.route==='projects')
      || (app.route==='partner-commitments' && b.dataset.route==='partners');
    active ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current');
  });
  document.querySelector('[data-nav-label]').textContent = t.Js;
  const tal = {projects:Store.projects().length, clients:Store.clients().length, partners:Store.partners().length,
               cled:Store.clientLedgers().length, pled:Store.partnerLedgers().length};
  document.querySelectorAll('[data-tally]').forEach(el=>el.textContent = tal[el.dataset.tally]);
  document.querySelectorAll('#modeSeg button').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.mode===Store.mode)));
  refreshLookups();
}
function render(){
  setChrome();
  ({projects:viewProjects, commitments:viewCommitments, clients:viewClients, partners:viewPartners,
    'partner-commitments':viewPartnerCommitments,
    'client-ledgers':viewClientLedgers, 'partner-ledgers':viewPartnerLedgers, dashboard:viewDashboard
   }[app.route] || viewProjects)();
}
function go(route){ app.route=route; window.scrollTo(0,0); render(); }

const statStrip = items => `<section class="stats">${items.map(i=>`
  <div class="stat"><span class="lbl">${esc(i.l)}</span>
    <span class="val${i.tone?' v-'+i.tone:''}">${esc(i.v)}</span>
    <span class="note">${esc(i.n)}</span></div>`).join('')}</section>`;
const search = (key, ph) => `<div class="srch"><input placeholder="${esc(ph)}" value="${esc(app.q[key])}" oninput="setQ('${key}',this.value)"></div>`;
const setQ = (k,v) => { app.q[k]=v; render(); };
const match = (q, parts) => !q || parts.filter(Boolean).join(' ').toLowerCase().includes(q.trim().toLowerCase());

/* ───────────────────────── 1. PROJECTS (home) ───────────────────────── */

function viewProjects(){
  const t = Store.terms();
  let list = Store.projects().filter(p=>match(app.q.projects,[p.code,p.title,p.location,Store.client(p.employerId)?.name]));
  const fc = app.filterClientId ? Store.client(app.filterClientId) : null;
  if(fc) list = list.filter(p=>p.employerId===fc.id);

  const rows = list.map(p=>{
    const c = Store.client(p.employerId), pos = Store.projectPosition(p), b = Store.band(pos.marginPct);
    return `<tr class="rowlink" onclick="showProject('${p.id}')">
      <td><span class="code">${esc(p.code)}</span></td>
      <td><div class="t-strong">${esc(p.title)}</div><div class="t-sub">${esc(p.location||'—')} · ${esc(Store.periodText(p))}</div></td>
      <td><button class="btn-link" onclick="event.stopPropagation();showClient('${c?.id}')">${esc(c?.name||'—')}</button></td>
      <td class="r">${money(pos.revenue)}</td>
      <td class="r">${money(pos.committed)}</td>
      <td>${marginBar(pos)}</td>
      <td class="r"><span class="chip ${b}">${Store.bandLabel(b)}</span></td>
      <td class="r"><span class="num">${pos.count}</span></td>
      <td class="r"><button class="btn btn-sm" onclick="event.stopPropagation();openProject('${p.id}')">Commitments →</button></td>
    </tr>`;
  }).join('') || `<tr><td colspan="9" class="empty">No ${t.js} match this view.</td></tr>`;

  root.innerHTML = `<section class="panel">
    <div class="panel-head">
      <div><h3>${esc(t.J)} register</h3>
        <p>Click a row for ${t.j} details. Click a client name for theirs. Commitments open from the last column.</p></div>
      <div class="toolbar">
        ${fc?`<span class="filter-chip">Client: ${esc(fc.name)}<button onclick="app.filterClientId=null;render()" title="Clear filter">✕</button></span>`:''}
        ${search('projects',`Search ${t.js}, clients, locations`)}
      </div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>Code</th><th>${esc(t.J)}</th><th>Client</th><th class="r">Revenue</th>
        <th class="r">Committed</th><th>Projected margin</th><th class="r">Status</th>
        <th class="r">Cmts</th><th class="r">Open</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}
function openProject(id){ app.openProjectId=id; closeModal(); go('commitments'); }

/* ───────────────────────── 2. COMMITMENTS (per project) ───────────────────────── */

function viewCommitments(){
  const t = Store.terms();
  const p = Store.project(app.openProjectId);
  if(!p) return go('projects');
  const c = Store.client(p.employerId), pos = Store.projectPosition(p), b = Store.band(pos.marginPct);

  const rows = Store.commitmentsOf(p.id)
    .filter(x=>match(app.q.commitments,[x.code,x.scope,x.type,Store.partner(x.partnerId)?.name]))
    .map(x=>{
      const pt = Store.partner(x.partnerId), q = Store.commitmentPosition(x);
      return `<tr>
        <td><span class="code">${esc(x.code)}</span></td>
        <td><button class="btn-link" onclick="showPartner('${pt?.id}')">${esc(pt?.name||'—')}</button>
            <div class="t-sub">${esc(pt?.category||'—')}</div></td>
        <td><span class="chip">${esc(x.type)}</span><div class="t-sub">${esc(x.scope||'—')}</div></td>
        <td class="r">${money2(q.agreed)}</td>
        <td class="r">${money2(q.billed)}</td>
        <td class="r">${money2(q.paid)}</td>
        <td class="r ${q.outstanding>0?'v-warn':''}">${money2(q.outstanding)}</td>
        <td class="r ${q.overrun?'v-neg':''}">${money2(q.remaining)}</td>
        <td class="r nowrap">${q.ledger?`<button class="btn btn-sm" onclick="openPartnerLedger('${q.ledger.id}')">Ledger →</button>`:'<span class="t-sub">—</span>'}
          <button class="btn btn-sm" onclick="commitmentForm('${x.id}')">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="delCommitment('${x.id}')">Delete</button></td>
      </tr>`;
    }).join('') || `<tr><td colspan="9" class="empty">No partners assigned to this ${t.j} yet.
      <button class="btn btn-sm btn-primary" data-act="new-commitment">Assign partner</button></td></tr>`;

  root.innerHTML = `
  <section class="tblock">
    <div class="cell"><span class="lbl">Client</span>
      <button class="btn-link" onclick="showClient('${c?.id}')">${esc(c?.name||'—')}</button></div>
    <div class="cell"><span class="lbl">Location</span><span class="v">${esc(p.location||'—')}</span></div>
    <div class="cell"><span class="lbl">Period</span><span class="v mono">${esc(Store.periodText(p))}</span></div>
    <div class="cell"><span class="lbl">Duration</span><span class="v">${esc(Store.durationText(p))}</span></div>
  </section>` +
  statStrip([
    {l:'Contracted revenue', v:money2(pos.revenue), n:'Invoiced + cash agreed with client'},
    {l:'Committed cost', v:money2(pos.committed), n:`${pos.count} commitments · ${pct(pos.use)} of revenue`},
    {l:'Projected margin', v:money2(pos.margin), n:`${pct(pos.marginPct)} · ${Store.bandLabel(b)}`, tone:b},
    {l:'Payable to partners', v:money2(pos.payable), n:'Billed by partners, not yet paid'}
  ]) + `
  <section class="panel">
    <div class="panel-head">
      <div><h3>Commitments</h3><p>A commitment is a partner engaged at an agreed value — a subcontract for work, a purchase order for materials. The same partner may hold more than one.</p></div>
      <div class="toolbar">${search('commitments','Search partners, scope')}
        <button class="btn btn-primary" data-act="new-commitment">Assign partner</button></div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>Code</th><th>Partner</th><th>Type &amp; scope</th><th class="r">Agreed</th>
        <th class="r">Billed</th><th class="r">Paid</th><th class="r">Outstanding</th>
        <th class="r">Left to bill</th><th class="r">Ledger</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}

/* ───────────────────────── 3. CLIENTS ───────────────────────── */

function viewClients(){
  const t = Store.terms();
  const list = Store.clients().filter(c=>match(app.q.clients,[c.name,c.afm,c.email,c.phone,c.address,c.doy]));
  const rows = list.map(c=>{
    const ps = Store.projects().filter(p=>p.employerId===c.id).map(Store.projectPosition);
    const rev = ps.reduce((a,x)=>a+x.revenue,0), recv = ps.reduce((a,x)=>a+x.receivable,0);
    const mar = ps.reduce((a,x)=>a+x.margin,0), b = Store.band(rev?mar/rev*100:0);
    return `<tr class="rowlink" onclick="showClient('${c.id}')">
      <td><div class="t-strong">${esc(c.name)}</div><div class="t-sub">${esc(c.address||'—')}</div></td>
      <td><div class="num" style="font-size:12px">${esc(c.afm||'—')}</div><div class="t-sub">${esc(c.doy||'—')}</div></td>
      <td><div style="font-size:12.5px">${esc(c.phone||'—')}</div><div class="t-sub">${esc(c.email||'—')}</div></td>
      <td class="r"><span class="num">${ps.length}</span></td>
      <td class="r">${money(rev)}</td>
      <td class="r v-${b}">${money(mar)}</td>
      <td class="r ${recv>0?'v-warn':''}">${money(recv)}</td>
      <td class="r"><button class="btn btn-sm" onclick="event.stopPropagation();showClientProjects('${c.id}')">${esc(t.Js)} →</button></td>
    </tr>`;
  }).join('') || `<tr><td colspan="8" class="empty">No clients match this search.</td></tr>`;

  root.innerHTML = `<section class="panel">
    <div class="panel-head">
      <div><h3>Client register</h3><p>Click a row for client details. Their ${t.j} list opens from the last column.</p></div>
      <div class="toolbar">${search('clients','Search clients, VAT number, tax office, email')}</div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>Client</th><th>VAT / Tax office</th><th>Contact</th><th class="r">${esc(t.Js)}</th>
        <th class="r">Revenue</th><th class="r">Margin</th><th class="r">Receivable</th><th class="r">Open</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}
function showClientProjects(id){ closeModal(); app.filterClientId=id; app.q.projects=''; go('projects'); }

/* ───────────────────────── 4. PARTNERS ───────────────────────── */

function viewPartners(){
  const t = Store.terms();
  const list = Store.partners().filter(p=>match(app.q.partners,[p.name,p.category,p.afm,p.email,p.phone,p.doy]));
  const rows = list.map(p=>{
    const cs = Store.commitmentsForPartner(p.id).map(Store.commitmentPosition);
    const agreed = cs.reduce((a,x)=>a+x.agreed,0), billed = cs.reduce((a,x)=>a+x.billed,0);
    const paid = cs.reduce((a,x)=>a+x.paid,0), out = billed-paid;
    const nProj = new Set(Store.commitmentsForPartner(p.id).map(c=>c.projectId)).size;
    return `<tr class="rowlink" onclick="showPartner('${p.id}')">
      <td><div class="t-strong">${esc(p.name)}</div><div class="t-sub">${esc(p.address||'—')}</div></td>
      <td><span class="chip">${esc(p.category||'—')}</span></td>
      <td><div style="font-size:12.5px">${esc(p.phone||'—')}</div><div class="t-sub">${esc(p.email||'—')}</div></td>
      <td class="r"><span class="num">${cs.length}</span><div class="t-sub">on ${nProj} ${nProj===1?t.j:t.js}</div></td>
      <td class="r">${money(agreed)}</td>
      <td class="r">${money(billed)}</td>
      <td class="r ${out>0?'v-warn':''}">${money(out)}</td>
      <td class="r"><button class="btn btn-sm" onclick="event.stopPropagation();openPartner('${p.id}')">Commitments →</button></td>
    </tr>`;
  }).join('') || `<tr><td colspan="8" class="empty">No partners match this search.</td></tr>`;

  root.innerHTML = `<section class="panel">
    <div class="panel-head">
      <div><h3>Partner register</h3><p>Click a row for partner details. Their commitments open from the last column.</p></div>
      <div class="toolbar">${search('partners','Search partners, category, VAT number')}</div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>Partner</th><th>Category</th><th>Contact</th><th class="r">Commitments</th>
        <th class="r">Agreed</th><th class="r">Billed</th><th class="r">Outstanding</th><th class="r">Open</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}
function openPartner(id){ app.openPartnerId=id; closeModal(); go('partner-commitments'); }

function viewPartnerCommitments(){
  const t = Store.terms();
  const p = Store.partner(app.openPartnerId);
  if(!p) return go('partners');
  const cs = Store.commitmentsForPartner(p.id);
  const q = cs.map(Store.commitmentPosition);
  const agreed = q.reduce((a,x)=>a+x.agreed,0), billed = q.reduce((a,x)=>a+x.billed,0), paid = q.reduce((a,x)=>a+x.paid,0);

  const rows = cs.filter(x=>match(app.q.partnerCmts,[x.code,x.scope,x.type,Store.project(x.projectId)?.title]))
    .map(x=>{
      const pr = Store.project(x.projectId), cl = Store.client(x.employerId), z = Store.commitmentPosition(x);
      return `<tr>
        <td><span class="code">${esc(x.code)}</span></td>
        <td><button class="btn-link" onclick="showProject('${pr?.id}')">${esc(pr?.title||'—')}</button>
            <div class="t-sub">${esc(cl?.name||'—')}</div></td>
        <td><span class="chip">${esc(x.type)}</span><div class="t-sub">${esc(x.scope||'—')}</div></td>
        <td class="r">${money2(z.agreed)}</td>
        <td class="r">${money2(z.billed)}</td>
        <td class="r">${money2(z.paid)}</td>
        <td class="r ${z.outstanding>0?'v-warn':''}">${money2(z.outstanding)}</td>
        <td class="r">${z.ledger?`<button class="btn btn-sm" onclick="openPartnerLedger('${z.ledger.id}')">Ledger →</button>`:'<span class="t-sub">—</span>'}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="8" class="empty">No commitments held.</td></tr>';

  root.innerHTML = `
  <section class="tblock">
    <div class="cell"><span class="lbl">Category</span><span class="v">${esc(p.category||'—')}</span></div>
    <div class="cell"><span class="lbl">VAT number</span><span class="v mono">${esc(p.afm||'—')}</span></div>
    <div class="cell"><span class="lbl">Tax office</span><span class="v">${esc(p.doy||'—')}</span></div>
    <div class="cell"><span class="lbl">Contact</span><span class="v">${esc(p.phone||'—')}</span></div>
  </section>` +
  statStrip([
    {l:'Commitments', v:String(cs.length), n:`On ${new Set(cs.map(c=>c.projectId)).size} ${t.js}`},
    {l:'Agreed value', v:money2(agreed), n:'Total committed to this partner'},
    {l:'Billed to you', v:money2(billed), n:pct(agreed?billed/agreed*100:0)+' of agreed'},
    {l:'Outstanding', v:money2(billed-paid), n:'Billed, not yet paid', tone:(billed-paid)>0?'warn':''}
  ]) + `
  <section class="panel">
    <div class="panel-head">
      <div><h3>Commitments held</h3><p>Every engagement with this partner across the portfolio.</p></div>
      <div class="toolbar">${search('partnerCmts',`Search ${t.js}, scope`)}</div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>Code</th><th>${esc(t.J)}</th><th>Type &amp; scope</th><th class="r">Agreed</th>
        <th class="r">Billed</th><th class="r">Paid</th><th class="r">Outstanding</th><th class="r">Ledger</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}

/* ───────────────────────── 5 + 6. LEDGERS ───────────────────────── */

const summaryBoxes = (t, extra) => `<div class="summary">
  <div class="box"><span class="lbl">Invoice debits</span><span class="v">${money2(t.invDr)}</span></div>
  <div class="box"><span class="lbl">Invoice credits</span><span class="v">${money2(t.invCr)}</span></div>
  <div class="box"><span class="lbl">Cash debits</span><span class="v">${money2(t.cashDr)}</span></div>
  <div class="box total"><span class="lbl">${esc(extra)}</span><span class="v">${money2(t.total)}</span></div>
</div>`;

const entryTable = (entries, kind, ledgerId, extraCol) => `<div class="scroll"><table>
  <thead><tr><th>#</th><th>Date</th>${extraCol?`<th>${esc(extraCol)}</th>`:''}<th>Description</th>
    <th class="r">Inv. debit</th><th class="r">Inv. credit</th>
    <th class="r">Cash debit</th><th class="r">Cash credit</th>${ledgerId?'<th></th>':''}</tr></thead>
  <tbody>${entries.map((e,i)=>`<tr>
    <td class="num" style="color:var(--muted)">${i+1}</td>
    <td class="num" style="font-size:12px">${esc(dmy(e.date))}</td>
    ${extraCol?`<td>${esc(e._ctx||'—')}</td>`:''}
    <td>${esc(e.reason)}</td>
    <td class="r">${e.invoiceDebit?money2(e.invoiceDebit):'<span style="color:var(--muted)">—</span>'}</td>
    <td class="r">${e.invoiceCredit?money2(e.invoiceCredit):'<span style="color:var(--muted)">—</span>'}</td>
    <td class="r">${e.cashDebit?money2(e.cashDebit):'<span style="color:var(--muted)">—</span>'}</td>
    <td class="r">${e.cashCredit?money2(e.cashCredit):'<span style="color:var(--muted)">—</span>'}</td>
    ${ledgerId?`<td class="r nowrap">
      <button class="btn btn-sm" onclick="entryForm('${kind}','${ledgerId}','${e.id}')">Edit</button>
      <button class="btn btn-sm btn-danger" onclick="delEntry('${kind}','${ledgerId}','${e.id}')">Delete</button></td>`:''}
  </tr>`).join('') || `<tr><td colspan="${(extraCol?1:0)+(ledgerId?1:0)+7}" class="empty">No entries recorded.</td></tr>`}</tbody>
</table></div>`;

function viewClientLedgers(){
  const t = Store.terms();
  const items = Store.clientLedgers().filter(l=>match(app.q.cled,
    [l.code, Store.project(l.projectId)?.title, Store.client(l.employerId)?.name]));
  const sel = app.allClientLedgers ? null : (Store.clientLedger(app.openClientLedgerId) || items[0] || null);
  if(sel) app.openClientLedgerId = sel.id;

  const picks = items.map(l=>{
    const p = Store.project(l.projectId), c = Store.client(l.employerId), s = Store.totals(l.entries);
    return `<button class="pick" aria-current="${!app.allClientLedgers && sel?.id===l.id}"
      onclick="app.allClientLedgers=false;app.openClientLedgerId='${l.id}';render()">
      <span class="nm">${esc(p?.title||l.code)}</span>
      <span class="mt"><span>${esc(c?.name||'—')}</span><span class="amt">${money(s.total)}</span></span>
    </button>`;
  }).join('') || '<div class="empty">No ledgers.</div>';

  let detail;
  if(app.allClientLedgers && items.length){
    const rows = items.flatMap(l=>{
      const p = Store.project(l.projectId);
      return l.entries.map(e=>({...e,_ctx:p?.title||'—'}));
    }).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    detail = `<section class="panel">
      <div class="panel-head"><div><h3>Consolidated — ${items.length} ledgers</h3>
        <p>Every entry across all client ledgers, in date order.</p></div></div>
      ${summaryBoxes(Store.totals(rows),'Net receivable')}${entryTable(rows,'client',null,t.J)}
    </section>`;
  } else if(sel){
    const p = Store.project(sel.projectId), c = Store.client(sel.employerId);
    detail = `<section class="panel">
      <div class="panel-head">
        <div><h3>${esc(p?.title||'Client ledger')}</h3>
          <p>Debits are what you have invoiced the client; credits are what they have paid.</p></div>
        <div class="toolbar"><span class="chip acc">${esc(sel.code)}</span>
          <button class="btn" onclick="showClient('${c?.id}')">Client</button>
          <button class="btn" onclick="showProject('${p?.id}')">${esc(t.J)}</button>
          <button class="btn btn-primary" onclick="entryForm('client','${sel.id}')">New entry</button></div>
      </div>
      ${summaryBoxes(Store.totals(sel.entries),'Receivable')}${entryTable(sel.entries,'client',sel.id)}
    </section>`;
  } else detail = '<section class="panel"><div class="empty">No ledger selected.</div></section>';

  root.innerHTML = `<div class="split">
    <div class="picker">${search('cled','Search ledgers')}
      <label class="ck"><input type="checkbox" ${app.allClientLedgers?'checked':''}
        onchange="app.allClientLedgers=this.checked;render()"> Consolidate all</label>
      ${picks}</div>
    <div>${detail}</div>
  </div>`;
}

function viewPartnerLedgers(){
  const t = Store.terms();
  const ctx = l => {
    const c = Store.commitment(l.commitmentId);
    return {c, partner:Store.partner(c?.partnerId), project:Store.project(c?.projectId)};
  };
  const items = Store.partnerLedgers().filter(l=>{
    const x = ctx(l); return match(app.q.pled,[l.code,x.c?.code,x.c?.scope,x.partner?.name,x.project?.title]);
  });
  const sel = app.allPartnerLedgers ? null : (Store.partnerLedger(app.openPartnerLedgerId) || items[0] || null);
  if(sel) app.openPartnerLedgerId = sel.id;

  const picks = items.map(l=>{
    const x = ctx(l), s = Store.totals(l.entries);
    return `<button class="pick" aria-current="${!app.allPartnerLedgers && sel?.id===l.id}"
      onclick="app.allPartnerLedgers=false;app.openPartnerLedgerId='${l.id}';render()">
      <span class="nm">${esc(x.partner?.name||l.code)}</span>
      <span class="mt"><span>${esc(x.project?.title||'—')}</span><span class="amt">${money(-s.total)}</span></span>
    </button>`;
  }).join('') || '<div class="empty">No ledgers.</div>';

  let detail;
  if(app.allPartnerLedgers && items.length){
    const rows = items.flatMap(l=>{
      const x = ctx(l);
      return l.entries.map(e=>({...e,_ctx:`${x.partner?.name||'—'} · ${x.project?.title||'—'}`}));
    }).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    detail = `<section class="panel">
      <div class="panel-head"><div><h3>Consolidated — ${items.length} ledgers</h3>
        <p>Every entry across all partner ledgers, in date order.</p></div></div>
      ${summaryBoxes(Store.totals(rows),'Net position')}${entryTable(rows,'partner',null,'Partner · '+t.J)}
    </section>`;
  } else if(sel){
    const x = ctx(sel), q = x.c ? Store.commitmentPosition(x.c) : null;
    detail = `<section class="panel">
      <div class="panel-head">
        <div><h3>${esc(x.partner?.name||'Partner ledger')}</h3>
          <p>Credits are what the partner has billed you; debits are what you have paid them.</p></div>
        <div class="toolbar"><span class="chip acc">${esc(sel.code)}</span>
          <button class="btn" onclick="showPartner('${x.partner?.id}')">Partner</button>
          <button class="btn" onclick="showProject('${x.project?.id}')">${esc(t.J)}</button>
          <button class="btn btn-primary" onclick="entryForm('partner','${sel.id}')">New entry</button></div>
      </div>
      <div class="tblock" style="border-left:none;border-right:none;border-radius:0">
        <div class="cell"><span class="lbl">Commitment</span><span class="v mono">${esc(x.c?.code||'—')}</span></div>
        <div class="cell"><span class="lbl">Type</span><span class="v">${esc(x.c?.type||'—')}</span></div>
        <div class="cell"><span class="lbl">${esc(t.J)}</span><span class="v">${esc(x.project?.title||'—')}</span></div>
        <div class="cell"><span class="lbl">Agreed value</span><span class="v mono">${money2(q?.agreed||0)}</span></div>
      </div>
      ${summaryBoxes(Store.totals(sel.entries),'Net position')}
      ${q&&q.overrun?`<div class="panel-body"><span class="chip neg">Overrun</span>
        <span style="font-size:12.5px;color:var(--muted);margin-left:8px">Billed ${money2(q.billed)} against an agreed ${money2(q.agreed)} — ${money2(-q.remaining)} over.</span></div>`:''}
      ${entryTable(sel.entries,'partner',sel.id)}
    </section>`;
  } else detail = '<section class="panel"><div class="empty">No ledger selected.</div></section>';

  root.innerHTML = `<div class="split">
    <div class="picker">${search('pled','Search partners, commitments')}
      <label class="ck"><input type="checkbox" ${app.allPartnerLedgers?'checked':''}
        onchange="app.allPartnerLedgers=this.checked;render()"> Consolidate all</label>
      ${picks}</div>
    <div>${detail}</div>
  </div>`;
}

/* ───────────────────────── 7. DASHBOARD ───────────────────────── */

function viewDashboard(){
  const t = Store.terms();
  const all = Store.projects().map(p=>({p,pos:Store.projectPosition(p)}));
  const sum = k => all.reduce((a,x)=>a+x.pos[k],0);
  const rev = sum('revenue'), com = sum('committed'), mar = rev-com;
  const risky = all.filter(x=>Store.band(x.pos.marginPct)!=='pos').sort((a,b)=>a.pos.marginPct-b.pos.marginPct);

  root.innerHTML = statStrip([
    {l:'Contracted revenue', v:money(rev), n:`${Store.projects().length} ${t.js} · ${Store.clients().length} clients`},
    {l:'Committed cost', v:money(com), n:`${Store.commitments().length} commitments`},
    {l:'Projected margin', v:money(mar), n:pct(rev?mar/rev*100:0)+' of revenue', tone:Store.band(rev?mar/rev*100:0)},
    {l:'Net working capital', v:money(sum('receivable')-sum('payable')), n:'Receivable less payable'}
  ]) + `
  <section class="panel">
    <div class="panel-head"><div><h3>Margin by ${esc(t.j)}</h3>
      <p>Committed cost as a share of contracted revenue. Anything under 15% margin is flagged.</p></div></div>
    <div class="scroll"><table>
      <thead><tr><th>${esc(t.J)}</th><th>Client</th><th class="r">Revenue</th><th class="r">Committed</th>
        <th>Margin</th><th class="r">Status</th></tr></thead>
      <tbody>${all.map(({p,pos})=>{
        const b = Store.band(pos.marginPct);
        return `<tr class="rowlink" onclick="showProject('${p.id}')">
          <td><div class="t-strong">${esc(p.title)}</div><div class="t-sub"><span class="code">${esc(p.code)}</span></div></td>
          <td>${esc(Store.client(p.employerId)?.name||'—')}</td>
          <td class="r">${money(pos.revenue)}</td><td class="r">${money(pos.committed)}</td>
          <td>${marginBar(pos)}</td><td class="r"><span class="chip ${b}">${Store.bandLabel(b)}</span></td>
        </tr>`;}).join('') || `<tr><td colspan="6" class="empty">No ${t.js}.</td></tr>`}</tbody>
    </table></div>
  </section>
  <section class="panel">
    <div class="panel-head"><div><h3>Needs attention</h3>
      <p>${risky.length?`${risky.length} ${risky.length===1?t.j:t.js} at or below a 15% projected margin.`:`Every ${t.j} is above a 15% projected margin.`}</p></div></div>
    ${risky.length?`<div class="scroll"><table>
      <thead><tr><th>${esc(t.J)}</th><th class="r">Margin</th><th class="r">Committed</th><th class="r">Left to commit</th><th class="r"></th></tr></thead>
      <tbody>${risky.map(({p,pos})=>`<tr>
        <td class="t-strong">${esc(p.title)}</td>
        <td class="r v-${Store.band(pos.marginPct)}">${pct(pos.marginPct)}</td>
        <td class="r">${money(pos.committed)}</td>
        <td class="r">${money(pos.margin)}</td>
        <td class="r"><button class="btn btn-sm" onclick="openProject('${p.id}')">Review →</button></td>
      </tr>`).join('')}</tbody></table></div>`:'<div class="empty">Nothing flagged.</div>'}
  </section>`;
}

/* ───────────────────────── modal shell ───────────────────────── */

function modal(title, sub, body, actions=''){
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalSub').textContent = sub||'';
  document.getElementById('modalActions').innerHTML = actions + '<button class="btn btn-sm" onclick="closeModal()">Close</button>';
  document.getElementById('modalBody').innerHTML = body;
  document.getElementById('modal').classList.add('open');
}
const closeModal = () => document.getElementById('modal').classList.remove('open');
const fact = (l,v,mono) => `<div class="fact"><span class="lbl">${esc(l)}</span><span class="v${mono?' mono':''}">${esc(v||'—')}</span></div>`;

/* ───────────────────────── details modals (view mode) ───────────────────────── */

function showProject(id){
  const p = Store.project(id); if(!p) return;
  const t = Store.terms(), c = Store.client(p.employerId), pos = Store.projectPosition(p), b = Store.band(pos.marginPct);
  const cs = Store.commitmentsOf(p.id);
  modal(p.title, `${t.J} record, contract position and commitments.`, `
    <div class="facts">
      ${fact(`${t.J} code`, p.code, true)}
      <div class="fact"><span class="lbl">Client</span>
        <span class="v"><button class="btn-link" onclick="showClient('${c?.id}')">${esc(c?.name||'—')}</button></span></div>
      ${fact('Location', p.location)}
      ${fact('Period', Store.periodText(p), true)}
      ${fact('Duration', Store.durationText(p))}
      ${fact('Contracted — invoiced', money2(p.agreedInvoice), true)}
      ${fact('Contracted — cash', money2(p.agreedCash), true)}
      ${fact('Contracted revenue', money2(pos.revenue), true)}
    </div>
    <span class="lbl sec-lbl">Position</span>
    <div class="stats">
      <div class="stat"><span class="lbl">Committed</span><span class="val">${money(pos.committed)}</span><span class="note">${cs.length} commitments</span></div>
      <div class="stat"><span class="lbl">Margin</span><span class="val v-${b}">${money(pos.margin)}</span><span class="note">${pct(pos.marginPct)} · ${Store.bandLabel(b)}</span></div>
      <div class="stat"><span class="lbl">Receivable</span><span class="val">${money(pos.receivable)}</span><span class="note">Invoiced, not received</span></div>
      <div class="stat"><span class="lbl">Payable</span><span class="val">${money(pos.payable)}</span><span class="note">Billed, not paid</span></div>
    </div>
    <span class="lbl sec-lbl">Commitments</span>
    <div class="scroll"><table>
      <thead><tr><th>Code</th><th>Partner</th><th>Type</th><th class="r">Agreed</th><th class="r">Billed</th></tr></thead>
      <tbody>${cs.map(x=>{const q=Store.commitmentPosition(x);return `<tr>
        <td><span class="code">${esc(x.code)}</span></td>
        <td>${esc(Store.partner(x.partnerId)?.name||'—')}<div class="t-sub">${esc(x.scope||'—')}</div></td>
        <td><span class="chip">${esc(x.type)}</span></td>
        <td class="r">${money(q.agreed)}</td>
        <td class="r ${q.overrun?'v-neg':''}">${money(q.billed)}</td></tr>`;}).join('')
        || '<tr><td colspan="5" class="empty">No partners assigned yet.</td></tr>'}</tbody>
    </table></div>
    <div class="actions">
      <button class="btn" onclick="openProject('${p.id}')">Open commitments →</button>
      <button class="btn btn-primary" onclick="assignPartner('${p.id}')">Assign partner</button>
    </div>`,
    `<button class="btn btn-sm btn-danger" onclick="delProject('${p.id}')">Delete</button>
     <button class="btn btn-sm btn-primary" onclick="projectForm('${p.id}')">Edit</button>`);
}

function showClient(id){
  const c = Store.client(id); if(!c) return;
  const t = Store.terms();
  const ps = Store.projects().filter(p=>p.employerId===c.id), pos = ps.map(Store.projectPosition);
  modal(c.name, 'Client record and portfolio position.', `
    <div class="facts">
      ${fact('Address', c.address)}${fact('Phone', c.phone)}${fact('Email', c.email)}
      ${fact('VAT number', c.afm, true)}${fact('Tax office', c.doy)}
    </div>
    <span class="lbl sec-lbl">Portfolio</span>
    <div class="stats">
      <div class="stat"><span class="lbl">${esc(t.Js)}</span><span class="val">${ps.length}</span></div>
      <div class="stat"><span class="lbl">Revenue</span><span class="val">${money(pos.reduce((a,x)=>a+x.revenue,0))}</span></div>
      <div class="stat"><span class="lbl">Received</span><span class="val">${money(pos.reduce((a,x)=>a+x.received,0))}</span></div>
      <div class="stat"><span class="lbl">Receivable</span><span class="val">${money(pos.reduce((a,x)=>a+x.receivable,0))}</span></div>
    </div>
    <span class="lbl sec-lbl">${esc(t.Js)}</span>
    <div class="scroll"><table>
      <thead><tr><th>${esc(t.J)}</th><th class="r">Revenue</th><th class="r">Margin</th><th class="r"></th></tr></thead>
      <tbody>${ps.map((p,i)=>`<tr>
        <td><div class="t-strong">${esc(p.title)}</div><div class="t-sub"><span class="code">${esc(p.code)}</span> · ${esc(Store.periodText(p))}</div></td>
        <td class="r">${money(pos[i].revenue)}</td>
        <td class="r v-${Store.band(pos[i].marginPct)}">${money(pos[i].margin)}</td>
        <td class="r"><button class="btn btn-sm" onclick="showProject('${p.id}')">Details</button></td>
      </tr>`).join('') || `<tr><td colspan="4" class="empty">No ${t.js} yet.</td></tr>`}</tbody>
    </table></div>
    <div class="actions">
      <button class="btn" onclick="showClientProjects('${c.id}')">Open ${esc(t.Js)} →</button>
    </div>`,
    `<button class="btn btn-sm btn-danger" onclick="delClient('${c.id}')">Delete</button>
     <button class="btn btn-sm btn-primary" onclick="clientForm('${c.id}')">Edit</button>`);
}

function showPartner(id){
  const p = Store.partner(id); if(!p) return;
  const t = Store.terms();
  const cs = Store.commitmentsForPartner(p.id), q = cs.map(Store.commitmentPosition);
  const agreed = q.reduce((a,x)=>a+x.agreed,0), billed = q.reduce((a,x)=>a+x.billed,0), paid = q.reduce((a,x)=>a+x.paid,0);
  modal(p.name, 'Partner record and exposure across the portfolio.', `
    <div class="facts">
      ${fact('Category', p.category)}${fact('Address', p.address)}${fact('Phone', p.phone)}
      ${fact('Email', p.email)}${fact('VAT number', p.afm, true)}${fact('Tax office', p.doy)}
    </div>
    <span class="lbl sec-lbl">Exposure</span>
    <div class="stats">
      <div class="stat"><span class="lbl">Commitments</span><span class="val">${cs.length}</span></div>
      <div class="stat"><span class="lbl">Agreed</span><span class="val">${money(agreed)}</span></div>
      <div class="stat"><span class="lbl">Billed</span><span class="val">${money(billed)}</span></div>
      <div class="stat"><span class="lbl">Outstanding</span><span class="val${billed-paid>0?' v-warn':''}">${money(billed-paid)}</span></div>
    </div>
    <span class="lbl sec-lbl">Commitments</span>
    <div class="scroll"><table>
      <thead><tr><th>Code</th><th>${esc(t.J)}</th><th class="r">Agreed</th><th class="r">Billed</th></tr></thead>
      <tbody>${cs.map(x=>{const z=Store.commitmentPosition(x);return `<tr>
        <td><span class="code">${esc(x.code)}</span></td>
        <td>${esc(Store.project(x.projectId)?.title||'—')}<div class="t-sub">${esc(x.scope||'—')}</div></td>
        <td class="r">${money(z.agreed)}</td>
        <td class="r ${z.overrun?'v-neg':''}">${money(z.billed)}</td></tr>`;}).join('')
        || '<tr><td colspan="4" class="empty">No commitments held.</td></tr>'}</tbody>
    </table></div>
    <div class="actions">
      <button class="btn" onclick="openPartner('${p.id}')">Open commitments →</button>
    </div>`,
    `<button class="btn btn-sm btn-danger" onclick="delPartner('${p.id}')">Delete</button>
     <button class="btn btn-sm btn-primary" onclick="partnerForm('${p.id}')">Edit</button>`);
}

/* ───────────────────────── forms (create + edit) ───────────────────────── */

const opts = (xs, sel) => xs.map(v=>`<option value="${esc(v)}"${v===sel?' selected':''}>${esc(v)}</option>`).join('');

/* -- client (create-in-place fields reused inside the project form) -- */
const clientFieldsHTML = (c={}, prefix='') => `
  <div class="field wide"><span class="lbl">Name / company</span>
    <input name="${prefix}name" value="${esc(c.name||'')}" required></div>
  <div class="field wide"><span class="lbl">Address</span>
    <input name="${prefix}address" value="${esc(c.address||'')}"></div>
  <div class="field"><span class="lbl">Phone</span><input name="${prefix}phone" value="${esc(c.phone||'')}"></div>
  <div class="field"><span class="lbl">Email</span><input type="email" name="${prefix}email" value="${esc(c.email||'')}"></div>
  <div class="field"><span class="lbl">VAT number</span><input name="${prefix}afm" value="${esc(c.afm||'')}"></div>
  <div class="field"><span class="lbl">Tax office</span>
    <input name="${prefix}doy" list="dlTaxOffices" value="${esc(c.doy||'')}" placeholder="Start typing…">
    <span class="hint">Pick a known office or type a new one to add it.</span></div>`;

function clientForm(id){
  const c = id ? Store.client(id) : null;
  modal(c?`Edit ${c.name}`:'New client',
    c?'Update this client record.':'Register a paying party with full contact and tax details.', `
    <form id="f" class="fgrid">
      ${clientFieldsHTML(c||{})}
      <div class="actions">
        <button type="button" class="btn" onclick="${c?`showClient('${c.id}')`:'closeModal()'}">Cancel</button>
        <button class="btn btn-primary">${c?'Save changes':'Save client'}</button></div>
    </form>`);
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if(!await attempt(()=> c ? Store.updateClient(c.id,v) : Store.createClient(v))) return;
    render(); c ? showClient(c.id) : closeModal();
  };
}

function partnerForm(id){
  const p = id ? Store.partner(id) : null;
  modal(p?`Edit ${p.name}`:'New partner',
    p?'Update this partner record.':'Register a subcontractor, supplier, or other partner.', `
    <form id="f" class="fgrid">
      <div class="field wide"><span class="lbl">Name / company</span><input name="name" value="${esc(p?.name||'')}" required></div>
      <div class="field"><span class="lbl">Category</span><select name="category">
        ${opts(['Subcontractor','Supplier','Other'], p?.category)}</select></div>
      <div class="field"><span class="lbl">Address</span><input name="address" value="${esc(p?.address||'')}"></div>
      <div class="field"><span class="lbl">Phone</span><input name="phone" value="${esc(p?.phone||'')}"></div>
      <div class="field"><span class="lbl">Email</span><input type="email" name="email" value="${esc(p?.email||'')}"></div>
      <div class="field"><span class="lbl">VAT number</span><input name="afm" value="${esc(p?.afm||'')}"></div>
      <div class="field"><span class="lbl">Tax office</span>
        <input name="doy" list="dlTaxOffices" value="${esc(p?.doy||'')}" placeholder="Start typing…">
        <span class="hint">Pick a known office or type a new one to add it.</span></div>
      <div class="actions">
        <button type="button" class="btn" onclick="${p?`showPartner('${p.id}')`:'closeModal()'}">Cancel</button>
        <button class="btn btn-primary">${p?'Save changes':'Save partner'}</button></div>
    </form>`);
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if(!await attempt(()=> p ? Store.updatePartner(p.id,v) : Store.createPartner(v))) return;
    render(); p ? showPartner(p.id) : closeModal();
  };
}

/* -- project form: inline client creation, location lookup, month-range period -- */
function projectForm(id){
  const t = Store.terms();
  const p = id ? Store.project(id) : null;
  const clientList = Store.clients();
  modal(p?`Edit ${p.title}`:`New ${t.j}`,
    p?`Update this ${t.j}. Duration is calculated from the period.`
     :`Every ${t.j} belongs to one client. Duration is calculated from the period.`, `
    <form id="f" class="fgrid">
      <div class="field wide"><span class="lbl">${esc(t.J)} title</span>
        <input name="title" value="${esc(p?.title||'')}" required></div>

      <div class="field wide"><span class="lbl">Client</span>
        <select name="employerId" id="clientSel" onchange="toggleInlineClient()">
          ${clientList.map(c=>`<option value="${c.id}"${p?.employerId===c.id?' selected':''}>${esc(c.name)}</option>`).join('')}
          <option value="__new"${clientList.length?'':' selected'}>+ Create a new client…</option>
        </select>
        <span class="hint">Not on the list? Choose “Create a new client” to add one without leaving this form.</span></div>

      <div class="inline-new" id="inlineClient" style="display:none">
        <div class="hd"><span class="lbl">New client</span>
          <button type="button" class="btn btn-sm" onclick="cancelInlineClient()">Use an existing client</button></div>
        ${clientFieldsHTML({}, 'nc_')}
      </div>

      <div class="field wide"><span class="lbl">Location</span>
        <input name="location" list="dlLocations" value="${esc(p?.location||'')}" placeholder="Start typing…">
        <span class="hint">Pick a known location or type a new one — it is remembered and offered next time.</span></div>

      <div class="field wide"><span class="lbl">Period</span>
        <div class="duo">
          <div><span class="sub">First month</span>${monthPicker('pStart','periodStart',p?.periodStart)}</div>
          <div><span class="sub">Last month</span>${monthPicker('pEnd','periodEnd',p?.periodEnd)}</div>
        </div>
        <div class="readout" id="periodOut">
          <span class="lbl">Duration</span><span class="v soft" id="periodHint">—</span></div></div>

      <div class="field wide"><span class="lbl">Contracted value</span>
        <div class="duo">
          <label><span class="sub">Invoiced</span>
            <input type="number" step="0.01" min="0" name="agreedInvoice" id="aInv"
              value="${p?Number(p.agreedInvoice||0):0}" oninput="syncRevenue()"></label>
          <label><span class="sub">Cash</span>
            <input type="number" step="0.01" min="0" name="agreedCash" id="aCash"
              value="${p?Number(p.agreedCash||0):0}" oninput="syncRevenue()"></label>
        </div>
        <div class="readout">
          <span class="lbl">Contracted revenue</span><span class="v" id="revTot">€0.00</span></div></div>

      <div class="actions">
        <button type="button" class="btn" onclick="${p?`showProject('${p.id}')`:'closeModal()'}">Cancel</button>
        <button class="btn btn-primary">${p?'Save changes':`Save ${esc(t.j)}`}</button></div>
    </form>`);

  toggleInlineClient(); syncPeriod(); syncRevenue();

  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));

    /* Creating the client in place: it must succeed before the project is
       written, so a rejected client never leaves a half-saved project.

       A mutation resolves to the refreshed workspace, not to the record it
       wrote — the database mints the id, so the new client is found by the
       name we just sent rather than from a return value. */
    let employerId = v.employerId;
    if(employerId === '__new'){
      if(!await attempt(()=>Store.createClient({
        name: v.nc_name, address: v.nc_address, phone: v.nc_phone,
        email: v.nc_email, afm: v.nc_afm, doy: v.nc_doy }))) return;
      const created = Store.clients().find(c=>norm(c.name)===norm(v.nc_name));
      if(!created) return alert('The client was saved but could not be read back. Try again.');
      employerId = created.id;
    }
    const data = {title:v.title, employerId, location:v.location,
      periodStart:v.periodStart, periodEnd:v.periodEnd,
      agreedInvoice:v.agreedInvoice, agreedCash:v.agreedCash};

    if(!await attempt(()=> p ? Store.updateProject(p.id,data) : Store.createProject(data))) return;
    render(); p ? showProject(p.id) : closeModal();
  };
}

function toggleInlineClient(){
  const sel = document.getElementById('clientSel'); if(!sel) return;
  const box = document.getElementById('inlineClient');
  const on = sel.value === '__new';
  box.style.display = on ? 'grid' : 'none';
  box.querySelectorAll('input').forEach(i=>{ i.disabled = !on; });
  const nameInput = box.querySelector('[name="nc_name"]');
  if(nameInput){ nameInput.required = on; if(on) nameInput.focus(); }
}
function cancelInlineClient(){
  const sel = document.getElementById('clientSel');
  const first = [...sel.options].find(o=>o.value!=='__new');
  if(!first) return alert('There are no clients yet — create one here.');
  sel.value = first.value; toggleInlineClient();
}
/* -- month picker: a hidden YYYY-MM input driven by a year stepper + month grid -- */
const mpYear = {};
function monthPicker(id, name, value){
  return `<div class="mpick">
    <input type="hidden" name="${name}" id="${id}" value="${esc(value||'')}">
    <button type="button" class="mpick-btn" id="${id}_btn" aria-expanded="false"
      aria-haspopup="dialog" onclick="mpToggle('${id}')">
      <span class="${value?'':'ph'}" id="${id}_lbl">${value?esc(Store.monthLabel(value)):'Choose a month'}</span>
      <span class="cal" aria-hidden="true">▦</span>
    </button>
    <div class="mpick-pop" id="${id}_pop" role="dialog" aria-label="Choose month and year" hidden></div>
  </div>`;
}
function mpToggle(id){
  const pop = document.getElementById(`${id}_pop`);
  if(!pop) return;
  const wasOpen = !pop.hidden;
  mpCloseAll();
  if(wasOpen) return;
  const cur = document.getElementById(id).value;
  mpYear[id] = cur ? Number(cur.split('-')[0]) : new Date().getFullYear();
  mpDraw(id);
  pop.hidden = false;
  document.getElementById(`${id}_btn`).setAttribute('aria-expanded','true');
  /* flip upward when the field sits low in the scroll container */
  const card = document.querySelector('.modal-card');
  const r = pop.getBoundingClientRect(), cr = card.getBoundingClientRect();
  pop.classList.toggle('up', r.bottom > cr.bottom - 8);
}
function mpCloseAll(){
  document.querySelectorAll('.mpick-pop').forEach(p=>{ p.hidden = true; p.classList.remove('up'); });
  document.querySelectorAll('.mpick-btn').forEach(b=>b.setAttribute('aria-expanded','false'));
}
function mpDraw(id){
  const y = mpYear[id];
  const cur = document.getElementById(id).value;
  const now = new Date(), nowY = now.getFullYear(), nowM = now.getMonth()+1;
  document.getElementById(`${id}_pop`).innerHTML = `
    <div class="mpick-head">
      <button type="button" class="mpick-nav" onclick="mpStep('${id}',-1)" aria-label="Previous year">‹</button>
      <span class="yr">${y}</span>
      <button type="button" class="mpick-nav" onclick="mpStep('${id}',1)" aria-label="Next year">›</button>
    </div>
    <div class="mpick-grid">${Store.months().map((m,i)=>{
      const val = `${y}-${String(i+1).padStart(2,'0')}`;
      const isNow = y===nowY && i+1===nowM;
      return `<button type="button" class="${isNow?'now':''}" aria-pressed="${val===cur}"
        onclick="mpPick('${id}','${val}')">${m}</button>`;
    }).join('')}</div>
    <div class="mpick-foot"><button type="button" onclick="mpPick('${id}','')">Clear</button></div>`;
}
function mpStep(id, delta){ mpYear[id] += delta; mpDraw(id); }
function mpPick(id, val){
  document.getElementById(id).value = val;
  const lbl = document.getElementById(`${id}_lbl`);
  lbl.textContent = val ? Store.monthLabel(val) : 'Choose a month';
  lbl.classList.toggle('ph', !val);
  mpCloseAll();
  syncPeriod();
}

function syncPeriod(){
  const hint = document.getElementById('periodHint'), box = document.getElementById('periodOut');
  if(!hint || !box) return;
  const a = document.getElementById('pStart').value, b = document.getElementById('pEnd').value;
  box.classList.remove('warn');
  if(!a || !b){ hint.textContent = 'Pick both months'; return; }
  if(b < a){ box.classList.add('warn'); hint.textContent = 'Last month is before the first'; return; }
  const n = Store.monthSpan(a,b);
  hint.textContent = `${Store.monthLabel(a)} – ${Store.monthLabel(b)} · ${n} month${n===1?'':'s'}`;
}
function syncRevenue(){
  const el = document.getElementById('revTot'); if(!el) return;
  el.textContent = money2(Number(document.getElementById('aInv')?.value||0)
                        + Number(document.getElementById('aCash')?.value||0));
}

/* Editing never moves a commitment to another project: money is already
   recorded against the one it has. Partner, terms and value are editable;
   where it hangs is not. */
/* Opens the project's commitments page, then the form on top of it — so the
   user lands somewhere that makes sense whether they cancel or save. */
function assignPartner(projectId){
  openProject(projectId);
  commitmentForm();
}

function commitmentForm(id){
  const t = Store.terms();
  const c = id ? Store.commitment(id) : null;
  const p = Store.project(c ? c.projectId : app.openProjectId); if(!p) return;
  /* A commitment needs a partner to name, so offer to create one rather than
     dead-ending on an alert. */
  if(!Store.partners().length){
    if(!confirm('There are no partners yet. Create one now?')) return;
    return partnerForm();
  }
  const existing = Store.commitmentsOf(p.id).length;
  modal(c ? `Edit ${c.code}` : 'Assign partner',
    c ? `Commitment on ${p.title}. The ${t.j} it belongs to cannot be changed.`
      : `Create a commitment on ${p.title}. A partner may hold several on the same ${t.j}.`, `
    <form id="f" class="fgrid">
      <div class="field wide"><span class="lbl">Partner</span><select name="partnerId">
        ${Store.partners().map(x=>`<option value="${x.id}"${c?.partnerId===x.id?' selected':''}>${esc(x.name)} — ${esc(x.category)}</option>`).join('')}</select></div>
      <div class="field"><span class="lbl">Type</span><select name="type">${opts(['Subcontract','Purchase Order','Other'], c?.type)}</select>
        <span class="hint">Subcontract for work, purchase order for materials.</span></div>
      <div class="field"><span class="lbl">Agreed value</span>
        <input type="number" step="0.01" min="0" name="agreedAmount" value="${c?Number(c.agreedAmount||0):0}" required></div>
      <div class="field wide"><span class="lbl">Scope</span>
        <input name="scope" value="${esc(c?.scope||'')}" placeholder="e.g. Ready-mix concrete, blocks A–C"></div>
      <div class="field"><span class="lbl">Start date</span>
        <input type="date" name="startDate" value="${esc(c?.startDate||'')}"></div>
      <div class="note">${c
        ? 'Changing the agreed value re-derives what remains on this commitment, and the margin on the ' + t.j + '.'
        : existing
        ? `This ${t.j} already has ${existing} commitment${existing===1?'':'s'}. A new one is always created — existing commitments are never merged.`
        : `This will be the first commitment on this ${t.j}. Its partner ledger is created at the same time.`}</div>
      <div class="actions"><button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary">${c?'Save changes':'Create commitment'}</button></div>
    </form>`);
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if(!await attempt(()=> c ? Store.updateCommitment(c.id, v)
                             : Store.createCommitment({ ...v, projectId:p.id }))) return;
    closeModal(); render();
  };
}

function entryForm(kind, ledgerId, entryId){
  const client = kind==='client';
  const ledger = client ? Store.clientLedger(ledgerId) : Store.partnerLedger(ledgerId);
  const e0 = entryId && ledger ? ledger.entries.find(x=>x.id===entryId) : null;
  const amt = k => e0 ? Number(e0[k]||0) : 0;
  modal(e0 ? 'Edit entry' : client ? 'New client ledger entry' : 'New partner ledger entry',
    client ? 'Debit what you invoice the client; credit what they pay you.'
           : 'Credit what the partner bills you; debit what you pay them.', `
    <form id="f" class="fgrid">
      <div class="field"><span class="lbl">Date</span>
        <input type="date" name="date" value="${esc(e0?.date||'')}" required></div>
      <div class="field"><span class="lbl">Description</span>
        <input name="reason" value="${esc(e0?.reason||'')}" required></div>
      <div class="field"><span class="lbl">Invoice debit</span><input type="number" step="0.01" name="invoiceDebit" value="${amt('invoiceDebit')}"></div>
      <div class="field"><span class="lbl">Invoice credit</span><input type="number" step="0.01" name="invoiceCredit" value="${amt('invoiceCredit')}"></div>
      <div class="field"><span class="lbl">Cash debit</span><input type="number" step="0.01" name="cashDebit" value="${amt('cashDebit')}"></div>
      <div class="field"><span class="lbl">Cash credit</span><input type="number" step="0.01" name="cashCredit" value="${amt('cashCredit')}"></div>
      ${e0?'<div class="note">Every balance this entry feeds is recalculated from the new figures.</div>':''}
      <div class="actions"><button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary">${e0?'Save changes':'Record entry'}</button></div>
    </form>`);
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if(!await attempt(()=> e0 ? Store.updateEntry(kind, ledgerId, e0.id, v)
                              : Store.addEntry(kind, ledgerId, v))) return;
    closeModal(); render();
  };
}
/* ── deletes ──────────────────────────────────────────────────────────
   Each one states what else goes with it before it asks. The cascades are
   the schema's, not a convenience here: deleting a project really does take
   its commitments, both kinds of ledger and every entry underneath them. */

async function delClient(id){
  const c = Store.client(id); if(!c) return;
  if(!confirm(`Delete ${c.name}? This cannot be undone.`)) return;
  if(!await attempt(()=>Store.deleteClient(id))) return;
  closeModal(); clearSelection(); go('clients');
}
async function delPartner(id){
  const p = Store.partner(id); if(!p) return;
  if(!confirm(`Delete ${p.name}? This cannot be undone.`)) return;
  if(!await attempt(()=>Store.deletePartner(id))) return;
  closeModal(); clearSelection(); go('partners');
}
async function delProject(id){
  const p = Store.project(id); if(!p) return;
  const n = Store.commitmentsOf(id).length;
  const also = n ? `\n\nIts ${n} commitment${n===1?'':'s'} and every ledger entry recorded against them go too.` : '';
  if(!confirm(`Delete ${p.title}?${also}\n\nThis cannot be undone.`)) return;
  if(!await attempt(()=>Store.deleteProject(id))) return;
  closeModal(); clearSelection(); go('projects');
}
async function delCommitment(id){
  const c = Store.commitment(id); if(!c) return;
  const pos = Store.commitmentPosition(c);
  const n = pos.ledger ? pos.ledger.entries.length : 0;
  const also = n ? `\n\nIts partner ledger and ${n} entr${n===1?'y':'ies'} go with it.` : '';
  if(!confirm(`Delete commitment ${c.code}?${also}\n\nThis cannot be undone.`)) return;
  if(!await attempt(()=>Store.deleteCommitment(id))) return;
  closeModal();
  /* the open ledger may have just been destroyed */
  if(pos.ledger && app.openPartnerLedgerId===pos.ledger.id) app.openPartnerLedgerId=null;
  render();
}

async function delEntry(kind, ledgerId, entryId){
  if(!confirm('Delete this entry? Every balance it feeds is recalculated.')) return;
  if(!await attempt(()=>Store.removeEntry(kind, ledgerId, entryId))) return;
  render();
}
function openPartnerLedger(id){ closeModal(); app.allPartnerLedgers=false; app.openPartnerLedgerId=id; go('partner-ledgers'); }

/* ───────────────────────── data i/o + wiring ───────────────────────── */

function clearSelection(){
  app.openProjectId = app.openPartnerId = null;
  app.openClientLedgerId = app.openPartnerLedgerId = null;
  app.filterClientId = null;
  app.allClientLedgers = app.allPartnerLedgers = false;
  Object.keys(app.q).forEach(k => app.q[k] = '');
}

function exportJson(){
  const blob = new Blob([JSON.stringify(Store.serialize(),null,2)],{type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (Store.mode==='ypiresies'?'services':'projects')+'-data.json';
  a.click(); URL.revokeObjectURL(a.href);
}
/* Goes through Persistence, not Store.load: loading into memory alone would
   look like a successful import until the next restart, when it vanished. */
function importJson(file){
  const r = new FileReader();
  r.onload = async () => {
    let payload;
    try{ payload = JSON.parse(r.result); }
    catch(err){ return alert('That file is not valid JSON. Export a workspace first to see the expected shape.'); }
    if(!confirm('Replace this workspace with the contents of that file? Anything already here is lost.')) return;
    if(!await attempt(()=>Persistence.import(payload))) return;
    clearSelection(); go('projects');
  };
  r.readAsText(file);
}
async function resetWorkspace(){
  if(!confirm('Clear every record in this workspace? This cannot be undone.')) return;
  await Store.reset(); clearSelection(); go('projects');
}
/* Replaces the workspace, rather than adding to it: sample data carries its
   own ids and codes, and merging it into real records would collide. */
async function loadSampleData(){
  if(!confirm('Replace this workspace with sample data? Anything already here is lost.')) return;
  await Persistence.import(Store.sample(Store.mode));
  clearSelection(); go('projects');
}

Object.assign(window,{app, render, setQ, closeModal,
  openProject, openPartner, showProject, showClient, showPartner, showClientProjects,
  projectForm, clientForm, partnerForm, commitmentForm,
  toggleInlineClient, cancelInlineClient, syncPeriod, syncRevenue,
  mpToggle, mpStep, mpPick,
  entryForm, delEntry, openPartnerLedger,
  delClient, delPartner, delProject, delCommitment, assignPartner});

document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>{
  if(b.dataset.route==='projects') app.filterClientId=null;
  go(b.dataset.route);
}));
document.querySelectorAll('#modeSeg button').forEach(b=>b.addEventListener('click',async()=>{
  if(b.dataset.mode===Store.mode) return;
  Store.setMode(b.dataset.mode);
  /* only the active workspace is held in memory — pull the other one in */
  await Persistence.reload();
  clearSelection();
  go('projects');
}));
document.getElementById('modal').addEventListener('click',e=>{ if(e.target.id==='modal') closeModal(); });
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  /* Escape dismisses an open month picker before it dismisses the modal */
  if(document.querySelector('.mpick-pop:not([hidden])')) return mpCloseAll();
  closeModal();
});
/* click anywhere outside an open month picker closes it */
document.addEventListener('mousedown',e=>{ if(!e.target.closest('.mpick')) mpCloseAll(); });

document.addEventListener('click',e=>{
  const back = e.target.closest('[data-back]');
  if(back){ if(back.dataset.back==='projects') app.filterClientId=null; return go(back.dataset.back); }
  const a = e.target.closest('[data-act]'); if(!a) return;
  ({'new-project':()=>projectForm(), 'new-client':()=>clientForm(), 'new-partner':()=>partnerForm(),
    'new-commitment':commitmentForm,
    'edit-open-project':()=>projectForm(app.openProjectId),
    'edit-open-partner':()=>partnerForm(app.openPartnerId),
    'open-project-ledger':async ()=>{
      /* one ledger per project — created on first visit rather than erroring.
         The call returns the refreshed workspace, so the ledger is read back
         from the store rather than from a return value. */
      if(!await attempt(()=>Store.ensureClientLedger(app.openProjectId))) return;
      const ledger = Store.clientLedgerOf(app.openProjectId);
      if(!ledger) return alert('That ledger could not be opened. Try again.');
      app.allClientLedgers=false; app.openClientLedgerId=ledger.id; go('client-ledgers');
    }}[a.dataset.act] || (()=>{}))();
});

document.getElementById('exportBtn').addEventListener('click',exportJson);
document.getElementById('importBtn').addEventListener('click',()=>document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change',e=>{
  const f = e.target.files[0]; if(f) importJson(f); e.target.value='';
});
document.getElementById('sampleBtn').addEventListener('click',loadSampleData);
document.getElementById('resetBtn').addEventListener('click',resetWorkspace);
document.getElementById('themeBtn').addEventListener('click',()=>{
  const el = document.documentElement;
  const dark = el.getAttribute('data-theme')==='dark'
    || (!el.hasAttribute('data-theme') && matchMedia('(prefers-color-scheme:dark)').matches);
  el.setAttribute('data-theme', dark ? 'light' : 'dark');
});

/* Empty is the default state: nothing is seeded here. The workspace comes
   from wherever it was left — SQLite under Tauri, localStorage in a browser. */
Persistence.init().then(()=>{
  /* The tools row is DEV-only. This just stops it rendering; what actually
     protects the data is `dev_only()` in commands.rs, which refuses the
     destructive commands in a PROD build whatever calls them. */
  document.getElementById('tools').hidden = !Persistence.isDev;
  render();
});
