/* ══════════════════════════════════════════════════════════════════════════
   i18n.js — language dictionary and translation helper
   ══════════════════════════════════════════════════════════════════════════

   Loaded before store.js: both store.js (terms, validation messages) and
   app.js (every rendered string) read through I18N.t(key, vars) rather than
   holding English literals. Adding a language means adding one more entry
   under DICT below — nothing else moves.

   `vars` does simple `{name}` substitution; there is no plural engine, so a
   count-dependent string picks its own key (see `err.clientInUse` style
   callers) or is built by the caller from smaller translated parts.
   ══════════════════════════════════════════════════════════════════════════ */

export const I18N = (function () {
  'use strict';

  const DICT = {
    en: {
      terms: {
        erga:      { J: 'Project', Js: 'Projects', j: 'project', js: 'projects', pfx: 'PRJ' },
        ypiresies: { J: 'Service', Js: 'Services', j: 'service', js: 'services', pfx: 'SRV' }
      },
      months: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
      strings: {
        appSub: 'Project Finance',
        groupDelivery: 'Delivery', groupLedgers: 'Ledgers', groupReview: 'Review',
        navClients: 'Clients', navPartners: 'Partners',
        navClientLedgers: 'Client Ledgers', navPartnerLedgers: 'Partner Ledgers',
        navDashboard: 'Dashboard',
        modeErga: 'Projects', modeYpiresies: 'Services',
        titleTheme: 'Toggle light / dark', titleExport: 'Export JSON', titleImport: 'Import JSON',
        titleSample: 'Load sample data into this workspace', titleReset: 'Clear this workspace',

        monthNone: '', monthWord: 'month', monthWords: 'months',
        dash: '—',

        metaProjectsSub: 'Every {j} belongs to one client. Click a row for its details; open commitments from the last column.',
        metaCommitmentsTitle: 'Commitments',
        metaCommitmentsSub: 'Partners engaged on this {j}, each at an agreed value. A partner may hold several.',
        metaClientsTitle: 'Clients',
        metaClientsSub: 'The paying parties. Click a row for details; open their {j} list from the last column.',
        metaPartnersTitle: 'Partners',
        metaPartnersSub: 'Subcontractors, suppliers and others. Click a row for details; open their commitments from the last column.',
        metaPartnerCmtsTitle: 'Commitments',
        metaPartnerCmtsSub: 'Every commitment this partner holds, across all {js}.',
        metaClientLedgersTitle: 'Client Ledgers',
        metaClientLedgersSub: 'One ledger per {j}. Debits are what you invoiced; credits are what the client paid.',
        metaPartnerLedgersTitle: 'Partner Ledgers',
        metaPartnerLedgersSub: 'One ledger per commitment. Credits are what the partner billed you; debits are what you paid.',
        metaDashboardTitle: 'Dashboard',
        metaDashboardSub: 'Portfolio roll-up across all {js}, clients and partners.',

        workspaceServices: 'Services workspace', workspaceProjects: 'Projects workspace',
        crumbBack: '← {label}', partnerFallback: 'Partner', clearFilter: 'Clear filter',
        clientFilterChip: 'Client: {name}',

        actNewJ: 'New {j}', actEditJ: 'Edit {j}', actClientLedger: 'Client ledger',
        actAssignPartner: 'Assign partner', actNewClient: 'New client', actNewPartner: 'New partner',
        actEditPartner: 'Edit partner',

        registerJ: '{J} register', registerJSub: 'Click a row for {j} details. Click a client name for theirs. Commitments open from the last column.',
        searchProjects: 'Search {js}, clients, locations',
        noJsMatch: 'No {js} match this view.',
        colCode: 'Code', colClient: 'Client', colRevenue: 'Revenue', colCommitted: 'Committed',
        colMargin: 'Projected margin', colMarginShort: 'Margin', colStatus: 'Status', colCmts: 'Cmts', colOpen: 'Open',
        commitmentsArrow: 'Commitments →',

        cellClient: 'Client', cellLocation: 'Location', cellPeriod: 'Period', cellDuration: 'Duration',
        statContractedRevenue: 'Contracted revenue', noteInvoicedCash: 'Invoiced + cash agreed with client',
        statCommittedCost: 'Committed cost', noteCommittedCost: '{count} commitments · {pct} of revenue',
        statProjectedMargin: 'Projected margin', noteMarginBand: '{pct} · {band}',
        statPayable: 'Payable to partners', notePayable: 'Billed by partners, not yet paid',
        panelCommitments: 'Commitments',
        panelCommitmentsSub: 'A commitment is a partner engaged at an agreed value — a subcontract for work, a purchase order for materials. The same partner may hold more than one.',
        searchCommitments: 'Search partners, scope',
        searchJsScope: 'Search {js}, scope',
        noCommitmentsYet: 'No partners assigned to this {j} yet.',
        colPartner: 'Partner', colTypeScope: 'Type &amp; scope', colAgreed: 'Agreed', colBilled: 'Billed',
        colPaid: 'Paid', colOutstanding: 'Outstanding', colLeftToBill: 'Left to bill', colLedger: 'Ledger',
        ledgerArrow: 'Ledger →', btnEdit: 'Edit', btnDelete: 'Delete',

        registerClient: 'Client register', registerClientSub: 'Click a row for client details. Their {j} list opens from the last column.',
        searchClients: 'Search clients, VAT number, tax office, email',
        colVatOffice: 'VAT / Tax office', colContact: 'Contact',
        noClientsMatch: 'No clients match this search.',
        jsArrow: '{Js} →',

        registerPartner: 'Partner register', registerPartnerSub: 'Click a row for partner details. Their commitments open from the last column.',
        searchPartners: 'Search partners, category, VAT number',
        colCategory: 'Category',
        noPartnersMatch: 'No partners match this search.',
        onNJs: 'on {n} {j}',

        cellCategory: 'Category', cellVat: 'VAT number', cellTaxOffice: 'Tax office', cellContact: 'Contact',
        statCommitments: 'Commitments', noteOnNJs: 'On {n} {js}',
        statAgreedValue: 'Agreed value', noteAgreedValue: 'Total committed to this partner',
        statBilledToYou: 'Billed to you', noteBilledPct: '{pct} of agreed',
        statOutstanding: 'Outstanding', noteBilledNotPaid: 'Billed, not yet paid',
        panelCommitmentsHeld: 'Commitments held', panelCommitmentsHeldSub: 'Every engagement with this partner across the portfolio.',
        noCommitmentsHeld: 'No commitments held.',

        boxInvoiceDebits: 'Invoice debits', boxInvoiceCredits: 'Invoice credits',
        boxCashDebits: 'Cash debits', boxNetReceivable: 'Net receivable',
        boxReceivable: 'Receivable', boxNetPosition: 'Net position',

        colHash: '#', colDate: 'Date', colDescription: 'Description',
        colInvDebit: 'Inv. debit', colInvCredit: 'Inv. credit', colCashDebit: 'Cash debit', colCashCredit: 'Cash credit',
        noEntries: 'No entries recorded.',
        partnerAndJ: 'Partner · {J}',

        consolidateAll: 'Consolidate all', searchLedgers: 'Search ledgers',
        consolidatedTitle: 'Consolidated — {n} ledgers',
        consolidatedClientSub: 'Every entry across all client ledgers, in date order.',
        consolidatedPartnerSub: 'Every entry across all partner ledgers, in date order.',
        clientLedgerFallback: 'Client ledger', clientLedgerSub: 'Debits are what you have invoiced the client; credits are what they have paid.',
        btnClient: 'Client', btnNewEntry: 'New entry', noLedgerSelected: 'No ledger selected.', noLedgers: 'No ledgers.',

        searchPartnersCmts: 'Search partners, commitments',
        partnerLedgerFallback: 'Partner ledger', partnerLedgerSub: 'Credits are what the partner has billed you; debits are what you have paid them.',
        btnPartner: 'Partner',
        cellCommitment: 'Commitment', cellType: 'Type', cellAgreedValue: 'Agreed value',
        chipOverrun: 'Overrun', overrunNote: 'Billed {billed} against an agreed {agreed} — {over} over.',

        statContractedRevenueD: 'Contracted revenue', noteProjectsClients: '{n} {js} · {clients} clients',
        noteCommitmentsN: '{n} commitments',
        noteMarginOfRevenue: '{pct} of revenue',
        statNetWorkingCapital: 'Net working capital', noteReceivableLessPayable: 'Receivable less payable',
        marginByJ: 'Margin by {j}', marginByJSub: 'Committed cost as a share of contracted revenue. Anything under 15% margin is flagged.',
        noJs: 'No {js}.',
        needsAttention: 'Needs attention',
        needsAttentionSub: '{n} {j} at or below a 15% projected margin.',
        allHealthySub: 'Every {j} is above a 15% projected margin.',
        nothingFlagged: 'Nothing flagged.',
        colLeftToCommit: 'Left to commit', reviewArrow: 'Review →',

        btnClose: 'Close',
        subProjectRecord: '{J} record, contract position and commitments.',
        factJCode: '{J} code', factClient: 'Client', factLocation: 'Location', factPeriod: 'Period', factDuration: 'Duration',
        factContractedInvoiced: 'Contracted — invoiced', factContractedCash: 'Contracted — cash', factContractedRevenue: 'Contracted revenue',
        secPosition: 'Position', statReceivable: 'Receivable', noteInvoicedNotReceived: 'Invoiced, not received',
        statPayableShort: 'Payable', noteBilledNotPaid2: 'Billed, not paid',
        secCommitments: 'Commitments', noPartnersAssigned: 'No partners assigned yet.',
        openCommitmentsArrow: 'Open commitments →',

        subClientRecord: 'Client record and portfolio position.',
        factAddress: 'Address', factPhone: 'Phone', factEmail: 'Email', factVat: 'VAT number', factTaxOffice: 'Tax office',
        secPortfolio: 'Portfolio', statReceived: 'Received',
        noJsYet: 'No {js} yet.', btnDetails: 'Details', openJsArrow: 'Open {Js} →',

        subPartnerRecord: 'Partner record and exposure across the portfolio.',
        secExposure: 'Exposure', factCategory: 'Category',

        phName: 'Name / company', phAddress: 'Address', phPhone: 'Phone', phEmail: 'Email',
        phVat: 'VAT number', phTaxOffice: 'Tax office — start typing…',
        titleEdit: 'Edit {name}', titleNewClient: 'New client',
        subUpdateClient: 'Update this client record.', subNewClient: 'Register a paying party with full contact and tax details.',
        btnCancel: 'Cancel', btnSaveChanges: 'Save changes', btnSaveClient: 'Save client',

        titleNewPartner: 'New partner',
        subUpdatePartner: 'Update this partner record.', subNewPartner: 'Register a subcontractor, supplier, or other partner.',
        lblCategory: 'Category', catSubcontractor: 'Subcontractor', catSupplier: 'Supplier', catOther: 'Other',
        btnSavePartner: 'Save partner',

        titleNewJ: 'New {j}',
        subUpdateProject: 'Update this {j}. Duration is calculated from the period.',
        subNewProject: 'Every {j} belongs to one client. Duration is calculated from the period.',
        phJTitle: '{J} title', lblClient: 'Client', optNewClient: '+ Create a new client…',
        newClientHead: 'New client', btnUseExisting: 'Use an existing client',
        phLocation: 'Location — start typing…',
        lblPeriod: 'Period', subFirstMonth: 'First month', subLastMonth: 'Last month',
        lblContractedValue: 'Contracted value', subInvoiced: 'Invoiced', subCash: 'Cash',
        btnSaveJ: 'Save {j}',
        alertNoClients: 'There are no clients yet — create one here.',
        phChooseMonth: 'Choose a month', ariaChooseMonthYear: 'Choose month and year',
        ariaPrevYear: 'Previous year', ariaNextYear: 'Next year', btnClear: 'Clear',
        hintPickBoth: 'Pick both months', hintOrder: 'Last month is before the first',

        titleEditCode: 'Edit {code}', titleAssignPartner: 'Assign partner',
        subCommitmentEdit: 'Commitment on {title}. The {j} it belongs to cannot be changed.',
        subCommitmentNew: 'Create a commitment on {title}. A partner may hold several on the same {j}.',
        confirmNoPartners: 'There are no partners yet. Create one now?',
        lblPartner: 'Partner', optPartner: '{name} — {category}',
        lblType: 'Type', typeSubcontract: 'Subcontract', typePurchaseOrder: 'Purchase Order', typeOther: 'Other',
        phAgreedValue: 'Agreed value', phScope: 'Scope — e.g. Ready-mix concrete, blocks A–C',
        lblStartDate: 'Start date',
        noteCommitmentEdit: 'Changing the agreed value re-derives what remains on this commitment, and the margin on the {j}.',
        noteCommitmentExisting: 'This {j} already has {n} {commitment}. A new one is always created — existing commitments are never merged.',
        noteCommitmentFirst: 'This will be the first commitment on this {j}. Its partner ledger is created at the same time.',
        btnCreateCommitment: 'Create commitment',
        commitmentWord: 'commitment', commitmentsWord: 'commitments',

        titleEditEntry: 'Edit entry', titleNewClientEntry: 'New client ledger entry', titleNewPartnerEntry: 'New partner ledger entry',
        subClientEntry: 'Debit what you invoice the client; credit what they pay you.',
        subPartnerEntry: 'Credit what the partner bills you; debit what you pay them.',
        lblDate: 'Date', phDescription: 'Description',
        phInvDebit: 'Invoice debit', phInvCredit: 'Invoice credit', phCashDebit: 'Cash debit', phCashCredit: 'Cash credit',
        noteEntryEdit: 'Every balance this entry feeds is recalculated from the new figures.',
        btnRecordEntry: 'Record entry',

        confirmDeleteNamed: 'Delete {name}? This cannot be undone.',
        confirmDeleteProject: 'Delete {title}?{also}\n\nThis cannot be undone.',
        alsoCommitments: '\n\nIts {n} {commitment} and every ledger entry recorded against them go too.',
        confirmDeleteCommitment: 'Delete commitment {code}?{also}\n\nThis cannot be undone.',
        alsoLedgerEntries: '\n\nIts partner ledger and {n} {entry} go with it.',
        entryWord: 'entry', entriesWord: 'entries',
        confirmDeleteEntry: 'Delete this entry? Every balance it feeds is recalculated.',

        alertBadJson: 'That file is not valid JSON. Export a workspace first to see the expected shape.',
        confirmImport: 'Replace this workspace with the contents of that file? Anything already here is lost.',
        confirmReset: 'Clear every record in this workspace? This cannot be undone.',
        confirmSample: 'Replace this workspace with sample data? Anything already here is lost.',
        alertClientNotReadBack: 'The client was saved but could not be read back. Try again.',
        alertLedgerNotOpened: 'That ledger could not be opened. Try again.',

        bandNeg: 'Overrun', bandWarn: 'Tight', bandPos: 'Healthy',

        errClientName: 'A client needs a name.', errClientDup: 'A client with this name already exists.',
        errClientGone: 'That client no longer exists.',
        errClientInUse: 'This client still has {n} {j}. Remove or reassign them first.',
        errPartnerName: 'A partner needs a name.', errPartnerDup: 'A partner with this name already exists.',
        errPartnerGone: 'That partner no longer exists.',
        errPartnerInUse: 'This partner is engaged on {n} {commitment}. Remove those first.',
        errProjectTitle: 'A {j} needs a title.', errPickClient: 'Pick a client, or create one.',
        errPeriodOrder: 'The last month falls before the first month.',
        errProjectGone: 'That {j} no longer exists.', errPickPartner: 'Pick a partner.',
        errCommitmentGone: 'That commitment no longer exists.', errLedgerGone: 'That ledger no longer exists.',
        errEntryDate: 'An entry needs a date.', errEntryGone: 'That entry no longer exists.',

        titleBackup: 'Download a backup of the whole database',
        roleAdmin: 'Administrator', roleEditor: 'Editor', roleReader: 'Read only',
        readOnlyBanner: 'Read-only access: you can look at everything, but not change it.',
        signedInAs: 'Signed in as {user}', buildLabel: 'Build {build}',
        btnFeedback: 'Feedback', titleFeedback: 'Send feedback',
        subFeedback: 'A problem, an idea or a question. It reaches the administrator with the screen you are on.',
        phFeedback: 'What happened, or what you would like to change…',
        lblScreenshots: 'Screenshots (up to {n}): paste with Ctrl+V or choose files',
        btnChooseFiles: 'Choose files', btnRemove: 'Remove', btnSend: 'Send',
        feedbackSent: 'Thank you. Your feedback was sent (number {id}).',
        feedbackTooMany: 'At most {n} screenshots.', feedbackNotImage: 'Only images can be attached, up to {mb} MB each.',
        errNetwork: 'The server could not be reached. Check the connection and try again.',
        errSession: 'Your session has ended. The page will reload so you can sign in again.'
      }
    },

    el: {
      terms: {
        erga:      { J: 'Έργο', Js: 'Έργα', j: 'έργο', js: 'έργα', pfx: 'PRJ' },
        ypiresies: { J: 'Υπηρεσία', Js: 'Υπηρεσίες', j: 'υπηρεσία', js: 'υπηρεσίες', pfx: 'SRV' }
      },
      months: ['Ιαν','Φεβ','Μαρ','Απρ','Μαϊ','Ιουν','Ιουλ','Αυγ','Σεπ','Οκτ','Νοε','Δεκ'],
      strings: {
        appSub: 'Οικονομικά Έργων',
        groupDelivery: 'Υλοποίηση', groupLedgers: 'Καρτέλες', groupReview: 'Επισκόπηση',
        navClients: 'Πελάτες', navPartners: 'Συνεργάτες',
        navClientLedgers: 'Καρτέλες Πελατών', navPartnerLedgers: 'Καρτέλες Συνεργατών',
        navDashboard: 'Πίνακας Ελέγχου',
        modeErga: 'Έργα', modeYpiresies: 'Υπηρεσίες',
        titleTheme: 'Εναλλαγή φωτεινού / σκοτεινού', titleExport: 'Εξαγωγή JSON', titleImport: 'Εισαγωγή JSON',
        titleSample: 'Φόρτωση δειγματικών δεδομένων σε αυτό το χώρο εργασίας', titleReset: 'Εκκαθάριση αυτού του χώρου εργασίας',

        monthNone: '', monthWord: 'μήνας', monthWords: 'μήνες',
        dash: '—',

        metaProjectsSub: 'Κάθε {j} ανήκει σε έναν πελάτη. Κάντε κλικ σε μια γραμμή για λεπτομέρειες· ανοίξτε τις αναλήψεις από την τελευταία στήλη.',
        metaCommitmentsTitle: 'Αναλήψεις',
        metaCommitmentsSub: 'Συνεργάτες που εμπλέκονται σε αυτό {j}, ο καθένας με συμφωνημένη αξία. Ένας συνεργάτης μπορεί να έχει περισσότερες.',
        metaClientsTitle: 'Πελάτες',
        metaClientsSub: 'Οι πληρώνοντες. Κάντε κλικ για λεπτομέρειες· ανοίξτε τη λίστα {j} τους από την τελευταία στήλη.',
        metaPartnersTitle: 'Συνεργάτες',
        metaPartnersSub: 'Υπεργολάβοι, προμηθευτές και άλλοι. Κάντε κλικ για λεπτομέρειες· ανοίξτε τις αναλήψεις τους από την τελευταία στήλη.',
        metaPartnerCmtsTitle: 'Αναλήψεις',
        metaPartnerCmtsSub: 'Κάθε ανάληψη αυτού του συνεργάτη, σε όλα τα {js}.',
        metaClientLedgersTitle: 'Καρτέλες Πελατών',
        metaClientLedgersSub: 'Μια καρτέλα ανά {j}. Η χρέωση είναι ό,τι έχετε τιμολογήσει· η πίστωση είναι ό,τι πλήρωσε ο πελάτης.',
        metaPartnerLedgersTitle: 'Καρτέλες Συνεργατών',
        metaPartnerLedgersSub: 'Μια καρτέλα ανά ανάληψη. Η πίστωση είναι ό,τι σας χρέωσε ο συνεργάτης· η χρέωση είναι ό,τι πληρώσατε.',
        metaDashboardTitle: 'Πίνακας Ελέγχου',
        metaDashboardSub: 'Συγκεντρωτική εικόνα όλου του χαρτοφυλακίου — {js}, πελάτες και συνεργάτες.',

        workspaceServices: 'Χώρος εργασίας υπηρεσιών', workspaceProjects: 'Χώρος εργασίας έργων',
        crumbBack: '← {label}', partnerFallback: 'Συνεργάτης', clearFilter: 'Καθαρισμός φίλτρου',
        clientFilterChip: 'Πελάτης: {name}',

        actNewJ: 'Νέο {j}', actEditJ: 'Επεξεργασία {j}', actClientLedger: 'Καρτέλα πελάτη',
        actAssignPartner: 'Ανάθεση συνεργάτη', actNewClient: 'Νέος πελάτης', actNewPartner: 'Νέος συνεργάτης',
        actEditPartner: 'Επεξεργασία συνεργάτη',

        registerJ: 'Μητρώο {J}', registerJSub: 'Κάντε κλικ σε μια γραμμή για λεπτομέρειες {j}. Κάντε κλικ στο όνομα πελάτη για το δικό του. Οι αναλήψεις ανοίγουν από την τελευταία στήλη.',
        searchProjects: 'Αναζήτηση {js}, πελατών, τοποθεσιών',
        noJsMatch: 'Κανένα {js} δεν ταιριάζει με αυτήν την προβολή.',
        colCode: 'Κωδικός', colClient: 'Πελάτης', colRevenue: 'Έσοδα', colCommitted: 'Δεσμευμένο',
        colMargin: 'Προβλεπόμενο περιθώριο', colMarginShort: 'Περιθώριο', colStatus: 'Κατάσταση', colCmts: 'Αν.', colOpen: 'Άνοιγμα',
        commitmentsArrow: 'Αναλήψεις →',

        cellClient: 'Πελάτης', cellLocation: 'Τοποθεσία', cellPeriod: 'Περίοδος', cellDuration: 'Διάρκεια',
        statContractedRevenue: 'Συμβατικά έσοδα', noteInvoicedCash: 'Τιμολόγηση + μετρητά συμφωνημένα με τον πελάτη',
        statCommittedCost: 'Δεσμευμένο κόστος', noteCommittedCost: '{count} αναλήψεις · {pct} των εσόδων',
        statProjectedMargin: 'Προβλεπόμενο περιθώριο', noteMarginBand: '{pct} · {band}',
        statPayable: 'Πληρωτέο σε συνεργάτες', notePayable: 'Τιμολογημένο από συνεργάτες, μη πληρωμένο',
        panelCommitments: 'Αναλήψεις',
        panelCommitmentsSub: 'Μια ανάληψη είναι ένας συνεργάτης με συμφωνημένη αξία — υπεργολαβή για εργασία, εντολή αγοράς για υλικά. Ο ίδιος συνεργάτης μπορεί να έχει περισσότερες από μία.',
        searchCommitments: 'Αναζήτηση συνεργατών, αντικειμένου',
        searchJsScope: 'Αναζήτηση {js}, αντικειμένου',
        noCommitmentsYet: 'Δεν έχουν ανατεθεί συνεργάτες σε αυτό {j} ακόμα.',
        colPartner: 'Συνεργάτης', colTypeScope: 'Τύπος &amp; αντικείμενο', colAgreed: 'Συμφωνηθέν', colBilled: 'Τιμολογημένο',
        colPaid: 'Πληρωμένο', colOutstanding: 'Εκκρεμές', colLeftToBill: 'Υπόλοιπο τιμολόγησης', colLedger: 'Καρτέλα',
        ledgerArrow: 'Καρτέλα →', btnEdit: 'Επεξεργασία', btnDelete: 'Διαγραφή',

        registerClient: 'Μητρώο πελατών', registerClientSub: 'Κάντε κλικ σε μια γραμμή για λεπτομέρειες πελάτη. Η λίστα {j} του ανοίγει από την τελευταία στήλη.',
        searchClients: 'Αναζήτηση πελατών, ΑΦΜ, ΔΟΥ, email',
        colVatOffice: 'ΑΦΜ / ΔΟΥ', colContact: 'Επικοινωνία',
        noClientsMatch: 'Κανένας πελάτης δεν ταιριάζει με αυτή την αναζήτηση.',
        jsArrow: '{Js} →',

        registerPartner: 'Μητρώο συνεργατών', registerPartnerSub: 'Κάντε κλικ σε μια γραμμή για λεπτομέρειες συνεργάτη. Οι αναλήψεις του ανοίγουν από την τελευταία στήλη.',
        searchPartners: 'Αναζήτηση συνεργατών, κατηγορίας, ΑΦΜ',
        colCategory: 'Κατηγορία',
        noPartnersMatch: 'Κανένας συνεργάτης δεν ταιριάζει με αυτή την αναζήτηση.',
        onNJs: 'σε {n} {j}',

        cellCategory: 'Κατηγορία', cellVat: 'ΑΦΜ', cellTaxOffice: 'ΔΟΥ', cellContact: 'Επικοινωνία',
        statCommitments: 'Αναλήψεις', noteOnNJs: 'Σε {n} {js}',
        statAgreedValue: 'Συμφωνηθείσα αξία', noteAgreedValue: 'Συνολικό δεσμευμένο προς αυτόν τον συνεργάτη',
        statBilledToYou: 'Τιμολογημένο σε εσάς', noteBilledPct: '{pct} του συμφωνηθέντος',
        statOutstanding: 'Εκκρεμές', noteBilledNotPaid: 'Τιμολογημένο, μη πληρωμένο',
        panelCommitmentsHeld: 'Αναλήψεις συνεργάτη', panelCommitmentsHeldSub: 'Κάθε δέσμευση με αυτόν τον συνεργάτη σε όλο το χαρτοφυλάκιο.',
        noCommitmentsHeld: 'Δεν υπάρχουν αναλήψεις.',

        boxInvoiceDebits: 'Χρεώσεις τιμολογίου', boxInvoiceCredits: 'Πιστώσεις τιμολογίου',
        boxCashDebits: 'Χρεώσεις μετρητών', boxNetReceivable: 'Καθαρή απαιτούμενα',
        boxReceivable: 'Απαιτούμενα', boxNetPosition: 'Καθαρή θέση',

        colHash: '#', colDate: 'Ημ/νία', colDescription: 'Περιγραφή',
        colInvDebit: 'Χρέωση τιμ.', colInvCredit: 'Πίστωση τιμ.', colCashDebit: 'Χρέωση μετρ.', colCashCredit: 'Πίστωση μετρ.',
        noEntries: 'Δεν έχουν καταχωρηθεί εγγραφές.',
        partnerAndJ: 'Συνεργάτης · {J}',

        consolidateAll: 'Συγκέντρωση όλων', searchLedgers: 'Αναζήτηση καρτέλων',
        consolidatedTitle: 'Συγκεντρωτικά — {n} καρτέλες',
        consolidatedClientSub: 'Κάθε εγγραφή σε όλες τις καρτέλες πελατών, σε χρονολογική σειρά.',
        consolidatedPartnerSub: 'Κάθε εγγραφή σε όλες τις καρτέλες συνεργατών, σε χρονολογική σειρά.',
        clientLedgerFallback: 'Καρτέλα πελάτη', clientLedgerSub: 'Η χρέωση είναι ό,τι έχετε τιμολογήσει στον πελάτη· η πίστωση είναι ό,τι πλήρωσε.',
        btnClient: 'Πελάτης', btnNewEntry: 'Νέα εγγραφή', noLedgerSelected: 'Δεν έχει επιλεγεί καρτέλα.', noLedgers: 'Δεν υπάρχουν καρτέλες.',

        searchPartnersCmts: 'Αναζήτηση συνεργατών, αναλήψεων',
        partnerLedgerFallback: 'Καρτέλα συνεργάτη', partnerLedgerSub: 'Η πίστωση είναι ό,τι σας έχει τιμολογήσει ο συνεργάτης· η χρέωση είναι ό,τι του έχετε πληρώσει.',
        btnPartner: 'Συνεργάτης',
        cellCommitment: 'Ανάληψη', cellType: 'Τύπος', cellAgreedValue: 'Συμφωνηθείσα αξία',
        chipOverrun: 'Υπέρβαση', overrunNote: 'Τιμολογήθηκε {billed} έναντι συμφωνηθέντος {agreed} — {over} παραπάνω.',

        statContractedRevenueD: 'Συμβατικά έσοδα', noteProjectsClients: '{n} {js} · {clients} πελάτες',
        noteCommitmentsN: '{n} αναλήψεις',
        noteMarginOfRevenue: '{pct} των εσόδων',
        statNetWorkingCapital: 'Καθαρό κεφάλαιο κίνησης', noteReceivableLessPayable: 'Απαιτούμενα μείον πληρωτέου',
        marginByJ: 'Περιθώριο ανά {j}', marginByJSub: 'Δεσμευμένο κόστος ως ποσοστό των συμβατικών εσόδων. Ο,τι κάτω από 15% περιθώριο επισημαίνεται.',
        noJs: 'Κανένα {js}.',
        needsAttention: 'Χρειάζονται προσοχή',
        needsAttentionSub: '{n} {j} με περιθώριο ίσο ή κάτω από 15%.',
        allHealthySub: 'Κάθε {j} έχει περιθώριο άνω από 15%.',
        nothingFlagged: 'Δεν υπάρχει τίποτα προς επισήμανση.',
        colLeftToCommit: 'Υπόλοιπο για δέσμευση', reviewArrow: 'Επισκόπηση →',

        btnClose: 'Κλείσιμο',
        subProjectRecord: 'Εγγραφή {J}, οικονομική θέση και αναλήψεις.',
        factJCode: 'Κωδικός {J}', factClient: 'Πελάτης', factLocation: 'Τοποθεσία', factPeriod: 'Περίοδος', factDuration: 'Διάρκεια',
        factContractedInvoiced: 'Συμβατική — τιμολόγηση', factContractedCash: 'Συμβατική — μετρητά', factContractedRevenue: 'Συμβατικά έσοδα',
        secPosition: 'Θέση', statReceivable: 'Απαιτούμενα', noteInvoicedNotReceived: 'Τιμολογημένο, μη εισπραχθέν',
        statPayableShort: 'Πληρωτέο', noteBilledNotPaid2: 'Τιμολογημένο, μη πληρωμένο',
        secCommitments: 'Αναλήψεις', noPartnersAssigned: 'Δεν έχουν ανατεθεί συνεργάτες ακόμα.',
        openCommitmentsArrow: 'Άνοιγμα αναλήψεων →',

        subClientRecord: 'Εγγραφή πελάτη και θέση στο χαρτοφυλάκιο.',
        factAddress: 'Διεύθυνση', factPhone: 'Τηλέφωνο', factEmail: 'Email', factVat: 'ΑΦΜ', factTaxOffice: 'ΔΟΥ',
        secPortfolio: 'Χαρτοφυλάκιο', statReceived: 'Εισπράχθηκαν',
        noJsYet: 'Δεν υπάρχουν {js} ακόμα.', btnDetails: 'Λεπτομέρειες', openJsArrow: 'Άνοιγμα {Js} →',

        subPartnerRecord: 'Εγγραφή συνεργάτη και έκθεση στο χαρτοφυλάκιο.',
        secExposure: 'Έκθεση', factCategory: 'Κατηγορία',

        phName: 'Όνομα / Επωνυμία', phAddress: 'Διεύθυνση', phPhone: 'Τηλέφωνο', phEmail: 'Email',
        phVat: 'ΑΦΜ', phTaxOffice: 'ΔΟΥ — αρχίστε να πλήκτρετε…',
        titleEdit: 'Επεξεργασία {name}', titleNewClient: 'Νέος πελάτης',
        subUpdateClient: 'Ενημέρωση αυτής της καρτέλας πελάτη.', subNewClient: 'Καταχώριση πληρωνούσας παρτίδας με πλήρη στοιχεία επικοινωνίας και φορολογίας.',
        btnCancel: 'Άκυρο', btnSaveChanges: 'Αποθήκευση αλλαγών', btnSaveClient: 'Αποθήκευση πελάτη',

        titleNewPartner: 'Νέος συνεργάτης',
        subUpdatePartner: 'Ενημέρωση αυτής της καρτέλας συνεργάτη.', subNewPartner: 'Καταχώριση υπεργολάβου, προμηθευτή ή άλλου συνεργάτη.',
        lblCategory: 'Κατηγορία', catSubcontractor: 'Υπεργολάβος', catSupplier: 'Προμηθευτής', catOther: 'Άλλο',
        btnSavePartner: 'Αποθήκευση συνεργάτη',

        titleNewJ: 'Νέο {j}',
        subUpdateProject: 'Ενημέρωση αυτού {j}. Η διάρκεια υπολογίζεται από την περίοδο.',
        subNewProject: 'Κάθε {j} ανήκει σε έναν πελάτη. Η διάρκεια υπολογίζεται από την περίοδο.',
        phJTitle: 'Τίτλος {J}', lblClient: 'Πελάτης', optNewClient: '+ Δημιουργία νέου πελάτη…',
        newClientHead: 'Νέος πελάτης', btnUseExisting: 'Χρήση υπάρχοντος πελάτη',
        phLocation: 'Τοποθεσία — αρχίστε να πλήκτρετε…',
        lblPeriod: 'Περίοδος', subFirstMonth: 'Πρώτος μήνας', subLastMonth: 'Τελευταίος μήνας',
        lblContractedValue: 'Συμβατική αξία', subInvoiced: 'Τιμολόγηση', subCash: 'Μετρητά',
        btnSaveJ: 'Αποθήκευση {j}',
        alertNoClients: 'Δεν υπάρχουν πελάτες ακόμα — δημιουργήστε έναν εδώ.',
        phChooseMonth: 'Επιλέξτε μήνα', ariaChooseMonthYear: 'Επιλογή μήνα και έτους',
        ariaPrevYear: 'Προηγούμενο έτος', ariaNextYear: 'Επόμενο έτος', btnClear: 'Καθαρισμός',
        hintPickBoth: 'Επιλέξτε και τους δύο μήνες', hintOrder: 'Ο τελευταίος μήνας είναι πριν τον πρώτο',

        titleEditCode: 'Επεξεργασία {code}', titleAssignPartner: 'Ανάθεση συνεργάτη',
        subCommitmentEdit: 'Ανάληψη στο {title}. Το {j} στο οποίο ανήκει δεν μπορεί να αλλάξει.',
        subCommitmentNew: 'Δημιουργία ανάληψης στο {title}. Ένας συνεργάτης μπορεί να έχει περισσότερες στο ίδιο {j}.',
        confirmNoPartners: 'Δεν υπάρχουν συνεργάτες ακόμα. Δημιουργία ενός τώρα;',
        lblPartner: 'Συνεργάτης', optPartner: '{name} — {category}',
        lblType: 'Τύπος', typeSubcontract: 'Υπεργολαβή', typePurchaseOrder: 'Εντολή Αγοράς', typeOther: 'Άλλο',
        phAgreedValue: 'Συμφωνηθείσα αξία', phScope: 'Αντικείμενο — π.χ. Σκυρόδεμα, τμήματα Α–Γ',
        lblStartDate: 'Ημ/νία έναρξης',
        noteCommitmentEdit: 'Η αλλαγή της συμφωνηθείσας αξίας επανυπολογίζει το υπόλοιπο αυτής της ανάληψης, και το περιθώριο στο {j}.',
        noteCommitmentExisting: 'Αυτό το {j} έχει ήδη {n} {commitment}. Δημιουργείται πάντα νέα — οι υπάρχουσες δεν συγχωνεύονται ποτέ.',
        noteCommitmentFirst: 'Αυτή θα είναι η πρώτη ανάληψη στο {j}. Η καρτέλα συνεργάτη δημιουργείται ταυτόχρονα.',
        btnCreateCommitment: 'Δημιουργία ανάληψης',
        commitmentWord: 'ανάληψη', commitmentsWord: 'αναλήψεις',

        titleEditEntry: 'Επεξεργασία εγγραφής', titleNewClientEntry: 'Νέα εγγραφή καρτέλας πελάτη', titleNewPartnerEntry: 'Νέα εγγραφή καρτέλας συνεργάτη',
        subClientEntry: 'Χρέωση ό,τι τιμολογείτε στον πελάτη· πίστωση ό,τι σας πληρώνει.',
        subPartnerEntry: 'Πίστωση ό,τι σας τιμολογεί ο συνεργάτης· χρέωση ό,τι του πληρώνετε.',
        lblDate: 'Ημερομηνία', phDescription: 'Περιγραφή',
        phInvDebit: 'Χρέωση τιμολογίου', phInvCredit: 'Πίστωση τιμολογίου', phCashDebit: 'Χρέωση μετρητών', phCashCredit: 'Πίστωση μετρητών',
        noteEntryEdit: 'Κάθε υπόλοιπο που τροφοδοτείται από αυτήν την εγγραφή επανυπολογίζεται με τα νέα στοιχεία.',
        btnRecordEntry: 'Καταχώρηση εγγραφής',

        confirmDeleteNamed: 'Διαγραφή {name}; Δεν μπορεί να αναιρεθεί.',
        confirmDeleteProject: 'Διαγραφή {title};{also}\n\nΔεν μπορεί να αναιρεθεί.',
        alsoCommitments: '\n\nΟι {n} {commitment} του και κάθε εγγραφή καρτέλας που τις αφορά φεύγουν επίσης.',
        confirmDeleteCommitment: 'Διαγραφή ανάληψης {code};{also}\n\nΔεν μπορεί να αναιρεθεί.',
        alsoLedgerEntries: '\n\nΗ καρτέλα συνεργάτη και {n} {entry} φεύγουν μαζί του.',
        entryWord: 'εγγραφή', entriesWord: 'εγγραφές',
        confirmDeleteEntry: 'Διαγραφή αυτής της εγγραφής; Κάθε υπόλοιπο που τροφοδοτεί θα επανυπολογιστεί.',

        alertBadJson: 'Το αρχείο δεν είναι έγκυρο JSON. Εξάγετε πρώτα ένα χώρο εργασίας για να δείτε την αναμενόμενη μορφή.',
        confirmImport: 'Αντικατάσταση αυτού του χώρου εργασίας με τα περιεχόμενα αυτού του αρχείου; Ό,τι υπάρχει ήδη θα χαθεί.',
        confirmReset: 'Εκκαθάριση όλων των εγγραφών αυτού του χώρου εργασίας; Δεν μπορεί να αναιρεθεί.',
        confirmSample: 'Αντικατάσταση αυτού του χώρου εργασίας με δειγματικά δεδομένα; Ό,τι υπάρχει ήδη θα χαθεί.',
        alertClientNotReadBack: 'Ο πελάτης αποθηκεύτηκε αλλά δεν ήταν δυνατή η ανάκτησή του. Δοκιμάστε ξανά.',
        alertLedgerNotOpened: 'Δεν ήταν δυνατό να ανοίξει αυτή η καρτέλα. Δοκιμάστε ξανά.',

        bandNeg: 'Υπέρβαση', bandWarn: 'Οριακό', bandPos: 'Υγιές',

        errClientName: 'Ο πελάτης χρειάζεται όνομα.', errClientDup: 'Υπάρχει ήδη πελάτης με αυτό το όνομα.',
        errClientGone: 'Αυτός ο πελάτης δεν υπάρχει πλέον.',
        errClientInUse: 'Αυτός ο πελάτης έχει ακόμα {n} {j}. Αφαιρέστε ή επανατοποθετήστε τα πρώτα.',
        errPartnerName: 'Ο συνεργάτης χρειάζεται όνομα.', errPartnerDup: 'Υπάρχει ήδη συνεργάτης με αυτό το όνομα.',
        errPartnerGone: 'Αυτός ο συνεργάτης δεν υπάρχει πλέον.',
        errPartnerInUse: 'Αυτός ο συνεργάτης είναι εμπλεγμένος σε {n} {commitment}. Αφαιρέστε πρώτα αυτές.',
        errProjectTitle: 'Το {j} χρειάζεται τίτλο.', errPickClient: 'Επιλέξτε πελάτη, ή δημιουργήστε έναν.',
        errPeriodOrder: 'Ο τελευταίος μήνας είναι πριν τον πρώτο μήνα.',
        errProjectGone: 'Αυτό το {j} δεν υπάρχει πλέον.', errPickPartner: 'Επιλέξτε συνεργάτη.',
        errCommitmentGone: 'Αυτή η ανάληψη δεν υπάρχει πλέον.', errLedgerGone: 'Αυτή η καρτέλα δεν υπάρχει πλέον.',
        errEntryDate: 'Η εγγραφή χρειάζεται ημερομηνία.', errEntryGone: 'Αυτή η εγγραφή δεν υπάρχει πλέον.',

        titleBackup: 'Λήψη αντιγράφου ασφαλείας ολόκληρης της βάσης',
        roleAdmin: 'Διαχειριστής', roleEditor: 'Συντάκτης', roleReader: 'Μόνο ανάγνωση',
        readOnlyBanner: 'Πρόσβαση μόνο για ανάγνωση: βλέπετε τα πάντα, αλλά δεν μπορείτε να τα αλλάξετε.',
        signedInAs: 'Σύνδεση: {user}', buildLabel: 'Έκδοση {build}',
        btnFeedback: 'Σχόλια', titleFeedback: 'Αποστολή σχολίων',
        subFeedback: 'Ένα πρόβλημα, μια ιδέα ή μια ερώτηση. Φτάνει στον διαχειριστή μαζί με την οθόνη όπου βρίσκεστε.',
        phFeedback: 'Τι συνέβη, ή τι θα θέλατε να αλλάξει…',
        lblScreenshots: 'Στιγμιότυπα (έως {n}): επικόλληση με Ctrl+V ή επιλογή αρχείων',
        btnChooseFiles: 'Επιλογή αρχείων', btnRemove: 'Αφαίρεση', btnSend: 'Αποστολή',
        feedbackSent: 'Ευχαριστούμε. Τα σχόλιά σας στάλθηκαν (αριθμός {id}).',
        feedbackTooMany: 'Το πολύ {n} στιγμιότυπα.', feedbackNotImage: 'Επισυνάπτονται μόνο εικόνες, έως {mb} MB η καθεμία.',
        errNetwork: 'Ο διακομιστής δεν είναι διαθέσιμος. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά.',
        errSession: 'Η σύνδεσή σας έληξε. Η σελίδα θα φορτωθεί ξανά για να συνδεθείτε.'
      }
    }
  };

  /* Category and commitment-type are stored as fixed English keys — the
     data model's enum, independent of display language — so a workspace
     stays readable and filterable after a language switch. These map a
     stored key to its translated label; unrecognised or blank values pass
     through unchanged rather than showing a translation key. */
  const CATEGORY_KEYS = ['Subcontractor', 'Supplier', 'Other'];
  const TYPE_KEYS = ['Subcontract', 'Purchase Order', 'Other'];
  const CATEGORY_STRKEY = { Subcontractor: 'catSubcontractor', Supplier: 'catSupplier', Other: 'catOther' };
  const TYPE_STRKEY = { Subcontract: 'typeSubcontract', 'Purchase Order': 'typePurchaseOrder', Other: 'typeOther' };

  let lang = (() => { try { return localStorage.getItem('dioptra_lang'); } catch (e) { return null; } })();
  if (!DICT[lang]) lang = 'en';

  function setLang(l) {
    if (!DICT[l] || l === lang) return false;
    lang = l;
    try { localStorage.setItem('dioptra_lang', l); } catch (e) {}
    return true;
  }

  function t(key, vars) {
    let s = (DICT[lang].strings[key] ?? DICT.en.strings[key]) ?? key;
    if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]);
    return s;
  }

  return {
    get lang() { return lang; },
    setLang, t,
    terms: mode => DICT[lang].terms[mode] || DICT.en.terms[mode],
    months: () => DICT[lang].months.slice(),
    langs: () => Object.keys(DICT),

    /* stored-key ⇄ translated-label for the two fixed enums */
    categoryKeys: () => CATEGORY_KEYS.slice(),
    typeKeys: () => TYPE_KEYS.slice(),
    categoryLabel: v => v && CATEGORY_STRKEY[v] ? t(CATEGORY_STRKEY[v]) : (v || ''),
    typeLabel: v => v && TYPE_STRKEY[v] ? t(TYPE_STRKEY[v]) : (v || '')
  };
})();
