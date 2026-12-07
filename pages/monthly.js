import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { authedFetch } from '../lib/firebaseClient';

const DASH = String.fromCharCode(8212);
const DOT = String.fromCharCode(183);
const ELLIPSIS = String.fromCharCode(8230);
const fmt = (n) => (typeof n === 'number' ? `$${Math.round(n).toLocaleString()}` : DASH);
const PIE_COLORS = ['#E85D20', '#0C0A09', '#706B66', '#2A1A10'];
const RS_VENUE = 0.2;
const RS_BD = 0.1;
const NET_HINT = 'Net income after refunds';

// Temporary monthly totals from the Stripe unified payments export (amounts over $150 excluded — those are Corporate Wellness invoices) and Nayax Sales Analysis.
// Replace with live collections once uploads / webhooks are in place.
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

// Round venue and BD normally; LEMO is the remainder so the three lines equal net.
function rsSplit(net) {
  const total = Math.round(Number(net) || 0);
  const venue = Math.round(total * RS_VENUE);
  const bd = Math.round(total * RS_BD);
  return { total, lemo: total - venue - bd, venue, bd };
}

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

function Hint({ text }) {
  return (
    <span title={text} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 14, height: 14, marginLeft: 6, borderRadius: '50%',
      border: '1px solid var(--iron)', fontSize: 10, color: 'var(--ash)', cursor: 'help', verticalAlign: 'middle',
    }}>?</span>
  );
}

function Row({ label, value, last, title }) {
  return (
    <div className="muted" title={title} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: last ? 0 : 6 }}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}

export default function Monthly() {
  const router = useRouter();
  const { session } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modelFilter, setModelFilter] = useState('All');
  const [selectedMonths, setSelectedMonths] = useState([new Date().toISOString().slice(0, 7)]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(new Date().getFullYear());
  const [periodDatas, setPeriodDatas] = useState([]);
  const [unsigned, setUnsigned] = useState({ cw: 0, rs: 0 });
  const [owedOpen, setOwedOpen] = useState(false);
  const monthOptions = buildMonthOptions();

  function navigate(code) {
    if (code === 'admin-users') return router.push('/admin/users');
    if (code === 'admin-import') return router.push('/admin/import');
    if (code === 'loc') return router.push('/');
    if (code === 'tasks') return router.push('/tasks');
    if (code === 'daily') return router.push('/daily');
    if (code === 'usage') return router.push('/usage');
    if (code === 'financials') return router.push('/financials');
    if (code === 'risk') return router.push('/risk');
  }

  function monthLabel(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }
  async function load(months) {
    const keys = [...months].sort();
    if (!keys.length) return;
    setLoading(true); setError('');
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
      setData(results[results.length - 1].data); // latest selected month as primary
      setLoading(false);
    } catch (e) {
      setError(e.message);
      setData(null);
      setPeriodDatas([]);
      setLoading(false);
    }
  }
  useEffect(() => { if (session && selectedMonths.length) load(selectedMonths); }, [session, selectedMonths]); // eslint-disable-line
  useEffect(() => {
    if (!session) return;
    authedFetch('/api/projects').then((r) => r.json()).then((d) => {
      const list = d.projects || [];
      const count = (model) => list.filter((p) => p.businessModel === model && !p.signedContract).length;
      setUnsigned({ cw: count('Corporate Wellness'), rs: count('Revenue Sharing') });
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
      return next.length ? next.sort() : prev; // keep at least one
    });
  }
  function selectRange(count) {
    const opts = monthOptions.slice(0, count).map((o) => o.value).sort();
    setSelectedMonths(opts);
    if (opts.length) setPickerYear(Number(opts[opts.length - 1].slice(0, 4)));
    setPickerOpen(false);
  }

  if (loading) return <Layout active="mo" onNavigate={navigate}><p className="muted">Loading monthly overview{ELLIPSIS}</p></Layout>;
  if (error) return <Layout active="mo" onNavigate={navigate}><p className="form-error">{error}</p></Layout>;
  if (!data) return null;

  const totalIncome = selectedMonths.length === 1
    ? (data.totalIncome ?? data.totalCashCollected ?? 0)
    : periodDatas.reduce((s, { data: d }) => s + (d.totalIncome ?? d.totalCashCollected ?? 0), 0);
  const totalExpenses = selectedMonths.length === 1
    ? (Number(data.totalExpenses) || 0)
    : periodDatas.reduce((s, { data: d }) => s + (Number(d.totalExpenses) || 0), 0);
  const totalRefunds = selectedMonths.length === 1
    ? (Number(data.totalRefunds) || 0)
    : periodDatas.reduce((s, { data: d }) => s + (Number(d.totalRefunds) || 0), 0);
  const net = totalIncome - totalExpenses;
  const HIDDEN_FROM_LOCATION_TABLE = new Set(['lemo wellness', 'lemo inc office1', 'lemo inc office2']);
  const filteredLocations = (data.locationTable || []).filter((l) => {
    const name = String(l.location || '').trim().toLowerCase();
    if (HIDDEN_FROM_LOCATION_TABLE.has(name)) return false;
    return modelFilter === 'All' || l.model === modelFilter;
  });
  const comparison = data.comparison || [];
  const breakdown = data.expenseBreakdown || [];
  const outstanding = data.outstandingPayments || [];
  const totalOwed = outstanding.reduce((s, r) => s + (Number(r.balanceOwed) || 0), 0);
  const alerts = data.needsAttention || [];
  const cmp = data.monthComparison || { current: {}, previous: {} };
  const rsChairsFromTable = (data.locationTable || [])
    .filter((l) => l.model === 'Revenue Sharing' && l.commercial !== false)
    .reduce((s, l) => s + (Number(l.chairs) || 0), 0);
  const hasIncompleteExpenses = selectedMonths.length > 1 && periodDatas.some(({ data: d }) => !(Number(d.totalExpenses) > 0) && !(d.expenseBreakdown || []).length);
  const stripe = selectedMonths.length === 1
    ? (STRIPE_BY_MONTH[selectedMonths[0]] || { amount: 0, count: 0 })
    : periodDatas.reduce((s, { key }) => {
        const m = STRIPE_BY_MONTH[key] || { amount: 0, count: 0 };
        return { amount: s.amount + m.amount, count: s.count + m.count };
      }, { amount: 0, count: 0 });
  const nayax = selectedMonths.length === 1
    ? (NAYAX_BY_MONTH[selectedMonths[0]] || { amount: 0, count: 0 })
    : periodDatas.reduce((s, { key }) => {
        const m = NAYAX_BY_MONTH[key] || { amount: 0, count: 0 };
        return { amount: s.amount + m.amount, count: s.count + m.count };
      }, { amount: 0, count: 0 });

  return (
    <Layout active="mo" onNavigate={navigate}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <h1>Monthly Overview</h1>
        <div style={{ position: 'relative' }}>
          <button type="button" onClick={(e) => { e.stopPropagation(); setPickerOpen((o) => !o); }} style={{
            background: 'var(--warm-white)', border: '1px solid var(--iron)', borderRadius: 6,
            padding: '6px 12px', fontSize: '0.85rem', cursor: 'pointer', minWidth: 180, textAlign: 'left',
          }}>
            {selectedMonths.length === 1
              ? monthLabel(selectedMonths[0])
              : selectedMonths.length === 2
                ? `${monthLabel(selectedMonths[0])} & ${monthLabel(selectedMonths[1])}`
                : `${selectedMonths.length} months selected`}
            {' '}▾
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
                    <button
                      key={key}
                      type="button"
                      disabled={!allowed}
                      onClick={() => allowed && toggleMonth(key)}
                      style={{
                        padding: '8px 0', fontSize: 13, borderRadius: 6, border: '1px solid #e5e5e5',
                        background: selected ? 'var(--ember)' : '#fff',
                        color: selected ? '#fff' : allowed ? 'var(--obsidian)' : '#bbb',
                        cursor: allowed ? 'pointer' : 'default',
                        fontWeight: selected ? 500 : 400,
                      }}
                    >
                      {name}
                    </button>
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
      <p className="muted">{selectedMonths.length === 1 ? data.month : periodDatas.map(({ data: d }) => d.month).join(', ')} performance {DOT} AR balances as of {data.asOfLabel || data.month}</p>
      {(() => {
        const missing = periodDatas.filter(({ data: d }) => !(Number(d.totalExpenses) > 0) && !(d.expenseBreakdown || []).length).map(({ data: d }) => d.month);
        if (missing.length) {
          const msg = missing.length === 1
            ? 'Bench report is not uploaded yet.'
            : `Bench report is not uploaded yet for ${missing.join(', ')}.`;
          return <p style={{ color: '#dc2626', marginTop: 0, marginBottom: 16, fontSize: '0.85rem', fontWeight: 400 }}>{msg}</p>;
        }
        return null;
      })()}
      {selectedMonths.length > 1 && (
        <p className="muted" style={{ marginTop: 0, marginBottom: 16, fontSize: '0.85rem' }}>KPIs and Stripe/Nayax are totals for the selected months. Model cards and Needs Attention / This month's update show the latest selected month.</p>
      )}

      <div className="grid-4">
        <Kpi label="Net Income" value={fmt(totalIncome)} hint={selectedMonths.length === 1 ? "Revenue Sharing net plus Corporate Wellness payments received. This is not the Reporting total, which is Revenue Sharing only." : "Summed Revenue Sharing net plus Corporate Wellness payments received across selected months."} />
        <Kpi
          label="Total Expenses"
          value={hasIncompleteExpenses ? 'Incomplete' : fmt(totalExpenses)}
          negative={hasIncompleteExpenses}
          hint={hasIncompleteExpenses
            ? "Incomplete: one or more selected months are missing a Bench expense report."
            : (selectedMonths.length === 1 ? "Company-wide expenses from Financials for this month." : "Company-wide expenses summed across selected months.")}
        />
        <Kpi label="Refunds" value={fmt(totalRefunds)} hint={selectedMonths.length === 1 ? "Revenue Sharing refunds from Daily Raw Data this month." : "Revenue Sharing refunds summed across selected months."} />
        <Kpi
          label="Net Profit / Loss"
          value={hasIncompleteExpenses ? 'Incomplete' : fmt(net)}
          negative={hasIncompleteExpenses || net < 0}
          hint={hasIncompleteExpenses
            ? "Incomplete: expenses are missing for one or more selected months, so profit/loss cannot be calculated."
            : (selectedMonths.length === 1 ? "Net income minus company-wide expenses." : "Summed net income minus summed expenses for the period.")}
        />
        <Kpi label="Active Chairs" value={data.activeChairs?.toLocaleString() ?? DASH} hint="Chairs at live locations this month." />
        <Kpi
          label="Total Owed"
          value={fmt(totalOwed)}
          negative={totalOwed > 0}
          hint="Unpaid Corporate Wellness fees. Click to see who owes and for how many months."
          onClick={() => setOwedOpen(true)}
          clickable
        />
      </div>

      {selectedMonths[selectedMonths.length - 1] < new Date().toISOString().slice(0, 7) ? (
        <div className="card" style={{ borderLeft: '3px solid var(--ember)' }}>
          <h3 style={{ marginTop: 0 }}>This month's update</h3>
          {(() => {
            const cw = comparison.find((c) => c.model === 'Corporate Wellness') || {};
            const rs = comparison.find((c) => c.model === 'Revenue Sharing') || {};
            const usage = data.usageUpdate || {};
            const installs = data.newInstalls || [];
            const direction = usage.changePct == null ? 'Usage has no prior month to compare.' : `Usage went ${usage.changePct >= 0 ? 'up' : 'down'} ${Math.abs(usage.changePct)}%.`;
            const mover = usage.mover ? `${usage.mover.name} did well this month, up ${usage.mover.changePct}% from last.` : '';
            const leader = usage.leader ? `Still in the lead: ${usage.leader.name} with ${usage.leader.usage} usage.` : '';
            const opened = installs.length ? `New installations: ${installs.map((row) => `${row.name} went live ${row.goLiveDate}`).join(', ')}.` : '';
            return (
              <>
                <p style={{ marginTop: 0 }}>{data.month}</p>
                <Row label="Corporate Wellness Expected Income" value={fmt(cw.income)} />
                <Row label="Corporate Wellness Income Received" value={fmt(cw.cash)} />
                <Row label="Corporate Wellness Backpay total" value={<a href="/financials">{fmt(cw.owed)}</a>} />
                <Row label="Revenue Sharing earned" value={fmt(rs.netIncome)} last />
                <p className="muted" style={{ marginBottom: 0 }}>{[direction, mover, leader, opened].filter(Boolean).join(' ')}</p>
              </>
            );
          })()}
        </div>
      ) : (
        <div className="card" style={{ borderLeft: '3px solid var(--ember)' }}>
          <h3 style={{ marginTop: 0 }}>Needs attention</h3>
          <p className="muted" style={{ marginTop: -6 }}>Simple rules from A/R, refunds, and Daily uploads. Not a forecast.</p>
          {alerts.length === 0 && <p className="muted">Nothing flagged for this month.</p>}
          {alerts.map((item) => (
            <div key={item.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--warm-white)' }}>
              <div style={{ fontWeight: 500 }}>{item.title}</div>
              <div className="muted" style={{ fontSize: 13 }}>{item.action}</div>
            </div>
          ))}
        </div>
      )}

      <div className="grid-2">
        {comparison.map((c) => {
          const closed = selectedMonths[selectedMonths.length - 1] < new Date().toISOString().slice(0, 7);
          const isCw = c.model === 'Corporate Wellness';
          const chairs = isCw ? (c.chairs ?? 0) : (c.chairs || c.revenueGeneratingChairs || rsChairsFromTable || 0);
          const installs = c.installs ?? c.activeLocations ?? DASH;
          const rsGross = Number(c.cash ?? c.income) || 0;
          const rsRefunds = Number(c.refunds) || 0;
          const rsNet = Number(c.netIncome) || (rsGross - rsRefunds);
          const split = rsSplit(rsNet);
          return (
            <div className="card" key={c.model} style={{ marginBottom: 0 }}>
              <h3 style={{ marginTop: 0 }}>{c.model} Performance</h3>
              {closed ? (isCw ? (
                <>
                  <Row label="# of Installs" value={installs} />
                  <Row label="# of Chairs" value={chairs || DASH} />
                  <Row label="Usage" value={Number(c.usage) || 0} />
                  <Row label="Avg Usage / Chair" value={chairs ? Math.round(Number(c.usage) / chairs) : DASH} />
                  <Row label="Unsigned contracts" value={unsigned.cw} />
                  <Row label="Total Backpay" value={fmt(c.owed)} title="Unpaid Corporate Wellness fees through this month, not just this month's fee." last />
                </>
              ) : (
                <>
                  <Row label="# of Installs" value={installs} />
                  <Row label="# of Chairs" value={chairs || DASH} />
                  <Row label="Usage" value={Number(c.usage) || 0} />
                  <Row label="Avg Usage / Chair" value={chairs ? Math.round(Number(c.usage) / chairs) : DASH} />
                  <Row label="LEMO Payout" value={fmt(split.lemo)} title="70% after rounding. LEMO takes the remainder so the three payouts equal net." />
                  <Row label="Venue Payout" value={fmt(split.venue)} />
                  <Row label="BD Consultant Payout" value={fmt(split.bd)} last />
                </>
              )) : (isCw ? (
                <>
                  <Row label="Expected" value={fmt(c.income)} />
                  <Row label="Received" value={fmt(c.cash)} />
                  <Row label="Backpay" value={<a href="/financials">{fmt(c.owed)}</a>} />
                  <Row label="# of Installs" value={installs} />
                  <Row label="# of Chairs" value={chairs || DASH} />
                  <Row label="Unsigned contracts" value={unsigned.cw} last />
                </>
              ) : (
                <>
                  <Row label="Total Income" value={fmt(rsGross)} />
                  <Row label="Refunds" value={fmt(rsRefunds)} />
                  <Row label="Net Income" value={fmt(split.total)} />
                  <Row label="LEMO Payout" value={fmt(split.lemo)} title="70% after rounding. LEMO takes the remainder so the three payouts equal net." />
                  <Row label="Venue Payout" value={fmt(split.venue)} />
                  <Row label="BD Consultant Payout" value={fmt(split.bd)} />
                  <Row label="# of Installs" value={installs} />
                  <Row label="# of Chairs" value={chairs || DASH} />
                  <Row label="Unsigned contracts" value={unsigned.rs} last />
                </>
              ))}
            </div>
          );
        })}
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <h3 style={{ marginTop: 0 }}>Stripe Payments</h3>
          <Row label="Amount" value={fmt(stripe.amount)} />
          <Row label="Transactions" value={stripe.count || DASH} last />
        </div>
        <div className="card" style={{ marginBottom: 0 }}>
          <h3 style={{ marginTop: 0 }}>Nayax Payments</h3>
          <Row label="Amount" value={fmt(nayax.amount)} />
          <Row label="Transactions" value={nayax.count || DASH} last />
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>This Month vs Last Month</h3>
          <div className="table-wrap"><table>
            <thead><tr><th></th><th>{cmp.current?.label}</th><th>{cmp.previous?.label}</th><th>Change</th></tr></thead>
            <tbody>
              <CompareRow label="Net Income" current={cmp.current?.income} previous={cmp.previous?.income} />
              <CompareRow label="Expenses" current={cmp.current?.expenses} previous={cmp.previous?.expenses} lowerIsBetter />
              <CompareRow label="Net P/L" current={cmp.current?.net} previous={cmp.previous?.net} />
            </tbody>
          </table></div>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Top 3 expense categories</h3>
          {breakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={breakdown} dataKey="total" nameKey="category" outerRadius="75%" label={(e) => `${e.category}${e.percentOfTotal != null ? ` (${e.percentOfTotal}%)` : ''}`}>
                  {breakdown.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v, name, entry) => [`${fmt(v)}${entry.payload.percentOfTotal != null ? ` (${entry.payload.percentOfTotal}%)` : ''}`, entry.payload.category]} />
              </PieChart>
            </ResponsiveContainer>
          ) : <p className="muted">No expenses this month.</p>}
        </div>
      </div>

      <RsPayoutsTable periodDatas={periodDatas} />

      {owedOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(12,10,9,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }} onClick={() => setOwedOpen(false)}>
          <div className="card" onClick={(e) => e.stopPropagation()} style={{ background: 'var(--warm-white)', width: '100%', maxWidth: 640, margin: 0, maxHeight: '80vh', overflow: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Who owes</h3>
              <button type="button" className="btn btn-ghost" onClick={() => setOwedOpen(false)}>Close</button>
            </div>
            {outstanding.length === 0 ? (
              <p className="muted">No accounts owe a balance.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Location</th>
                      <th>Chairs</th>
                      <th>Months owed</th>
                      <th>Amount owed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outstanding.map((row) => (
                      <tr key={row.location}>
                        <td><a href={`/?location=${encodeURIComponent(row.location)}`}>{row.location}</a></td>
                        <td>{row.chairs || DASH}</td>
                        <td>{row.monthsOwed}</td>
                        <td>{fmt(row.balanceOwed)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="muted" style={{ marginTop: 12, marginBottom: 0, fontSize: '0.8rem' }}>
              Total: {fmt(totalOwed)} · Unpaid Corporate Wellness fees through this month.
            </p>
          </div>
        </div>
      )}
    </Layout>
  );
}


function RsPayoutsTable({ periodDatas }) {
  const byVenue = {};
  (periodDatas || []).forEach(({ data: d }) => {
    (d.locationTable || []).forEach((l) => {
      if (l.model !== 'Revenue Sharing' || l.commercial === false) return;
      const name = l.location || '';
      if (!name) return;
      if (!byVenue[name]) byVenue[name] = { venue: name, gross: 0, refunds: 0, net: 0 };
      const gross = Number(l.received) || 0;
      const refunds = Number(l.refunds) || 0;
      const net = Number(l.netIncome) || (gross - refunds);
      byVenue[name].gross += gross;
      byVenue[name].refunds += refunds;
      byVenue[name].net += net;
    });
  });
  const rows = Object.values(byVenue).sort((a, b) => b.net - a.net);
  const money = (row) => {
    const split = rsSplit(row.net);
    return { gross: row.gross, refunds: row.refunds, net: split.total, lemo: split.lemo, venue: split.venue, bd: split.bd };
  };
  const tot = rows.reduce((s, row) => {
    const m = money(row);
    return { gross: s.gross + m.gross, refunds: s.refunds + m.refunds, net: s.net + m.net, lemo: s.lemo + m.lemo, venue: s.venue + m.venue, bd: s.bd + m.bd };
  }, { gross: 0, refunds: 0, net: 0, lemo: 0, venue: 0, bd: 0 });
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Revenue Sharing venue payouts</h3>
      <p className="muted" style={{ marginTop: -6 }}>70 / 20 / 10 of Revenue Sharing net after refunds. Corporate Wellness sites are not included.</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Venue</th>
              <th title="Revenue Sharing total amount before refunds.">Gross</th>
              <th title="Refunds from Daily Raw Data.">Refunds</th>
              <th title="Gross minus refunds.">Net</th>
              <th title="70% of net. LEMO is the remainder so LEMO + venue + BD equals net.">LEMO</th>
              <th title="20% of net.">Venue payout</th>
              <th title="10% of net.">BD payout</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => {
              const m = money(v);
              return (
                <tr key={v.venue}>
                  <td>{v.venue}</td>
                  <td>{fmt(m.gross)}</td>
                  <td>{fmt(m.refunds)}</td>
                  <td>{fmt(m.net)}</td>
                  <td>{fmt(m.lemo)}</td>
                  <td>{fmt(m.venue)}</td>
                  <td>{fmt(m.bd)}</td>
                </tr>
              );
            })}
            {rows.length > 0 && (
              <tr>
                <td><strong>TOTAL</strong></td>
                <td><strong>{fmt(tot.gross)}</strong></td>
                <td><strong>{fmt(tot.refunds)}</strong></td>
                <td><strong>{fmt(tot.net)}</strong></td>
                <td><strong>{fmt(tot.lemo)}</strong></td>
                <td><strong>{fmt(tot.venue)}</strong></td>
                <td><strong>{fmt(tot.bd)}</strong></td>
              </tr>
            )}
            {rows.length === 0 && <tr><td colSpan={7} className="muted">No Revenue Sharing venues for the selected months</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Kpi({ label, value, negative, hint, onClick, clickable }) {
  return (
    <div
      className="card"
      style={{ marginBottom: 0, cursor: clickable ? 'pointer' : undefined }}
      title={hint || ''}
      onClick={onClick}
    >
      <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
        {label}{hint ? <Hint text={hint} /> : null}
      </div>
      <div style={{ fontFamily: "'Lora', serif", fontSize: '1.5rem', color: negative ? 'var(--ember-muted)' : 'var(--obsidian)' }}>{value}</div>
    </div>
  );
}

function CompareRow({ label, current, previous, lowerIsBetter }) {
  let changeText = DASH; let color = 'var(--ash)';
  if (typeof current === 'number' && typeof previous === 'number' && previous !== 0) {
    const pct = ((current - previous) / Math.abs(previous)) * 100;
    const isUp = pct > 0;
    changeText = `${pct === 0 ? String.fromCharCode(8594) : isUp ? String.fromCharCode(8593) : String.fromCharCode(8595)} ${Math.abs(pct).toFixed(0)}%`;
    const isGood = lowerIsBetter ? !isUp : isUp;
    color = pct === 0 ? 'var(--ash)' : isGood ? '#16a34a' : 'var(--ember-muted)';
  }
  return <tr><td>{label}</td><td>{fmt(current)}</td><td>{fmt(previous)}</td><td style={{ color, fontWeight: 500 }}>{changeText}</td></tr>;
}
