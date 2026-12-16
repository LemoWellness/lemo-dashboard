import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import Layout from '../components/Layout';
import AccountChrome from '../components/AccountChrome';
import AccountUsage from '../components/AccountUsage';
import AccountPayouts from '../components/AccountPayouts';
import AddExpenseModal from '../components/AddExpenseModal';
import AddIncomeModal from '../components/AddIncomeModal';
import CommunicationLogModal from '../components/CommunicationLogModal';
import AddPayoutModal from '../components/AddPayoutModal';
import { useAuth } from '../context/AuthContext';
import { authedFetch } from '../lib/firebaseClient';

const PIE_COLORS = ['#E85D20', '#0C0A09', '#706B66', '#2A1A10'];
const fmt = (n) => (typeof n === 'number' ? `$${Math.round(n).toLocaleString()}` : (n ?? '-'));
function formatPayingFor(row) {
  const keys = Array.isArray(row.periodMonths) && row.periodMonths.length
    ? row.periodMonths
    : String(row.periodMonth || '').split('+').map((s) => s.trim()).filter(Boolean);
  const list = keys.length ? keys : [String(row.date || '').slice(0, 7)].filter(Boolean);
  return list.map((k) => {
    const [y, m] = String(k).split('-').map(Number);
    if (!y || !m) return k;
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long' });
  }).join(' + ');
}

function monthLabelFromKey(key) {
  const [y, m] = String(key).split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

const EMPTY_FORM = {
  name: '', businessModel: 'Revenue Sharing', numberOfChairs: '', goLiveDate: '', monthlyFee: '',
  revenueSharePercent: '', streetAddress: '', city: '', state: '', zipCode: '',
  customerContactName: '', customerContactPhone: '', customerContactEmail: '',
  bdConsultantName: '', bdConsultantPhone: '', bdConsultantEmail: '',
  contact2Name: '', contact2Phone: '', contact2Email: '', editNotes: '', signedContract: false,
};

export default function Home() {
  const router = useRouter();
  const { session } = useAuth();
  const [tab, setTab] = useState('loc');
  const [projects, setProjects] = useState([]);
  const [allContracts, setAllContracts] = useState([]);
  const [selectedName, setSelectedName] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [income, setIncome] = useState([]);
  const [dailyMoney, setDailyMoney] = useState(null);
  const [notes, setNotes] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [owed, setOwed] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modelFilter, setModelFilter] = useState('All');
  const [stateFilter, setStateFilter] = useState('All');
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [editingAccount, setEditingAccount] = useState(false);
  const [accountForm, setAccountForm] = useState(EMPTY_FORM);
  const [accountError, setAccountError] = useState('');
  const [expForm, setExpForm] = useState({ date: '', category: '', item: '', description: '', source: '', quantity: 1, costPerUnit: '', notes: '' });
  const [incForm, setIncForm] = useState({ date: '', periodMonth: '', amount: '', notes: '' });
  const [noteForm, setNoteForm] = useState({ note: '', channel: 'Call', loggedBy: '' });
  const [payoutForm, setPayoutForm] = useState({ date: '', payee: '', amount: '', howPaid: '', notes: '' });
  const [formError, setFormError] = useState('');
  const [openSections, setOpenSections] = useState({ expenses: true, income: true, payouts: true, commlog: true });
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [viewingPayout, setViewingPayout] = useState(false);
  const [viewingExpense, setViewingExpense] = useState(false);
  const [viewingIncome, setViewingIncome] = useState(false);
  const [viewingNote, setViewingNote] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [selectedInvoiceMonths, setSelectedInvoiceMonths] = useState([]);

  function navigate(code) {
    if (code === 'admin-users') return router.push('/admin/users');
    if (code === 'admin-import') return router.push('/admin/import');
    if (code === 'tasks') return router.push('/tasks');
    if (code === 'daily') return router.push('/daily');
    if (code === 'usage') return router.push('/usage');
    if (code === 'mo') return router.push('/monthly');
    if (code === 'financials') return router.push('/financials');
    if (code === 'risk') return router.push('/risk');
    setTab(code);
  }

  function loadProjects() {
    authedFetch('/api/projects').then((r) => r.json()).then((data) => {
      setProjects(data.projects || []);
      setLoading(false);
    }).catch(() => setLoading(false));
    authedFetch('/api/contracts').then((r) => r.json()).then((d) => setAllContracts(d.contracts || [])).catch(() => {});
  }
  useEffect(() => { if (session) loadProjects(); }, [session]);
  const selected = useMemo(() => projects.find((p) => p.name === selectedName) || null, [projects, selectedName]);
  function loadDetail(name) {
    authedFetch(`/api/expenses?location=${encodeURIComponent(name)}`).then((r) => r.json()).then((d) => setExpenses(d.expenses || []));
    authedFetch(`/api/income?location=${encodeURIComponent(name)}`).then((r) => r.json()).then((d) => setIncome(d.income || []));
    authedFetch(`/api/communication-log?location=${encodeURIComponent(name)}`).then((r) => r.json()).then((d) => setNotes(d.notes || []));
    authedFetch(`/api/account-usage?location=${encodeURIComponent(name)}`).then((r) => r.json()).then((d) => setDailyMoney(d)).catch(() => setDailyMoney(null));
    authedFetch(`/api/payouts?location=${encodeURIComponent(name)}`).then((r) => r.json()).then((d) => setPayouts(d.payouts || [])).catch(() => setPayouts([]));
    authedFetch('/api/contracts').then((r) => r.json()).then((d) => setContracts((d.contracts || []).filter((c) => c.account === name))).catch(() => setContracts([]));
    const month = new Date().toISOString().slice(0, 7);
    authedFetch(`/api/monthly?month=${month}`).then((r) => r.json()).then((d) => {
      const row = (d.outstandingPayments || []).find((p) => p.location === name);
      setOwed(row ? Number(row.balanceOwed) || 0 : 0);
    }).catch(() => setOwed(null));
  }
  useEffect(() => { if (session && selectedName) loadDetail(selectedName); }, [session, selectedName]);
  useEffect(() => {
    const name = router.query.location;
    if (!projects.length || typeof name !== 'string' || !name) return;
    const hit = projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (hit) setSelectedName(hit.name);
  }, [router.query.location, projects]);

  const businessModels = useMemo(() => [...new Set(projects.map((p) => p.businessModel).filter(Boolean))], [projects]);
  const statesForModel = useMemo(() => {
    const pool = modelFilter === 'All' ? projects : projects.filter((p) => p.businessModel === modelFilter);
    return [...new Set(pool.map((p) => p.state).filter(Boolean))].sort();
  }, [projects, modelFilter]);
  useEffect(() => { if (stateFilter !== 'All' && !statesForModel.includes(stateFilter)) setStateFilter('All'); }, [statesForModel]);
  const filteredProjects = projects.filter((p) => (modelFilter === 'All' || p.businessModel === modelFilter) && (stateFilter === 'All' || p.state === stateFilter));

  const metrics = useMemo(() => {
    if (!selected) return null;
    const isRs = selected.businessModel === 'Revenue Sharing';
    const totalExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const dailyGross = Number(dailyMoney?.totals?.rsIncome) || 0;
    const dailyNet = Number(dailyMoney?.totals?.netIncome) || 0;
    const dailyRefunds = Number(dailyMoney?.totals?.refunds) || 0;
    const lemoPayout = isRs ? dailyNet * 0.7 : income.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const totalLemoIncome = isRs ? dailyGross : lemoPayout;
    const netProfitLoss = lemoPayout - totalExpenses;
    const roiProgress = totalExpenses > 0 ? Math.min(lemoPayout / totalExpenses, 1) : null;
    const currentMonthlyRevenue = selected.businessModel === 'Corporate Wellness'
      ? Number(selected.monthlyFee) || 0
      : Number(dailyMoney?.thisMonth?.net) || 0;
    const currentMonthlyGross = Number(dailyMoney?.thisMonth?.gross) || 0;
    const currentMonthlyRefunds = Number(dailyMoney?.thisMonth?.refunds) || 0;
    const sortedIncome = isRs
      ? Object.keys(dailyMoney?.months || {}).sort().map((key) => ({ date: `${key}-01`, amount: (dailyMoney.months[key].net || 0) * 0.7 }))
      : [...income].filter((i) => i.date).sort((a, b) => a.date.localeCompare(b.date));
    let cumulative = 0, breakEvenDate = null;
    for (const i of sortedIncome) {
      cumulative += Number(i.amount) || 0;
      if (cumulative >= totalExpenses && totalExpenses > 0) { breakEvenDate = i.date; break; }
    }
    let daysToBreakEven = '-';
    if (selected.goLiveDate) {
      const goLive = new Date(selected.goLiveDate);
      daysToBreakEven = breakEvenDate
        ? `${Math.round((new Date(breakEvenDate) - goLive) / 86400000)} days`
        : `${Math.round((new Date() - goLive) / 86400000)} days (Still Recovering)`;
    }
    const byCategory = {};
    expenses.forEach((e) => { if (e.category) byCategory[e.category] = (byCategory[e.category] || 0) + (Number(e.amount) || 0); });
    const catEntries = Object.entries(byCategory).map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
    const top3 = catEntries.slice(0, 3);
    const otherTotal = catEntries.slice(3).reduce((s, e) => s + e.total, 0);
    const expenseBreakdown = otherTotal > 0 ? [...top3, { category: 'Other', total: otherTotal }] : top3;
    const byMonth = {};
    income.forEach((i) => {
      if (!i.date) return;
      const key = String(i.date).slice(0, 7);
      if (!byMonth[key]) byMonth[key] = { key, total: 0, label: monthLabelFromKey(key) };
      byMonth[key].total += Number(i.amount) || 0;
    });
    return {
      totalExpenses, totalLemoIncome, lemoPayout, netProfitLoss, roiProgress, currentMonthlyRevenue, currentMonthlyGross, currentMonthlyRefunds, dailyGross, dailyNet, dailyRefunds,
      breakEvenDate: breakEvenDate || 'Not Reached', daysToBreakEven, expenseBreakdown,
      monthlyIncome: Object.values(byMonth).sort((a, b) => a.key.localeCompare(b.key)),
    };
  }, [selected, expenses, income, dailyMoney]);

  function openAddAccount() { setAccountForm(EMPTY_FORM); setEditingAccount(false); setAccountError(''); setShowAddAccount(true); }
  function openEditAccount() {
    setAccountForm({
      name: selected.name, businessModel: selected.businessModel || 'Revenue Sharing',
      numberOfChairs: selected.numberOfChairs ?? '', goLiveDate: selected.goLiveDate || '',
      monthlyFee: selected.monthlyFee ?? '', revenueSharePercent: selected.revenueSharePercent ?? '',
      streetAddress: selected.streetAddress || '', city: selected.city || '', state: selected.state || '', zipCode: selected.zipCode || '',
      customerContactName: selected.customerContactName || '', customerContactPhone: selected.customerContactPhone || '', customerContactEmail: selected.customerContactEmail || '',
      bdConsultantName: selected.bdConsultantName || '', bdConsultantPhone: selected.bdConsultantPhone || '', bdConsultantEmail: selected.bdConsultantEmail || '',
      contact2Name: selected.contact2Name || '', contact2Phone: selected.contact2Phone || '', contact2Email: selected.contact2Email || '', editNotes: selected.editNotes || '', signedContract: !!selected.signedContract,
    });
    setEditingAccount(true); setAccountError(''); setShowAddAccount(true);
  }
  async function submitAccount(e) {
    e.preventDefault(); setAccountError('');
    if (!accountForm.name.trim()) { setAccountError('Installation name is required.'); return; }
    const payload = editingAccount ? { ...accountForm, previousName: selectedName } : accountForm;
    const res = await authedFetch('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
    if (!res.ok) { setAccountError((await res.json()).error); return; }
    setShowAddAccount(false); loadProjects(); if (editingAccount) setSelectedName(accountForm.name);
  }
  async function submitExpense(e) {
    e.preventDefault(); setFormError('');
    if (viewingExpense) return;
    const method = expForm.id ? 'PUT' : 'POST';
    const res = await authedFetch('/api/expenses', { method, body: JSON.stringify({ location: selectedName, ...expForm }) });
    if (!res.ok) { setFormError((await res.json()).error); return; }
    setExpForm({ date: '', category: '', item: '', description: '', source: '', quantity: 1, costPerUnit: '', notes: '' });
    setViewingExpense(false); setShowExpenseModal(false); loadDetail(selectedName);
  }
  async function submitIncome(e) {
    e.preventDefault(); setFormError('');
    if (viewingIncome) return;
    const method = incForm.id ? 'PUT' : 'POST';
    const res = await authedFetch('/api/income', { method, body: JSON.stringify({ location: selectedName, ...incForm }) });
    if (!res.ok) { setFormError((await res.json()).error); return; }
    setIncForm({ date: '', periodMonth: '', amount: '', notes: '' });
    setViewingIncome(false); setShowIncomeModal(false); loadDetail(selectedName);
  }
  async function submitNote(e) {
    e.preventDefault(); setFormError('');
    if (viewingNote) return;
    const method = noteForm.id ? 'PUT' : 'POST';
    const res = await authedFetch('/api/communication-log', { method, body: JSON.stringify({ location: selectedName, ...noteForm }) });
    if (!res.ok) { setFormError((await res.json()).error); return; }
    setNoteForm({ note: '', channel: 'Call', loggedBy: '' });
    setViewingNote(false); setShowNoteModal(false); loadDetail(selectedName);
  }
  async function submitPayout(e) {
    e.preventDefault(); setFormError('');
    if (viewingPayout) return;
    const method = payoutForm.id ? 'PUT' : 'POST';
    const res = await authedFetch('/api/payouts', { method, body: JSON.stringify({ location: selectedName, ...payoutForm }) });
    if (!res.ok) { setFormError((await res.json()).error); return; }
    setPayoutForm({ date: '', payee: '', amount: '', howPaid: '', notes: '' });
    setViewingPayout(false); setShowPayoutModal(false); loadDetail(selectedName);
  }
  function openPayoutModal() {
    setPayoutForm({ date: new Date().toISOString().slice(0, 10), payee: '', amount: '', howPaid: '', notes: '' });
    setViewingPayout(false); setFormError(''); setShowPayoutModal(true);
  }
  function openPayoutRow(row) {
    setPayoutForm({
      id: row.id,
      date: row.date || '',
      payee: row.payee || '',
      amount: row.amount ?? '',
      howPaid: row.howPaid || '',
      notes: row.notes || '',
    });
    setViewingPayout(true); setFormError(''); setShowPayoutModal(true);
  }
  function openExpenseModal() { setExpForm({ date: new Date().toISOString().slice(0, 10), category: '', item: '', description: '', source: '', quantity: 1, costPerUnit: '', notes: '' }); setViewingExpense(false); setFormError(''); setShowExpenseModal(true); }
  function openIncomeModal() {
    const today = new Date().toISOString().slice(0, 10);
    setIncForm({ date: today, periodMonth: today.slice(0, 7), amount: '', notes: '' });
    setViewingIncome(false);
    setFormError('');
    setShowIncomeModal(true);
  }
  function openNoteModal() { setNoteForm({ date: new Date().toISOString().slice(0, 10), note: '', channel: 'Call', loggedBy: '' }); setViewingNote(false); setFormError(''); setShowNoteModal(true); }
  function openExpenseRow(row) {
    setExpForm({
      id: row.id,
      date: row.date || '',
      category: row.category || '',
      item: row.item || '',
      description: row.description || '',
      source: row.source || '',
      quantity: row.quantity ?? 1,
      costPerUnit: row.costPerUnit ?? '',
      notes: row.notes || '',
    });
    setViewingExpense(true); setFormError(''); setShowExpenseModal(true);
  }
  function openIncomeRow(row) {
    setIncForm({
      id: row.id,
      date: row.date || '',
      periodMonth: row.periodMonth || String(row.date || '').slice(0, 7),
      periodMonths: Array.isArray(row.periodMonths) && row.periodMonths.length ? row.periodMonths : String(row.periodMonth || row.date || '').split('+').map((s) => s.trim().slice(0, 7)).filter(Boolean),
      amount: row.amount ?? '',
      notes: row.notes || '',
    });
    setViewingIncome(true); setFormError(''); setShowIncomeModal(true);
  }
  function openNoteRow(row) {
    setNoteForm({
      id: row.id,
      date: row.date || '',
      note: row.note || '',
      channel: row.channel || 'Call',
      loggedBy: row.loggedBy || '',
    });
    setViewingNote(true); setFormError(''); setShowNoteModal(true);
  }
  async function downloadExpensePdf() {
    const { jsPDF } = await import('jspdf');
    const autoTable = (await import('jspdf-autotable')).default;
    const doc = new jsPDF({ orientation: 'portrait', format: 'letter' });
    doc.setFontSize(16); doc.text('LEMO Expense Report', 40, 40);
    doc.setFontSize(12); doc.text(selectedName, 40, 58);
    autoTable(doc, { startY: 84, margin: { left: 28, right: 28 }, tableWidth: 'auto', head: [['Date', 'Category', 'Item', 'Source', 'Description', 'Cost', 'Qty', 'Notes']], body: expenses.map((e) => [e.date || '', e.category || '', e.item || '', e.source || '', e.description || '', e.costPerUnit != null ? `$${Number(e.costPerUnit).toFixed(2)}` : '', e.quantity ?? '', e.notes || '']), headStyles: { fillColor: [12, 10, 9] }, styles: { fontSize: 7, overflow: 'linebreak', cellWidth: 'wrap' } });
    doc.save(`LEMO-Expenses-${selectedName}.pdf`);
  }

  function openInvoiceModal() {
    const available = Object.keys(dailyMoney?.months || {}).filter(k => /^\d{4}-\d{2}$/.test(k)).sort().reverse();
    setSelectedInvoiceMonths(available.slice(0, 2));
    setShowInvoiceModal(true);
  }

  function toggleInvoiceMonth(key) {
    setSelectedInvoiceMonths(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key].sort());
  }

  const invoiceRows = useMemo(() => {
    if (!dailyMoney?.months || !selectedInvoiceMonths.length) return [];
    return [...selectedInvoiceMonths].sort().map(key => {
      const net = Number(dailyMoney.months[key]?.net) || 0;
      const venue = Math.round(net * 0.2);
      return { key, label: monthLabelFromKey(key), net, venue };
    });
  }, [dailyMoney, selectedInvoiceMonths]);

  const invoiceTotal = invoiceRows.reduce((s, r) => s + r.venue, 0);

  function formatPeriod(keys) {
    if (!keys.length) return '';
    const sorted = [...keys].sort();
    const isConsecutive = sorted.every((k, i) => {
      if (i === 0) return true;
      const [py, pm] = sorted[i - 1].split('-').map(Number);
      const [cy, cm] = k.split('-').map(Number);
      return (cy * 12 + cm) === (py * 12 + pm + 1);
    });
    if (isConsecutive && sorted.length > 1) {
      const [fy, fm] = sorted[0].split('-').map(Number);
      const [ly, lm] = sorted[sorted.length - 1].split('-').map(Number);
      const first = new Date(fy, fm - 1, 1).toLocaleDateString('en-US', { month: 'long' });
      const last = new Date(ly, lm - 1, 1).toLocaleDateString('en-US', { month: 'long' });
      const year = ly;
      return `${first}–${last} ${year}`;
    }
    return sorted.map((k) => {
      const [y, m] = k.split('-').map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }).join(', ');
  }

  async function loadLogoDataUrl() {
    try {
      const res = await fetch('/lemo-logo.png');
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  async function generateInvoicePdf() {
    if (!invoiceRows.length) return;
    const { jsPDF } = await import('jspdf');
    const autoTable = (await import('jspdf-autotable')).default;
    const doc = new jsPDF({ orientation: 'portrait', format: 'letter', unit: 'pt' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 54; // 0.75 inch
    const usableW = pageW - margin * 2;

    // Business address
    const addressLines = [
      '5151 California Ave',
      'Irvine, CA 92617',
    ];

    let y = margin;

    // Header: company name + address left, logo right
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(12, 10, 9);
    doc.text('LEMO WELLNESS', margin, y + 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(80, 75, 70);
    let addrY = y + 28;
    addressLines.forEach((line) => {
      if (line) {
        doc.text(line, margin, addrY);
        addrY += 10;
      }
    });

    // Logo top right
    const logoData = await loadLogoDataUrl();
    if (logoData) {
      const logoH = 36;
      const logoW = logoH * (27665 / 27665); // will be adjusted; approximate from aspect
      // Better: use known aspect or let it scale. Logo is wide.
      const logoWAdj = 110;
      const logoHAdj = 36;
      doc.addImage(logoData, 'PNG', pageW - margin - logoWAdj, y, logoWAdj, logoHAdj);
    }

    // Thin orange line under full header
    const lineY = Math.max(addrY + 6, y + 48);
    doc.setDrawColor(232, 93, 32);
    doc.setLineWidth(1);
    doc.line(margin, lineY, pageW - margin, lineY);

    // Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(12, 10, 9);
    doc.text('Venue Payout Invoice', margin, lineY + 22);

    // Payable to / period — tighter
    let detailY = lineY + 42;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 75, 70);
    doc.text('Payable to', margin, detailY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(12, 10, 9);
    doc.text(selectedName || '', margin + 80, detailY);

    // Venue address from account info
    const venueAddr = [
      selected?.streetAddress,
      [selected?.city, selected?.state, selected?.zipCode].filter(Boolean).join(', '),
    ].filter(Boolean);
    if (venueAddr.length) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80, 75, 70);
      venueAddr.forEach((line, i) => {
        doc.text(line, margin + 80, detailY + 12 + i * 10);
      });
      detailY += venueAddr.length * 10;
    }

    detailY += 16;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 75, 70);
    doc.text('Payout period', margin, detailY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(12, 10, 9);
    const periodText = formatPeriod(selectedInvoiceMonths);
    const periodMaxW = usableW - 80;
    const periodLines = doc.splitTextToSize(periodText, periodMaxW);
    doc.text(periodLines, margin + 80, detailY);
    detailY += periodLines.length * 12 + 8;

    const money2 = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    autoTable(doc, {
      startY: detailY,
      margin: { left: margin, right: margin },
      tableWidth: usableW,
      head: [['Month', 'Net sales', 'Venue share (20%)']],
      body: invoiceRows.map(r => [r.label, money2(r.net), money2(r.venue)]),
      headStyles: {
        fillColor: [242, 237, 230],
        textColor: [12, 10, 9],
        fontStyle: 'bold',
        fontSize: 9,
        cellPadding: 5,
      },
      styles: { fontSize: 9, cellPadding: 5, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: usableW * 0.4 },
        1: { halign: 'right', cellWidth: usableW * 0.3 },
        2: { halign: 'right', cellWidth: usableW * 0.3 },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && (data.column.index === 1 || data.column.index === 2)) {
          data.cell.styles.halign = 'right';
        }
      },
    });

    const finalY = doc.lastAutoTable.finalY;
    // Compact lightly shaded total row directly below the table
    const totalH = 20;
    doc.setFillColor(248, 244, 238);
    doc.rect(margin, finalY, usableW, totalH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(12, 10, 9);
    doc.text('Total payable to venue', margin + 6, finalY + 13);
    doc.text(money2(invoiceTotal), pageW - margin - 6, finalY + 13, { align: 'right' });

    // Footnote
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(112, 107, 102);
    doc.text('Venue share is 20% of sales after refunds.', margin, finalY + totalH + 16);

    const slug = (selectedName || 'venue').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    doc.save(`LEMO-Venue-Payout-${slug}.pdf`);
  }

  const isAdmin = session?.role === 'Admin';
  return (
    <Layout active={tab} onNavigate={navigate}>
      {!selected ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <h1>Installations</h1>
            {isAdmin && <button className="btn" onClick={openAddAccount}>+ Add New Account</button>}
          </div>
          <div className="inline-form">
            <label>Business model<select value={modelFilter} onChange={(e) => setModelFilter(e.target.value)}><option value="All">All</option>{businessModels.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
            <label>State<select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}><option value="All">All</option>{statesForModel.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          </div>
          {loading && <p className="muted">Loading...</p>}
          {!loading && filteredProjects.length > 0 && (
            <div className="table-wrap"><table>
              <thead><tr><th>Name</th><th>Business Model</th><th>State</th><th>Total Income</th><th>Contract</th></tr></thead>
              <tbody>{filteredProjects.map((p) => {
                const file = allContracts.find((c) => c.account === p.name);
                return (<tr key={p.id} onClick={() => setSelectedName(p.name)} style={{ cursor: 'pointer' }}><td>{p.owes ? <span title="Past due" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: 'var(--ember-muted)', marginRight: 8, verticalAlign: 'middle' }} /> : null}{p.name}</td><td>{p.businessModel}</td><td>{p.state}</td><td>{typeof p.totalIncome === 'number' ? fmt(p.totalIncome) : ''}</td><td>{file ? <button type="button" onClick={async (e) => { e.stopPropagation(); const r = await authedFetch(file.url || `/api/contracts/${file.id}/file`); if (r.ok) { const blob = await r.blob(); window.open(URL.createObjectURL(blob), '_blank'); } }} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--ember)', fontSize: 13, cursor: 'pointer' }}>View</button> : ''}</td></tr>);
              })}</tbody>
            </table></div>
          )}
        </>
      ) : (
        <div>
          <AccountChrome selected={selected} isAdmin={isAdmin} contracts={contracts} onContractsChange={() => { if (selectedName) authedFetch('/api/contracts').then((r) => r.json()).then((d) => setContracts((d.contracts || []).filter((c) => c.account === selectedName))); }} onBack={() => setSelectedName(null)} onEdit={openEditAccount} onNote={openNoteModal} onIncome={openIncomeModal} onExpense={openExpenseModal} />
          {metrics && (<><div className="grid-4">{selected.businessModel === 'Revenue Sharing' ? (<><Kpi label="Gross Revenue" value={fmt(metrics.dailyGross)} hint="All-time Total Amount from Daily Raw Data, before refunds." /><Kpi label="Refunds" value={fmt(metrics.dailyRefunds)} hint="All-time refunds from Daily Raw Data." /><Kpi label="Net Income" value={fmt(metrics.dailyNet)} hint="All-time net after refunds from Daily Raw Data." /></>) : (<><Kpi label="Monthly Fee" value={fmt(metrics.currentMonthlyRevenue)} /><Kpi label="Total Income" value={fmt(metrics.totalLemoIncome)} /><Kpi label="Owed" value={fmt(owed)} negative={owed > 0} hint="Unpaid Corporate Wellness fees as of this month." /></>)}<Kpi label="Total expenses" value={fmt(metrics.totalExpenses)} /><Kpi label="Net profit / loss" value={fmt(metrics.netProfitLoss)} negative={metrics.netProfitLoss < 0} hint={selected.businessModel === 'Revenue Sharing' ? "LEMO's 70% of all-time net minus this account's expenses." : ''} /></div>
          <div className="grid-3">
            <div className="card" title={selected.businessModel === 'Revenue Sharing' ? "ROI uses LEMO's 70% share of net session income versus this account's expenses. Not gross. Not venue/BD share." : ''}><h3 style={{ marginTop: 0 }}>ROI progress{selected.businessModel === 'Revenue Sharing' ? <Hint text="ROI uses LEMO's 70% share of net session income versus this account's expenses. Not gross. Not venue/BD share." /> : null}</h3>
              <div style={{ background: 'var(--warm-white)', border: '1px solid var(--iron)', borderRadius: 99, height: 10, overflow: 'hidden', marginBottom: 10 }}><div style={{ background: 'var(--ember)', height: '100%', width: `${(metrics.roiProgress || 0) * 100}%` }} /></div>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                {metrics.roiProgress != null
                  ? `${(metrics.roiProgress * 100).toFixed(1)}% recovered (${fmt(selected.businessModel === 'Revenue Sharing' ? metrics.lemoPayout : metrics.totalLemoIncome)} of ${fmt(metrics.totalExpenses)})`
                  : 'Add expenses to track recovery'}
                {' '}{String.fromCharCode(0x00b7)}{' '}
                {metrics.breakEvenDate === 'Not Reached' ? `Not reached ${String.fromCharCode(0x00b7)} ${metrics.daysToBreakEven}` : `Reached ${metrics.breakEvenDate}`}
              </div>
              <div style={{ fontWeight: 500, marginTop: 16 }}>{selected.businessModel}</div>
            </div>
            <div className="card"><h3 style={{ marginTop: 0 }}>Expense categories (all-time)</h3>{metrics.expenseBreakdown.length > 0 ? (<ResponsiveContainer width="100%" height={200}><PieChart><Pie data={metrics.expenseBreakdown} dataKey="total" nameKey="category" outerRadius="75%" label={(e) => e.category}>{metrics.expenseBreakdown.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}</Pie><Tooltip formatter={(v) => fmt(v)} /></PieChart></ResponsiveContainer>) : <p className="muted">No expenses yet.</p>}</div>
            {selected.businessModel !== 'Revenue Sharing' && (<div className="card"><h3 style={{ marginTop: 0 }}>Monthly income</h3>{metrics.monthlyIncome.length > 0 ? (<ResponsiveContainer width="100%" height={220}><BarChart data={metrics.monthlyIncome}><XAxis dataKey="label" tick={{ fontSize: 10 }} /><YAxis tick={{ fontSize: 10 }} /><Tooltip formatter={(v) => fmt(v)} /><Bar dataKey="total" fill="#E85D20" /></BarChart></ResponsiveContainer>) : <p className="muted">No income yet.</p>}</div>)}
          </div></>)}
          {selected.businessModel === 'Revenue Sharing' && <AccountPayouts income={income} expenses={expenses} payouts={payouts} dailyMonths={dailyMoney?.months} onGenerateInvoice={isAdmin ? openInvoiceModal : null} />}
          {dailyMoney?.hasData && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Usage</h3>
              <p className="muted" style={{ marginTop: 0 }}>Same Daily Raw Data as Reporting, for this account only.</p>
              <div className="table-wrap"><table>
                <thead><tr><th>Month</th><th>Usage</th><th>Avg / chair</th><th>Net</th></tr></thead>
                <tbody>
                  {Object.keys(dailyMoney.months || {}).sort().reverse().slice(0, 6).map((key) => {
                    const row = dailyMoney.months[key];
                    const chairs = Number(selected.numberOfChairs) || 0;
                    return <tr key={key}><td>{key}</td><td>{row.usage || 0}</td><td>{chairs ? Math.round((row.usage || 0) / chairs) : '-'}</td><td>{fmt(row.net)}</td></tr>;
                  })}
                </tbody>
              </table></div>
            </div>
          )}
          {false && <AccountUsage venue={selected.name} businessModel={selected.businessModel} />}
          <Collapsible title="Expenses" open={openSections.expenses} onToggle={() => setOpenSections({ ...openSections, expenses: !openSections.expenses })} actions={isAdmin && (<><button className="btn btn-ghost" onClick={(e) => { e.stopPropagation(); downloadExpensePdf(); }}>Download PDF</button><button className="btn" onClick={(e) => { e.stopPropagation(); openExpenseModal(); }}>+ Add Expense</button></>)}>
            <div className="table-wrap"><table><thead><tr><th>Date</th><th>Category</th><th>Item</th><th>Amount</th></tr></thead><tbody>{expenses.slice(0, 10).map((e) => (<tr key={e.id} onClick={() => openExpenseRow(e)} style={{ cursor: 'pointer' }}><td>{e.date}</td><td>{e.category}</td><td>{e.item}</td><td>{fmt(e.amount)}</td></tr>))}{expenses.length === 0 && <tr><td colSpan={4} className="muted">No expenses recorded.</td></tr>}</tbody></table></div>
          </Collapsible>
          <Collapsible title="Income" open={openSections.income} onToggle={() => setOpenSections({ ...openSections, income: !openSections.income })} actions={isAdmin && selected.businessModel === 'Corporate Wellness' && (<button className="btn" onClick={(e) => { e.stopPropagation(); openIncomeModal(); }}>+ Add Income</button>)}>
            <div className="table-wrap"><table>{selected.businessModel === 'Revenue Sharing' ? (<><thead><tr><th>Month</th><th>Gross</th><th>Refunds</th><th>Net</th><th>Source</th></tr></thead><tbody>{Object.keys((dailyMoney && dailyMoney.months) || {}).sort().reverse().map((key) => { const m = dailyMoney.months[key]; return (<tr key={key}><td>{key}</td><td>{fmt(m.gross)}</td><td>{fmt(m.refunds)}</td><td>{fmt(m.net)}</td><td>Synced from Daily Raw Data</td></tr>); })}{!(dailyMoney && dailyMoney.months && Object.keys(dailyMoney.months).length) && <tr><td colSpan={5} className="muted">No Daily Raw Data for this account.</td></tr>}</tbody></>) : (<><thead><tr><th>Date received</th><th>Paying for</th><th>Amount</th><th>Notes</th></tr></thead><tbody>{income.slice(0, 10).map((i) => (<tr key={i.id} onClick={() => openIncomeRow(i)} style={{ cursor: 'pointer' }}><td>{i.date}</td><td>{formatPayingFor(i)}</td><td>{fmt(i.amount)}</td><td>{i.notes}</td></tr>))}{income.length === 0 && <tr><td colSpan={4} className="muted">No income recorded.</td></tr>}</tbody></>)}</table></div>
          </Collapsible>
          {selected.businessModel === 'Revenue Sharing' && (
            <Collapsible title="Venue & BD Payments" open={openSections.payouts} onToggle={() => setOpenSections({ ...openSections, payouts: !openSections.payouts })} actions={isAdmin && (<button className="btn" onClick={(e) => { e.stopPropagation(); openPayoutModal(); }}>+ Add Payment</button>)}>
              <div className="table-wrap"><table>
                <thead><tr><th>Date</th><th>Payee</th><th>Amount</th><th>How Paid</th></tr></thead>
                <tbody>
                  {payouts.slice(0, 20).map((p) => (
                    <tr key={p.id} onClick={() => openPayoutRow(p)} style={{ cursor: 'pointer' }}>
                      <td>{p.date}</td>
                      <td>{p.payee === 'Venue' ? 'Venue' : 'BD Consultant'}</td>
                      <td>{fmt(p.amount)}</td>
                      <td>{p.howPaid || '-'}</td>
                    </tr>
                  ))}
                  {payouts.length === 0 && <tr><td colSpan={4} className="muted">No venue or BD payments recorded.</td></tr>}
                </tbody>
              </table></div>
            </Collapsible>
          )}
          <Collapsible title="Communication Log" open={openSections.commlog} onToggle={() => setOpenSections({ ...openSections, commlog: !openSections.commlog })} actions={<button className="btn btn-ghost" onClick={(e) => { e.stopPropagation(); openNoteModal(); }}>+ Communication Log</button>}>
            {notes.map((n) => (<p key={n.id} onClick={() => openNoteRow(n)} style={{ cursor: 'pointer' }}><strong>{n.date}</strong> ({n.channel}) - {n.note} <span className="muted">- {n.loggedBy}</span></p>))}{notes.length === 0 && <p className="muted">No notes logged yet.</p>}
          </Collapsible>
        </div>
      )}
      {showAddAccount && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(12,10,9,0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 100, padding: '24px 12px', overflowY: 'auto' }}>
          <form className="card" onSubmit={submitAccount} style={{ background: 'var(--warm-white)', width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', margin: 'auto' }}>
            <h3 style={{ marginTop: 0 }}>{editingAccount ? 'Edit Company' : 'Add New Account'}</h3>
            {accountError && <p className="form-error">{accountError}</p>}
            <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ash)', margin: '12px 0 8px' }}>Account Information</div>
            <div className="form-grid-2">
              <label>Name<input value={accountForm.name} onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })} required />{editingAccount && <span className="muted" style={{ display: 'block', fontSize: '0.72rem', marginTop: 4 }}>Use the Venue Name from Daily Raw Data, exactly.</span>}</label>
              <label>Business Model<select value={accountForm.businessModel} onChange={(e) => setAccountForm({ ...accountForm, businessModel: e.target.value })}><option>Revenue Sharing</option><option>Corporate Wellness</option></select></label>
              <label>Number of Chairs<input type="number" value={accountForm.numberOfChairs} onChange={(e) => setAccountForm({ ...accountForm, numberOfChairs: e.target.value })} /></label>
              <label>Go-Live Date<input type="date" value={accountForm.goLiveDate} onChange={(e) => setAccountForm({ ...accountForm, goLiveDate: e.target.value })} /></label>
              {accountForm.businessModel === 'Corporate Wellness'
                ? <label>Monthly Fee<input type="number" value={accountForm.monthlyFee} onChange={(e) => setAccountForm({ ...accountForm, monthlyFee: e.target.value })} /></label>
                : <label>LEMO Revenue Share %<input type="number" value={accountForm.revenueSharePercent} onChange={(e) => setAccountForm({ ...accountForm, revenueSharePercent: e.target.value })} /></label>}
            </div>
            <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ash)', margin: '16px 0 8px' }}>Venue Address</div>
            <div className="form-grid-2">
              <label>Street<input value={accountForm.streetAddress} onChange={(e) => setAccountForm({ ...accountForm, streetAddress: e.target.value })} /></label>
              <label>City<input value={accountForm.city} onChange={(e) => setAccountForm({ ...accountForm, city: e.target.value })} /></label>
              <label>State<input value={accountForm.state} onChange={(e) => setAccountForm({ ...accountForm, state: e.target.value })} /></label>
              <label>ZIP<input value={accountForm.zipCode} onChange={(e) => setAccountForm({ ...accountForm, zipCode: e.target.value })} /></label>
            </div>
            <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ash)', margin: '16px 0 8px' }}>Primary Venue Contact</div>
            <div className="form-grid-2">
              <label>Name<input value={accountForm.customerContactName} onChange={(e) => setAccountForm({ ...accountForm, customerContactName: e.target.value })} /></label>
              <label>Phone<input value={accountForm.customerContactPhone} onChange={(e) => setAccountForm({ ...accountForm, customerContactPhone: e.target.value })} /></label>
              <label>Email<input type="email" value={accountForm.customerContactEmail} onChange={(e) => setAccountForm({ ...accountForm, customerContactEmail: e.target.value })} /></label>
            </div>
            <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ash)', margin: '16px 0 8px' }}>Secondary Venue Contact (Optional)</div>
            <div className="form-grid-2">
              <label>Name<input value={accountForm.contact2Name} onChange={(e) => setAccountForm({ ...accountForm, contact2Name: e.target.value })} /></label>
              <label>Phone<input value={accountForm.contact2Phone} onChange={(e) => setAccountForm({ ...accountForm, contact2Phone: e.target.value })} /></label>
              <label>Email<input type="email" value={accountForm.contact2Email} onChange={(e) => setAccountForm({ ...accountForm, contact2Email: e.target.value })} /></label>
            </div>
            <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ash)', margin: '16px 0 8px' }}>BD Consultant</div>
            <div className="form-grid-2">
              <label>Name<input value={accountForm.bdConsultantName} onChange={(e) => setAccountForm({ ...accountForm, bdConsultantName: e.target.value })} /></label>
              <label>Phone<input value={accountForm.bdConsultantPhone} onChange={(e) => setAccountForm({ ...accountForm, bdConsultantPhone: e.target.value })} /></label>
              <label>Email<input type="email" value={accountForm.bdConsultantEmail} onChange={(e) => setAccountForm({ ...accountForm, bdConsultantEmail: e.target.value })} /></label>
            </div>
            <label className="stack-field">Edit Notes
              <textarea value={accountForm.editNotes} onChange={(e) => setAccountForm({ ...accountForm, editNotes: e.target.value })} rows={3} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0' }}>
              <input type="checkbox" checked={accountForm.signedContract} onChange={(e) => setAccountForm({ ...accountForm, signedContract: e.target.checked })} />
              Signed Contract
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowAddAccount(false)}>Cancel</button>
              <button type="submit" className="btn">{editingAccount ? 'Save Company' : 'Save Account'}</button>
            </div>
          </form>
        </div>
      )}
      {showExpenseModal && <AddExpenseModal venue={selectedName} form={expForm} error={formError} readOnly={viewingExpense} canEdit={isAdmin} onEdit={() => setViewingExpense(false)} onChange={setExpForm} onClose={() => { setShowExpenseModal(false); setViewingExpense(false); }} onSubmit={submitExpense} />}
      {showIncomeModal && <AddIncomeModal venue={selectedName} monthlyFee={Number(selected?.monthlyFee) || 0} form={incForm} error={formError} readOnly={viewingIncome} canEdit={isAdmin} onEdit={() => setViewingIncome(false)} onChange={setIncForm} onClose={() => { setShowIncomeModal(false); setViewingIncome(false); }} onSubmit={submitIncome} />}
      {showNoteModal && <CommunicationLogModal venue={selectedName} form={noteForm} error={formError} readOnly={viewingNote} canEdit={!!session} onEdit={() => setViewingNote(false)} onChange={setNoteForm} onClose={() => { setShowNoteModal(false); setViewingNote(false); }} onSubmit={submitNote} />}
      {showPayoutModal && <AddPayoutModal venue={selectedName} form={payoutForm} error={formError} readOnly={viewingPayout} canEdit={isAdmin} onEdit={() => setViewingPayout(false)} onChange={setPayoutForm} onClose={() => { setShowPayoutModal(false); setViewingPayout(false); }} onSubmit={submitPayout} />}
      {showInvoiceModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(12,10,9,0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', zIndex: 100, padding: '24px 12px', overflowY: 'auto' }}>
          <div className="card" style={{ background: 'var(--warm-white)', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', margin: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>Generate payout invoice</h3>
              <button type="button" className="btn btn-ghost" onClick={() => setShowInvoiceModal(false)} style={{ padding: '4px 10px' }}>×</button>
            </div>
            <p style={{ margin: '0 0 12px', fontWeight: 500 }}>{selectedName}</p>
            <div style={{ height: 2, background: 'var(--ember)', margin: '8px 0 16px' }} />
            <h4 style={{ margin: '0 0 12px' }}>Select months</h4>
            {Object.keys(dailyMoney?.months || {}).filter(k => /^\d{4}-\d{2}$/.test(k)).sort().reverse().map(key => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={selectedInvoiceMonths.includes(key)} onChange={() => toggleInvoiceMonth(key)} style={{ accentColor: 'var(--ember)', width: 18, height: 18 }} />
                <span>{monthLabelFromKey(key)}</span>
              </label>
            ))}
            {!Object.keys(dailyMoney?.months || {}).length && <p className="muted">No monthly data available.</p>}
            <p className="muted" style={{ fontSize: '0.75rem', margin: '12px 0 8px' }}>Illustrative amounts</p>
            {invoiceRows.length > 0 ? (
              <div className="table-wrap">
                <table style={{ width: '100%', fontSize: '0.85rem' }}>
                  <thead><tr style={{ background: '#f5f5f5' }}><th style={{ textAlign: 'left', padding: '6px 8px' }}>Month</th><th style={{ textAlign: 'right', padding: '6px 8px' }}>Net sales</th><th style={{ textAlign: 'right', padding: '6px 8px' }}>Venue share (20%)</th></tr></thead>
                  <tbody>
                    {invoiceRows.map(r => (
                      <tr key={r.key}><td style={{ padding: '6px 8px' }}>{r.label}</td><td style={{ textAlign: 'right', padding: '6px 8px' }}>${r.net.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td style={{ textAlign: 'right', padding: '6px 8px' }}>${r.venue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="muted">Select one or more months.</p>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '16px 0', paddingTop: 12, borderTop: '1px solid var(--iron)' }}>
              <strong>Total venue payout</strong>
              <strong style={{ fontSize: '1.2rem' }}>${invoiceTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowInvoiceModal(false)}>Cancel</button>
              <button type="button" className="btn" onClick={generateInvoicePdf} disabled={!invoiceRows.length}>Generate PDF</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
function Hint({ text }) {
  if (!text) return null;
  return (
    <span title={text} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 14, height: 14, marginLeft: 6, borderRadius: '50%',
      border: '1px solid var(--iron)', fontSize: 10, color: 'var(--ash)', cursor: 'help', verticalAlign: 'middle',
    }}>?</span>
  );
}
function Kpi({ label, value, negative, hint }) {
  return (<div className="card kpi-card" style={{ marginBottom: 0 }} title={hint || ''}><div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', marginBottom: 8 }}>{label}{hint ? <Hint text={hint} /> : null}</div><div style={{ fontFamily: "'Lora', serif", fontSize: '1.5rem', color: negative ? 'var(--ember-muted)' : 'var(--obsidian)' }}>{value}</div></div>);
}
function Collapsible({ title, open, onToggle, actions, children }) {
  return (<div className="card"><div onClick={onToggle} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: open ? 14 : 0 }}><h3 style={{ margin: 0 }}>{title}</h3><div style={{ display: 'flex', gap: 8 }}>{actions}</div></div>{open && children}</div>);
}
