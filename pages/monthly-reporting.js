import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { authedFetch } from '../lib/firebaseClient';

const DASH = String.fromCharCode(8212);
const DOT = String.fromCharCode(183);
const ELLIPSIS = String.fromCharCode(8230);
const fmt = (n) => (typeof n === 'number' ? `$${Math.round(n).toLocaleString()}` : DASH);

const STRIPE_BY_MONTH = {
  '2026-08': { amount: 40, count: 4 },
  '2026-09': { amount: 156, count: 15 },
  '2026-10': { amount: 143, count: 12 },
  '2026-11': { amount: 163, count: 12 },
  '2026-12': { amount: 35, count: 3 },
};
const NAYAX_BY_MONTH = {
  '2026-07': { amount: 37, count: 4 },
  '2026-08': { amount: 112, count: 10 },
  '2026-09': { amount: 75, count: 6 },
  '2026-10': { amount: 85, count: 6 },
  '2026-11': { amount: 145, count: 12 },
  '2026-12': { amount: 100, count: 6 },
};

function buildMonthOptions() {
  const opts = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    opts.push({
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    });
  }
  return opts;
}

function monthLabel(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export default function MonthlyReporting() {
  const router = useRouter();
  const { session } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedMonths, setSelectedMonths] = useState([new Date().toISOString().slice(0, 7)]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(new Date().getFullYear());
  const [periodDatas, setPeriodDatas] = useState([]);
  const [unsigned, setUnsigned] = useState(0);
  const monthOptions = buildMonthOptions();

  function navigate(code) {
    if (code === 'admin-users') return router.push('/admin/users');
    if (code === 'admin-import') return router.push('/admin/import');
    if (code === 'loc') return router.push('/');
    if (code === 'tasks') return router.push('/tasks');
    if (code === 'financials') return router.push('/financials');
    if (code === 'risk') return router.push('/risk');
    if (code === 'mo') return router.push('/monthly');
    if (code === 'contracts') return router.push('/contracts');
  }

  async function load(months) {
    const keys = [...months].sort();
    if (!keys.length) return;
    setLoading(true);
    setError('');
    try {
      const results = await Promise.all(keys.map(async (k) => {
        const r = await authedFetch(`/api/monthly?month=${k}`);
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.error || !Array.isArray(d.locationTable)) {
          throw new Error(d.error || `Failed to load ${k}`);
        }
        return { key: k, data: d };
      }));
      setPeriodDatas(results);
      setLoading(false);
    } catch (e) {
      setError(e.message);
      setPeriodDatas([]);
      setLoading(false);
    }
  }

  useEffect(() => { if (session && selectedMonths.length) load(selectedMonths); }, [session, selectedMonths]); // eslint-disable-line
  useEffect(() => {
    if (!session) return;
    authedFetch('/api/projects').then((r) => r.json()).then((d) => {
      const list = d.projects || [];
      setUnsigned(list.filter((p) => (p.businessModel === 'Corporate Wellness' || p.businessModel === 'Revenue Sharing') && !p.signedContract).length);
    }).catch(() => {});
  }, [session]);
  useEffect(() => {
    if (!pickerOpen) return;
    const close = () => setPickerOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [pickerOpen]);

  function toggleMonth(value) {
    setSelectedMonths((prev) => {
      const next = prev.includes(value) ? prev.filter((m) => m !== value) : [...prev, value];
      return next.length ? next.sort() : prev;
    });
  }
  function selectRange(count) {
    const opts = monthOptions.slice(0, count).map((o) => o.value).sort();
    setSelectedMonths(opts);
    if (opts.length) setPickerYear(Number(opts[opts.length - 1].slice(0, 4)));
    setPickerOpen(false);
  }

  if (loading) return <Layout active="monthly-reporting" onNavigate={navigate}><p className="muted">Loading monthly reporting{ELLIPSIS}</p></Layout>;
  if (error) return <Layout active="monthly-reporting" onNavigate={navigate}><p className="form-error">{error}</p></Layout>;
  if (!periodDatas.length) return null;

  const latest = periodDatas[periodDatas.length - 1].data;
  const multi = selectedMonths.length > 1;
  const missing = periodDatas.filter(({ data: d }) => !(Number(d.totalExpenses) > 0) && !(d.expenseBreakdown || []).length);
  const incomplete = multi && missing.length > 0;

  const paymentsReceived = periodDatas.reduce((s, { data: d }) => s + (d.totalIncome ?? d.totalCashCollected ?? 0), 0);
  const totalExpenses = periodDatas.reduce((s, { data: d }) => s + (Number(d.totalExpenses) || 0), 0);
  const net = paymentsReceived - totalExpenses;
  const outstanding = (latest.outstandingPayments || []).reduce((s, r) => s + (Number(r.balanceOwed) || 0), 0);

  const cwExpected = periodDatas.reduce((s, { data: d }) => {
    const cw = (d.comparison || []).find((c) => c.model === 'Corporate Wellness') || {};
    return s + (Number(cw.income) || 0);
  }, 0);
  const cwReceived = periodDatas.reduce((s, { data: d }) => {
    const cw = (d.comparison || []).find((c) => c.model === 'Corporate Wellness') || {};
    return s + (Number(cw.cash) || 0);
  }, 0);

  const stripe = periodDatas.reduce((s, { key }) => s + ((STRIPE_BY_MONTH[key] || {}).amount || 0), 0);
  const nayax = periodDatas.reduce((s, { key }) => s + ((NAYAX_BY_MONTH[key] || {}).amount || 0), 0);

  const cwCmp = (latest.comparison || []).find((c) => c.model === 'Corporate Wellness') || {};
  const rsCmp = (latest.comparison || []).find((c) => c.model === 'Revenue Sharing') || {};
  const cwInstalls = Number(cwCmp.installs) || 0;
  const rsInstalls = Number(rsCmp.installs) || 0;
  const cwChairs = Number(cwCmp.chairs) || 0;
  const rsChairs = Number(rsCmp.chairs) || 0;

  const alerts = latest.needsAttention || [];
  const periodLabel = multi
    ? periodDatas.map(({ data: d }) => d.month).join(', ')
    : latest.month;
  const asOf = latest.asOfLabel || latest.month;
  const isCurrent = selectedMonths[selectedMonths.length - 1] === new Date().toISOString().slice(0, 7);

  return (
    <Layout active="monthly-reporting" onNavigate={navigate}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div>
          <h1 style={{ marginBottom: 4 }}>Monthly Reporting</h1>
          <p className="muted" style={{ margin: 0 }}>{periodLabel} {DOT} {isCurrent && !multi ? 'Month to date' : `As of ${asOf}`}</p>
        </div>
        <div style={{ position: 'relative' }}>
          <button type="button" onClick={(e) => { e.stopPropagation(); setPickerOpen((o) => !o); }} style={{
            background: 'var(--warm-white)', border: '1px solid var(--iron)', borderRadius: 6,
            padding: '6px 12px', fontSize: '0.85rem', cursor: 'pointer', minWidth: 160, textAlign: 'left',
          }}>
            {selectedMonths.length === 1 ? monthLabel(selectedMonths[0]) : `${selectedMonths.length} months`} ▾
          </button>
          {pickerOpen && (
            <div style={{
              position: 'absolute', right: 0, top: '100%', marginTop: 6, zIndex: 50,
              background: '#fff', border: '1px solid #e5e5e5', borderRadius: 12,
              boxShadow: '0 8px 24px rgba(0,0,0,0.12)', padding: 12, width: 240,
            }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <button type="button" onClick={() => setPickerYear((y) => y - 1)} style={{ background: 'none', border: '1px solid #ddd', borderRadius: 6, width: 28, height: 28, cursor: 'pointer' }}>‹</button>
                <span style={{ fontWeight: 500, fontSize: 14 }}>{pickerYear}</span>
                <button type="button" onClick={() => setPickerYear((y) => y + 1)} disabled={pickerYear >= new Date().getFullYear()} style={{ background: 'none', border: '1px solid #ddd', borderRadius: 6, width: 28, height: 28, cursor: 'pointer', opacity: pickerYear >= new Date().getFullYear() ? 0.4 : 1 }}>›</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((name, i) => {
                  const key = `${pickerYear}-${String(i + 1).padStart(2, '0')}`;
                  const allowed = monthOptions.some((o) => o.value === key);
                  const selected = selectedMonths.includes(key);
                  return (
                    <button key={key} type="button" disabled={!allowed} onClick={() => allowed && toggleMonth(key)} style={{
                      padding: '8px 0', fontSize: 13, borderRadius: 6, border: '1px solid #e5e5e5',
                      background: selected ? 'var(--ember)' : '#fff',
                      color: selected ? '#fff' : allowed ? 'var(--obsidian)' : '#bbb',
                      cursor: allowed ? 'pointer' : 'default',
                    }}>{name}</button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 8, borderTop: '1px solid #eee' }}>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button type="button" className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 6px' }} onClick={() => selectRange(1)}>Now</button>
                  <button type="button" className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 6px' }} onClick={() => selectRange(2)}>2</button>
                  <button type="button" className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 6px' }} onClick={() => selectRange(3)}>3</button>
                </div>
                <button type="button" onClick={() => setPickerOpen(false)} style={{ background: 'var(--ember)', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 16px', fontSize: 13, cursor: 'pointer' }}>OK</button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 12 }}>
        <Kpi label="Payments received" value={fmt(paymentsReceived)} sub={<a href="#channels">View by channel</a>} hint="Revenue Sharing net plus Corporate Wellness payments received." />
        <Kpi label="Expenses" value={incomplete ? 'Pending' : fmt(totalExpenses)} pending={incomplete} hint={incomplete ? 'One or more selected months are missing a Bench expense report.' : 'Company-wide expenses from Financials.'} />
        <Kpi label="Profit / Loss" value={incomplete ? 'Pending' : fmt(net)} pending={incomplete} negative={!incomplete && net < 0} hint={incomplete ? 'Cannot calculate while expenses are incomplete.' : 'Payments received minus expenses.'} />
        <Kpi label="Outstanding" value={fmt(outstanding)} negative={outstanding > 0} hint={`Unpaid Corporate Wellness fees as of ${asOf}.`} />
      </div>

      {missing.length > 0 && (
        <p style={{ background: '#FFF4ED', color: '#C24A10', padding: '10px 14px', borderRadius: 8, marginTop: 0, marginBottom: 16, fontSize: '0.85rem' }}>
          {missing.map(({ data: d }) => d.month).join(', ')} Bench report{missing.length > 1 ? 's' : ''} pending.
        </p>
      )}

      <div className="grid-2" style={{ marginBottom: 16 }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <h3 style={{ marginTop: 0 }}>Corporate Wellness collections</h3>
          <Row label="Expected this month" value={fmt(cwExpected)} />
          <Row label="Received this month" value={fmt(cwReceived)} />
          <Row label="Total outstanding" value={fmt(outstanding)} last />
        </div>
        <div className="card" id="channels" style={{ marginBottom: 0 }}>
          <h3 style={{ marginTop: 0 }}>Payments by channel</h3>
          <Row label="Corporate Wellness" value={fmt(cwReceived)} />
          <Row label="Nayax" value={fmt(nayax)} />
          <Row label="Stripe" value={fmt(stripe)} last />
        </div>
      </div>

      <div className="grid-2">
        <div className="card" style={{ marginBottom: 0 }}>
          <h3 style={{ marginTop: 0 }}>Deployments</h3>
          <p className="muted" style={{ marginTop: -6, fontSize: 12 }}>As of {asOf}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Business model</th><th>Installs</th><th>Active chairs</th></tr>
              </thead>
              <tbody>
                <tr style={{ background: '#FAF7F4' }}><td><strong>Total</strong></td><td><strong>{cwInstalls + rsInstalls}</strong></td><td><strong>{cwChairs + rsChairs}</strong></td></tr>
                <tr><td>Corporate Wellness</td><td>{cwInstalls}</td><td>{cwChairs}</td></tr>
                <tr><td>Revenue Sharing</td><td>{rsInstalls}</td><td>{rsChairs}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div className="card" style={{ marginBottom: 0 }}>
          <h3 style={{ marginTop: 0 }}>Needs attention</h3>
          {alerts.length === 0 && unsigned === 0 && <p className="muted">Nothing flagged for the latest selected month.</p>}
          {alerts.map((item) => (
            <div key={item.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--warm-white)' }}>
              <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>{item.title}</div>
              <div className="muted" style={{ fontSize: 13 }}>{item.action}</div>
            </div>
          ))}
          {unsigned > 0 && (
            <div style={{ padding: '8px 0' }}>
              <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>{unsigned} unsigned contract{unsigned === 1 ? '' : 's'}</div>
            </div>
          )}
          <a href="/contracts" style={{ color: 'var(--ember)', fontSize: '0.85rem' }}>View signed contracts</a>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16, display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: '0.85rem' }}>
        <a href="/monthly">Monthly comparison</a>
        <a href="/financials">Expense breakdown</a>
        <a href="/reporting">Revenue Sharing payouts</a>
        <a href="/reporting">Usage reporting</a>
      </div>
    </Layout>
  );
}

function Kpi({ label, value, sub, hint, pending, negative }) {
  return (
    <div className="card" style={{ marginBottom: 0 }} title={hint || ''}>
      <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>{label}</div>
      <div style={{ fontFamily: "'Lora', serif", fontSize: '1.5rem', color: pending ? 'var(--ash)' : negative ? 'var(--ember-muted)' : 'var(--obsidian)' }}>{value}</div>
      {sub ? <div style={{ marginTop: 4, fontSize: 12 }}>{sub}</div> : null}
    </div>
  );
}

function Row({ label, value, last }) {
  return (
    <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: last ? 0 : 6, paddingBottom: last ? 0 : 6, borderBottom: last ? 'none' : '1px solid #eee' }}>
      <span>{label}</span><span style={{ color: 'var(--obsidian)' }}>{value}</span>
    </div>
  );
}
