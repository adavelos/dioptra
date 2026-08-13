/* ══════════════════════════════════════════════════════════════════════════
   store.js — data layer and domain model
   ══════════════════════════════════════════════════════════════════════════

   Everything that knows what the data *means* lives here. app.js never
   touches an array directly; it goes through this API. That is deliberate:
   swapping the in-memory arrays below for SQLite (local build) or an HTTP
   client (web build) means rewriting only this file.

   TERMINOLOGY
     ΕΡΓΟΔΟΤΗΣ  → Client      (the paying party; key stays `employerId`
                               so the mapping back to the original
                               spreadsheets stays traceable)
     ΕΡΓΟ       → Project / Service
     ΣΥΝΕΡΓΑΤΗΣ → Partner     (Subcontractor / Supplier / Other)
     Commitment → a partner engaged on a project at an agreed value.
                  Several may exist per partner+project pair.
                  Each commitment owns exactly one partner ledger.

   LEDGER SIGN CONVENTION
     Client ledger  — debit  = you invoiced the client
                      credit = the client paid you
     Partner ledger — credit = the partner billed you
                      debit  = you paid the partner
   ══════════════════════════════════════════════════════════════════════════ */

const Store = (function () {
  'use strict';

  const blank = () => ({
    clients: [], projects: [], partners: [], commitments: [],
    clientLedgers: [], partnerLedgers: [], seq: 1
  });

  const WORKSPACES = { erga: blank(), ypiresies: blank() };
  let mode = 'erga';
  const ws = () => WORKSPACES[mode];

  const uid = prefix => `${prefix}_${ws().seq++}`;
  const nextCode = (arr, prefix) => `${prefix}-${String(arr.length + 1).padStart(3, '0')}`;
  const byId = (arr, id) => arr.find(x => x.id === id) || null;
  const norm = s => String(s || '').trim().toLowerCase();

  /* ── terminology, driven by the active workspace ───────────────────── */
  const TERMS = {
    erga:      { J: 'Project', Js: 'Projects', j: 'project', js: 'projects', pfx: 'PRJ' },
    ypiresies: { J: 'Service', Js: 'Services', j: 'service', js: 'services', pfx: 'SRV' }
  };

  /* ── period helpers (month granularity) ────────────────────────────── */
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  function monthLabel(ym) {
    const [y, m] = String(ym || '').split('-');
    return (MONTHS[+m - 1] && y) ? `${MONTHS[+m - 1]} ${y}` : '';
  }
  function monthSpan(from, to) {
    if (!from || !to) return 0;
    const [ya, ma] = from.split('-').map(Number);
    const [yb, mb] = to.split('-').map(Number);
    return (yb - ya) * 12 + (mb - ma) + 1;
  }
  function periodText(p) {
    if (!p || !p.periodStart || !p.periodEnd) return '—';
    return p.periodStart === p.periodEnd
      ? monthLabel(p.periodStart)
      : `${monthLabel(p.periodStart)} – ${monthLabel(p.periodEnd)}`;
  }
  function durationText(p) {
    const n = monthSpan(p && p.periodStart, p && p.periodEnd);
    return n > 0 ? `${n} month${n === 1 ? '' : 's'}` : '—';
  }

  /* ── lookup pools: seeded, then extended by whatever the user types ── */
  const SEED_LOCATIONS = ['Chalandri, Athens','Marousi, Athens','Kifisia, Athens','Glyfada, Athens',
    'Piraeus','Rafina, Attica','Vouliagmeni','Nemea, Corinthia','Thessaloniki','Patras',
    'Heraklion, Crete','Volos'];
  const SEED_TAX_OFFICES = ['Athens Corporate','Athens A','Athens B','Pallini','Acharnon','Peristeriou',
    'Elefsina','Nea Ionia','Piraeus','Corinth','Thessaloniki A','Thessaloniki B','Patras','Heraklion'];

  const uniqSort = xs => [...new Set(xs.filter(x => x && String(x).trim()))]
    .sort((a, b) => a.localeCompare(b));

  /* ── calculations ──────────────────────────────────────────────────── */
  function totals(entries) {
    const s = k => (entries || []).reduce((a, e) => a + Number(e[k] || 0), 0);
    const invDr = s('invoiceDebit'), invCr = s('invoiceCredit');
    const cashDr = s('cashDebit'),   cashCr = s('cashCredit');
    return {
      invDr, invCr, cashDr, cashCr,
      invBal: invDr - invCr,
      cashBal: cashDr - cashCr,
      total: (invDr - invCr) + (cashDr - cashCr)
    };
  }

  /* What a partner has billed us against one commitment, and what we paid. */
  function commitmentPosition(c) {
    const ledger = c ? partnerLedgerOf(c.id) : null;
    const t = totals(ledger ? ledger.entries : []);
    const billed = t.invCr + t.cashCr;
    const paid   = t.invDr + t.cashDr;
    const agreed = Number((c && c.agreedAmount) || 0);
    return {
      ledger, agreed, billed, paid,
      outstanding: billed - paid,
      remaining: agreed - billed,
      overrun: billed > agreed
    };
  }

  /* Revenue, committed cost and projected margin for one project. */
  function projectPosition(p) {
    const revenue = Number(p.agreedInvoice || 0) + Number(p.agreedCash || 0);
    const ledger = clientLedgerOf(p.id);
    const t = totals(ledger ? ledger.entries : []);
    const invoiced = t.invDr + t.cashDr;
    const received = t.invCr + t.cashCr;

    const positions = commitmentsOf(p.id).map(commitmentPosition);
    const committed  = positions.reduce((a, x) => a + x.agreed, 0);
    const billedCost = positions.reduce((a, x) => a + x.billed, 0);
    const paidCost   = positions.reduce((a, x) => a + x.paid, 0);
    const margin = revenue - committed;

    return {
      revenue, invoiced, received, receivable: invoiced - received,
      committed, billedCost, paidCost, payable: billedCost - paidCost,
      margin,
      marginPct: revenue ? margin / revenue * 100 : 0,
      use: revenue ? Math.min(committed / revenue, 1) * 100 : 0,
      count: positions.length,
      ledger
    };
  }

  /* Health bands. Colour and label everywhere derive from this one rule. */
  const band = marginPct => marginPct < 0 ? 'neg' : marginPct < 15 ? 'warn' : 'pos';
  const bandLabel = b => b === 'neg' ? 'Overrun' : b === 'warn' ? 'Tight' : 'Healthy';

  /* Portfolio roll-up across every project in the workspace. */
  function portfolio() {
    const all = ws().projects.map(projectPosition);
    const sum = k => all.reduce((a, x) => a + x[k], 0);
    const revenue = sum('revenue'), committed = sum('committed');
    return {
      revenue, committed,
      margin: revenue - committed,
      marginPct: revenue ? (revenue - committed) / revenue * 100 : 0,
      received: sum('received'),
      receivable: sum('receivable'),
      payable: sum('payable'),
      positions: all
    };
  }

  /* ── relations ─────────────────────────────────────────────────────── */
  const clientLedgerOf  = projectId    => ws().clientLedgers.find(l => l.projectId === projectId) || null;
  const partnerLedgerOf = commitmentId => ws().partnerLedgers.find(l => l.commitmentId === commitmentId) || null;
  const commitmentsOf         = projectId => ws().commitments.filter(c => c.projectId === projectId);
  const commitmentsForPartner = partnerId => ws().commitments.filter(c => c.partnerId === partnerId);
  const projectsOf            = clientId  => ws().projects.filter(p => p.employerId === clientId);

  /* ── mutations ─────────────────────────────────────────────────────
     These enforce the invariants. They throw on violation; callers catch
     and surface the message. Keeping the rules here means the web build
     gets the same guarantees without reimplementing them in the UI.     */

  function createClient(data) {
    if (!String(data.name || '').trim()) throw new Error('A client needs a name.');
    if (ws().clients.some(c => norm(c.name) === norm(data.name)))
      throw new Error('A client with this name already exists.');
    const client = { id: uid('cli'), ...data };
    ws().clients.push(client);
    return client;
  }
  function updateClient(id, data) {
    const client = byId(ws().clients, id);
    if (!client) throw new Error('That client no longer exists.');
    if (ws().clients.some(c => c.id !== id && norm(c.name) === norm(data.name)))
      throw new Error('A client with this name already exists.');
    return Object.assign(client, data);
  }

  /* Refused while projects still point at it, matching `delete_client` in
     commands.rs — the schema's ON DELETE RESTRICT is the real enforcement;
     this is only how the user hears about it before the round trip. */
  function deleteClient(id) {
    const used = projectsOf(id).length;
    if (used) throw new Error(
      `This client still has ${used} ${TERMS[mode].j}${used === 1 ? '' : 's'}. Remove or reassign them first.`);
    ws().clients = ws().clients.filter(c => c.id !== id);
  }

  function createPartner(data) {
    if (!String(data.name || '').trim()) throw new Error('A partner needs a name.');
    if (ws().partners.some(p => norm(p.name) === norm(data.name)))
      throw new Error('A partner with this name already exists.');
    const partner = { id: uid('par'), ...data };
    ws().partners.push(partner);
    return partner;
  }
  function updatePartner(id, data) {
    const partner = byId(ws().partners, id);
    if (!partner) throw new Error('That partner no longer exists.');
    if (ws().partners.some(p => p.id !== id && norm(p.name) === norm(data.name)))
      throw new Error('A partner with this name already exists.');
    return Object.assign(partner, data);
  }

  function deletePartner(id) {
    const used = commitmentsForPartner(id).length;
    if (used) throw new Error(
      `This partner is engaged on ${used} commitment${used === 1 ? '' : 's'}. Remove those first.`);
    ws().partners = ws().partners.filter(p => p.id !== id);
  }

  function validateProject(data) {
    if (!String(data.title || '').trim()) throw new Error(`A ${TERMS[mode].j} needs a title.`);
    if (!byId(ws().clients, data.employerId)) throw new Error('Pick a client, or create one.');
    if (data.periodStart && data.periodEnd && data.periodEnd < data.periodStart)
      throw new Error('The last month falls before the first month.');
  }
  function createProject(data) {
    validateProject(data);
    const project = {
      id: uid('prj'),
      code: nextCode(ws().projects, TERMS[mode].pfx),
      ...data,
      agreedInvoice: Number(data.agreedInvoice || 0),
      agreedCash: Number(data.agreedCash || 0)
    };
    ws().projects.push(project);
    return project;
  }
  function updateProject(id, data) {
    const project = byId(ws().projects, id);
    if (!project) throw new Error(`That ${TERMS[mode].j} no longer exists.`);
    validateProject(data);
    return Object.assign(project, data, {
      agreedInvoice: Number(data.agreedInvoice || 0),
      agreedCash: Number(data.agreedCash || 0)
    });
  }

  /* Cascades, exactly as the schema does: the commitments on this project,
     their partner ledgers, and its client ledger all go with it. Every entry
     underneath them goes too, so the caller must have said so out loud. */
  function deleteProject(id) {
    const project = byId(ws().projects, id);
    if (!project) throw new Error(`That ${TERMS[mode].j} no longer exists.`);
    commitmentsOf(id).forEach(c => deleteCommitment(c.id));
    ws().clientLedgers = ws().clientLedgers.filter(l => l.projectId !== id);
    ws().projects      = ws().projects.filter(p => p.id !== id);
  }

  /* A commitment always creates a new record — never merged with an
     existing one for the same partner+project pair — and always brings
     its own partner ledger with it. */
  function createCommitment(data) {
    const project = byId(ws().projects, data.projectId);
    if (!project) throw new Error(`That ${TERMS[mode].j} no longer exists.`);
    if (!byId(ws().partners, data.partnerId)) throw new Error('Pick a partner.');

    const commitment = {
      id: uid('cmt'),
      code: nextCode(ws().commitments, 'CMT'),
      projectId: project.id,
      employerId: project.employerId,
      partnerId: data.partnerId,
      type: data.type,
      scope: data.scope,
      startDate: data.startDate,
      agreedAmount: Number(data.agreedAmount || 0)
    };
    ws().commitments.push(commitment);
    ws().partnerLedgers.push({
      id: uid('pled'),
      code: nextCode(ws().partnerLedgers, 'PL'),
      commitmentId: commitment.id,
      entries: []
    });
    return commitment;
  }

  /* The project and its client are fixed at creation: moving a commitment
     between projects would move money that is already recorded against one
     of them. Change the partner, terms or value; not where it hangs. */
  function updateCommitment(id, data) {
    const commitment = byId(ws().commitments, id);
    if (!commitment) throw new Error('That commitment no longer exists.');
    if (!byId(ws().partners, data.partnerId)) throw new Error('Pick a partner.');
    return Object.assign(commitment, {
      partnerId:    data.partnerId,
      type:         data.type,
      scope:        data.scope,
      startDate:    data.startDate,
      agreedAmount: Number(data.agreedAmount || 0)
    });
  }

  /* Takes its partner ledger with it — one ledger per commitment, so the
     ledger has nothing left to belong to. */
  function deleteCommitment(id) {
    ws().partnerLedgers = ws().partnerLedgers.filter(l => l.commitmentId !== id);
    ws().commitments    = ws().commitments.filter(c => c.id !== id);
  }

  /* One client ledger per project — returns the existing one if present. */
  function ensureClientLedger(projectId) {
    const project = byId(ws().projects, projectId);
    if (!project) throw new Error(`That ${TERMS[mode].j} no longer exists.`);
    const existing = clientLedgerOf(projectId);
    if (existing) return existing;
    const ledger = {
      id: uid('cled'),
      code: nextCode(ws().clientLedgers, 'CL'),
      employerId: project.employerId,
      projectId: project.id,
      entries: []
    };
    ws().clientLedgers.push(ledger);
    return ledger;
  }

  const ledgersFor = kind => kind === 'client' ? ws().clientLedgers : ws().partnerLedgers;

  function addEntry(kind, ledgerId, data) {
    const ledger = byId(ledgersFor(kind), ledgerId);
    if (!ledger) throw new Error('That ledger no longer exists.');
    if (!data.date) throw new Error('An entry needs a date.');
    const entry = {
      id: uid('ent'),
      date: data.date,
      reason: data.reason,
      invoiceDebit:  Number(data.invoiceDebit  || 0),
      invoiceCredit: Number(data.invoiceCredit || 0),
      cashDebit:     Number(data.cashDebit     || 0),
      cashCredit:    Number(data.cashCredit    || 0)
    };
    ledger.entries.push(entry);
    return entry;
  }
  function updateEntry(kind, ledgerId, entryId, data) {
    const ledger = byId(ledgersFor(kind), ledgerId);
    if (!ledger) throw new Error('That ledger no longer exists.');
    const entry = byId(ledger.entries, entryId);
    if (!entry) throw new Error('That entry no longer exists.');
    if (!data.date) throw new Error('An entry needs a date.');
    return Object.assign(entry, {
      date: data.date,
      reason: data.reason,
      invoiceDebit:  Number(data.invoiceDebit  || 0),
      invoiceCredit: Number(data.invoiceCredit || 0),
      cashDebit:     Number(data.cashDebit     || 0),
      cashCredit:    Number(data.cashCredit    || 0)
    });
  }
  function removeEntry(kind, ledgerId, entryId) {
    const ledger = byId(ledgersFor(kind), ledgerId);
    if (!ledger) return;
    ledger.entries = ledger.entries.filter(e => e.id !== entryId);
  }

  /* ── sample data ───────────────────────────────────────────────────
     A populated workspace, *returned* rather than installed. The tools
     button feeds it through the same import path an exported file takes,
     so the desktop build writes it to SQLite like any other data and the
     app still opens empty on a fresh install. */
  function sample(mode){
    return mode === 'ypiresies' ? sampleYpiresies() : sampleErga();
  }

  function sampleErga(){
    const A = blank();
    const mk = (arr,pfx,o) => { const x={id:`${pfx}_${A.seq++}`,...o}; arr.push(x); return x.id; };
    const ent = (date,reason,iDr,iCr,cDr,cCr) =>
      ({id:`ent_${A.seq++}`,date,reason,invoiceDebit:iDr,invoiceCredit:iCr,cashDebit:cDr,cashCredit:cCr});

    const c1=mk(A.clients,'cli',{name:'Papadopoulos Bros General Partnership',address:'Kifisias Ave 34, Chalandri, Athens',phone:'+30 210 682 4100',email:'accounts@papadopoulos-bros.gr',afm:'099 999 999',doy:'Athens Corporate'});
    const c2=mk(A.clients,'cli',{name:'Ioannis Dimitriou',address:'Marathonos 12, Rafina, Attica',phone:'+30 694 400 2210',email:'i.dimitriou@example.gr',afm:'122 222 222',doy:'Pallini'});
    const c3=mk(A.clients,'cli',{name:'Aegean Hotels S.A.',address:'Vouliagmenis Ave 210, Glyfada',phone:'+30 210 894 7700',email:'projects@aegeanhotels.gr',afm:'800 123 456',doy:'Athens Corporate'});
    const c4=mk(A.clients,'cli',{name:'Ktima Nemea Winery',address:'Nemea, Corinthia',phone:'+30 274 602 3400',email:'ops@ktimanemea.gr',afm:'094 556 771',doy:'Corinth'});

    const p1=mk(A.projects,'prj',{code:'PRJ-001',title:'Apartment Block Renovation',employerId:c1,location:'Chalandri, Athens',periodStart:'2026-01',periodEnd:'2026-08',agreedInvoice:85000,agreedCash:12000});
    const p2=mk(A.projects,'prj',{code:'PRJ-002',title:'Detached House Construction',employerId:c2,location:'Rafina, Attica',periodStart:'2026-06',periodEnd:'2027-05',agreedInvoice:145000,agreedCash:18000});
    const p3=mk(A.projects,'prj',{code:'PRJ-003',title:'Hotel Wing Refurbishment',employerId:c3,location:'Vouliagmeni',periodStart:'2026-02',periodEnd:'2026-07',agreedInvoice:210000,agreedCash:0});
    const p4=mk(A.projects,'prj',{code:'PRJ-004',title:'Underground Parking Structure',employerId:c1,location:'Marousi, Athens',periodStart:'2027-01',periodEnd:'2027-10',agreedInvoice:96000,agreedCash:8000});
    const p5=mk(A.projects,'prj',{code:'PRJ-005',title:'Winery Storage Hall',employerId:c4,location:'Nemea, Corinthia',periodStart:'2026-04',periodEnd:'2026-08',agreedInvoice:64000,agreedCash:6000});

    const s1=mk(A.partners,'par',{name:'Betonex Concrete Supplies',category:'Supplier',address:'Aspropyrgos',phone:'+30 210 555 1000',email:'sales@betonex.gr',afm:'094 111 222',doy:'Elefsina'});
    const s2=mk(A.partners,'par',{name:'K. Nikolaou Masonry',category:'Subcontractor',address:'Acharnes',phone:'+30 697 100 2000',email:'nikolaou@example.gr',afm:'045 222 333',doy:'Acharnon'});
    const s3=mk(A.partners,'par',{name:'Voltis Electrical',category:'Subcontractor',address:'Peristeri',phone:'+30 210 577 3000',email:'info@voltis.gr',afm:'099 333 444',doy:'Peristeriou'});
    const s4=mk(A.partners,'par',{name:'Attica Site Logistics',category:'Other',address:'Piraeus',phone:'+30 210 422 4000',email:'ops@atticalogistics.gr',afm:'800 555 666',doy:'Piraeus'});
    const s5=mk(A.partners,'par',{name:'Hydroplan Mechanical',category:'Subcontractor',address:'Nea Ionia',phone:'+30 210 271 5500',email:'contracts@hydroplan.gr',afm:'046 778 991',doy:'Nea Ionia'});

    const cmts = [
      {p:p1,pt:s1,type:'Purchase Order',scope:'Ready-mix concrete, blocks A–C',amt:26000,date:'2026-03-01'},
      {p:p1,pt:s1,type:'Purchase Order',scope:'Reinforcement steel, second delivery',amt:11500,date:'2026-05-14'},
      {p:p1,pt:s2,type:'Subcontract',scope:'Masonry and rendering, block A',amt:22000,date:'2026-04-02'},
      {p:p2,pt:s3,type:'Subcontract',scope:'Electrical rough-in and fit-out',amt:31000,date:'2026-08-20'},
      {p:p2,pt:s2,type:'Subcontract',scope:'External masonry',amt:38000,date:'2026-06-10'},
      {p:p2,pt:s5,type:'Subcontract',scope:'Plumbing and heating',amt:27500,date:'2026-09-01'},
      {p:p3,pt:s4,type:'Other',scope:'Site logistics and waste, 6 months',amt:19000,date:'2026-02-10'},
      {p:p3,pt:s5,type:'Subcontract',scope:'HVAC replacement, east wing',amt:74000,date:'2026-03-15'},
      {p:p3,pt:s3,type:'Subcontract',scope:'Lighting and low-voltage',amt:52000,date:'2026-04-05'},
      {p:p4,pt:s1,type:'Purchase Order',scope:'Structural concrete package',amt:58000,date:'2027-01-15'},
      {p:p5,pt:s2,type:'Subcontract',scope:'Shell and cladding',amt:41000,date:'2026-05-02'}
    ];
    const cIds = cmts.map((x,i)=>mk(A.commitments,'cmt',{code:`CMT-${String(i+1).padStart(3,'0')}`,
      projectId:x.p, employerId:A.projects.find(q=>q.id===x.p).employerId, partnerId:x.pt,
      type:x.type, scope:x.scope, agreedAmount:x.amt, startDate:x.date}));

    const pl = (i, entries) => mk(A.partnerLedgers,'pled',
      {code:`PL-${String(A.partnerLedgers.length+1).padStart(3,'0')}`, commitmentId:cIds[i], entries});

    pl(0,[ent('2026-03-20','Concrete delivery, block A',0,14500,0,0),
          ent('2026-04-25','Partial settlement',12000,0,0,0),
          ent('2026-06-12','Concrete delivery, block B',0,9800,0,0)]);
    pl(1,[ent('2026-05-28','Rebar delivery',0,11500,0,0)]);
    pl(2,[ent('2026-05-08','Masonry, block A — stage 1',0,12000,0,2500),
          ent('2026-06-30','Payment on account',9000,0,2500,0),
          ent('2026-08-14','Masonry, block A — stage 2',0,10000,0,0)]);
    pl(3,[ent('2026-09-14','Electrical rough-in',0,22000,0,0),
          ent('2026-11-02','Payment on account',14000,0,0,0)]);
    pl(4,[ent('2026-07-18','External masonry — stage 1',0,20000,0,0),
          ent('2026-09-22','Payment on account',20000,0,0,0)]);
    pl(5,[ent('2026-10-05','Plumbing first fix',0,13000,0,0)]);
    pl(6,[ent('2026-02-20','Site logistics — February',0,6400,0,0),
          ent('2026-03-25','Settled in full',6400,0,0,0),
          ent('2026-04-22','Site logistics — March',0,6100,0,0)]);
    pl(7,[ent('2026-04-10','HVAC plant procurement',0,44000,0,0),
          ent('2026-06-01','Payment on account',30000,0,0,0)]);
    pl(8,[ent('2026-05-20','Lighting first fix',0,18000,0,0)]);
    pl(9,[]);
    pl(10,[ent('2026-06-15','Shell erection — stage 1',0,16000,0,0),
           ent('2026-07-30','Payment on account',16000,0,0,0)]);

    const cl = (code,employerId,projectId,entries) => mk(A.clientLedgers,'cled',{code,employerId,projectId,entries});
    cl('CL-001',c1,p1,[ent('2026-03-15','Foundation works progress claim',28000,0,4000,0),
                       ent('2026-04-10','1st client instalment',0,25000,0,4000),
                       ent('2026-06-20','Frame structure progress claim',31000,0,0,0),
                       ent('2026-07-05','2nd client instalment',0,20000,0,3000)]);
    cl('CL-002',c2,p2,[ent('2026-05-02','Contract advance',0,30000,0,6000),
                       ent('2026-08-18','Masonry progress claim',42000,0,0,0),
                       ent('2026-10-30','3rd client instalment',0,35000,0,4000)]);
    cl('CL-003',c3,p3,[ent('2026-02-01','Mobilisation invoice',45000,0,0,0),
                       ent('2026-03-28','1st client instalment',0,45000,0,0),
                       ent('2026-06-15','Fit-out progress claim',68000,0,0,0)]);
    cl('CL-004',c4,p5,[ent('2026-05-20','Shell progress claim',24000,0,3000,0),
                       ent('2026-07-12','1st client instalment',0,24000,0,3000)]);

    return { mode:'erga', ...A };
  }

  function sampleYpiresies(){
    const B = blank();
    const mkB = (arr,pfx,o) => { const x={id:`${pfx}_${B.seq++}`,...o}; arr.push(x); return x.id; };
    const entB = (date,reason,iDr,iCr,cDr,cCr) =>
      ({id:`ent_${B.seq++}`,date,reason,invoiceDebit:iDr,invoiceCredit:iCr,cashDebit:cDr,cashCredit:cCr});
    const b1=mkB(B.clients,'cli',{name:'Hellenic Retail Group',address:'Syngrou Ave 45, Athens',phone:'+30 210 900 1000',email:'finance@hrg.gr',afm:'800 777 888',doy:'Athens Corporate'});
    const b2=mkB(B.clients,'cli',{name:'Maria Georgiou',address:'Tsimiski 60, Thessaloniki',phone:'+30 698 200 3000',email:'m.georgiou@example.gr',afm:'133 444 555',doy:'Thessaloniki A'});
    const q1=mkB(B.projects,'prj',{code:'SRV-001',title:'Building Permit Documentation',employerId:b1,location:'Athens',periodStart:'2026-01',periodEnd:'2026-03',agreedInvoice:18000,agreedCash:0});
    const q2=mkB(B.projects,'prj',{code:'SRV-002',title:'Structural Assessment Study',employerId:b2,location:'Thessaloniki',periodStart:'2026-04',periodEnd:'2026-05',agreedInvoice:6500,agreedCash:1500});
    const t1=mkB(B.partners,'par',{name:'Geoscan Surveying',category:'Subcontractor',address:'Athens',phone:'+30 210 300 4000',email:'info@geoscan.gr',afm:'099 888 777',doy:'Athens A'});
    const k1=mkB(B.commitments,'cmt',{code:'CMT-001',projectId:q1,employerId:b1,partnerId:t1,type:'Subcontract',scope:'Topographic survey and site plans',agreedAmount:3200,startDate:'2026-01-28'});
    mkB(B.partnerLedgers,'pled',{code:'PL-001',commitmentId:k1,entries:[entB('2026-02-02','Topographic survey',0,2800,0,0)]});
    mkB(B.clientLedgers,'cled',{code:'CL-001',employerId:b1,projectId:q1,entries:[
      entB('2026-01-20','Phase 1 fee invoice',9000,0,0,0), entB('2026-02-28','1st client payment',0,9000,0,0)]});
    mkB(B.clientLedgers,'cled',{code:'CL-002',employerId:b2,projectId:q2,entries:[
      entB('2026-04-05','Study fee invoice',6500,0,1500,0), entB('2026-05-12','Client payment',0,4000,0,1500)]});
    return { mode:'ypiresies', ...B };
  }


  /* ── persistence ───────────────────────────────────────────────────
     Export/import is the prototype's stand-in for real storage. In the
     local build this becomes SQLite; in the web build, an HTTP client.
     Either way the shape below is the contract.                        */

  function serialize() {
    return { mode, ...ws() };
  }
  function load(payload) {
    const target = WORKSPACES[payload.mode] || ws();
    ['clients','projects','partners','commitments','clientLedgers','partnerLedgers','seq']
      .forEach(k => { if (payload[k] !== undefined) target[k] = payload[k]; });
    if (payload.mode) mode = payload.mode;
  }
  function reset() {
    WORKSPACES[mode] = blank();
  }

  /* ── public API ────────────────────────────────────────────────────
     app.js talks to the data only through these.                       */
  return {
    /* workspace */
    get mode() { return mode; },
    setMode(next) { if (WORKSPACES[next]) mode = next; },
    terms: () => TERMS[mode],

    /* collections */
    clients:        () => ws().clients,
    projects:       () => ws().projects,
    partners:       () => ws().partners,
    commitments:    () => ws().commitments,
    clientLedgers:  () => ws().clientLedgers,
    partnerLedgers: () => ws().partnerLedgers,
    counts: () => ({
      clients: ws().clients.length,
      projects: ws().projects.length,
      partners: ws().partners.length,
      commitments: ws().commitments.length,
      clientLedgers: ws().clientLedgers.length,
      partnerLedgers: ws().partnerLedgers.length
    }),

    /* records by id */
    client:        id => byId(ws().clients, id),
    project:       id => byId(ws().projects, id),
    partner:       id => byId(ws().partners, id),
    commitment:    id => byId(ws().commitments, id),
    clientLedger:  id => byId(ws().clientLedgers, id),
    partnerLedger: id => byId(ws().partnerLedgers, id),

    /* relations */
    clientLedgerOf, partnerLedgerOf,
    commitmentsOf, commitmentsForPartner, projectsOf,
    /* the partner + project + client a partner ledger belongs to */
    ledgerContext(ledger) {
      const commitment = ledger ? byId(ws().commitments, ledger.commitmentId) : null;
      const project = commitment ? byId(ws().projects, commitment.projectId) : null;
      return {
        commitment,
        project,
        partner: commitment ? byId(ws().partners, commitment.partnerId) : null,
        client: project ? byId(ws().clients, project.employerId) : null
      };
    },

    /* mutations */
    createClient, updateClient, deleteClient,
    createPartner, updatePartner, deletePartner,
    createProject, updateProject, deleteProject,
    createCommitment, updateCommitment, deleteCommitment,
    ensureClientLedger,
    addEntry, updateEntry, removeEntry,

    /* calculations */
    totals, commitmentPosition, projectPosition, portfolio, band, bandLabel,

    /* period helpers */
    monthLabel, monthSpan, periodText, durationText,
    months: () => MONTHS.slice(),

    /* lookup pools */
    locationPool: () => uniqSort([...SEED_LOCATIONS, ...ws().projects.map(p => p.location)]),
    taxOfficePool: () => uniqSort([
      ...SEED_TAX_OFFICES,
      ...ws().clients.map(c => c.doy),
      ...ws().partners.map(p => p.doy)
    ]),

    /* persistence */
    serialize, load, reset, sample
  };
})();
