import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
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

// Temporary monthly totals from the Stripe unified payments export (amounts over $150 excluded — those are CW invoices) and Nayax Sales Analysis.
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
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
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

  function load(m) {
    setLoading(true); setError('');
    authedFetch(`/api/monthly?month=${m}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.error || !Array.isArray(d.locationTable)) {
          setError(d.error || `Monthly data failed to load (${r.status}).`);
          setData(null);
        } else setData(d);
        setLoading(false);
      })
      .catch((e) => { setError(e.message); setData(null); setLoading(false); });
  }
  useEffect(() => { if (session) load(month); }, [session]); // eslint-disable-line
  useEffect(() => {
    if (!session) return;
    authedFetch('/api/projects').then((r) => r.json()).then((d) => {
      const list = d.projects || [];
      const count = (model) => list.filter((p) => p.businessModel === model && !p.signedContract).length;
      setUnsigned({ cw: count('Corporate Wellness'), rs: count('Revenue Sharing') });
    }).catch(() => {});
  }, [session]);
  function onMonthChange(e) { setMonth(e.target.value); load(e.target.value); }

  if (loading) return <Layout active="mo" onNavigate={navigate}><p className="muted">Loading monthly overview{ELLIPSIS}</p></Layout>;
  if (error) return <Layout active="mo" onNavigate={navigate}><p className="form-error">{error}</p></Layout>;
  if (!data) return null;

  const totalIncome = data.totalIncome ?? data.totalCashCollected ?? 0;
  const net = data.netProfitLoss != null ? data.netProfitLoss : (totalIncome - (Number(data.totalExpenses) || 0));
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
  const stripe = STRIPE_BY_MONTH[month] || { amount: 0, count: 0 };
  const nayax = NAYAX_BY_MONTH[month] || { amount: 0, count: 0 };

  return (
    <Layout active="mo" onNavigate={navigate}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <h1>Monthly Overview</h1>
        <label className="muted" style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.8rem' }}>
          Month
          <select value={month} onChange={onMonthChange}>{monthOptions.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
        </label>
      </div>
      <p className="muted">{data.month} performance {DOT} AR balances as of {data.asOfLabel || data.month}</p>
      {!(Number(data.totalExpenses) > 0) && !(data.expenseBreakdown || []).length && (
        <p style={{ color: '#dc2626', marginTop: 0, marginBottom: 16, fontSize: '0.85rem', fontWeight: 400 }}>The Bench expense report has not been uploaded for this month. It is usually added at the end of the month.</p>
      )}

      <div className="grid-4">
        <Kpi label="Net Income" value={fmt(totalIncome)} hint="Revenue Sharing net plus Corporate Wellness payments received. This is not the Reporting total, which is Revenue Sharing only." />
        <Kpi label="Total Expenses" value={fmt(data.totalExpenses)} hint="Company-wide expenses from Financials for this month." />
        <Kpi label="Refunds" value={fmt(data.totalRefunds)} hint="RS refunds from Daily Raw Data this month." />
        <Kpi label="Net Profit / Loss" value={fmt(net)} negative={net < 0} hint="Net income minus company-wide expenses." />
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

      {month < new Date().toISOString().slice(0, 7) ? (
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
                <Row label="CW Expected Income" value={fmt(cw.income)} />
                <Row label="CW Income Received" value={fmt(cw.cash)} />
                <Row label="CW Backpay total" value={<a href="/financials">{fmt(cw.owed)}</a>} />
                <Row label="RS earned" value={fmt(rs.netIncome)} last />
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
          const closed = month < new Date().toISOString().slice(0, 7);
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
                  <Row label="Total Backpay" value={fmt(c.owed)} title="Unpaid CW fees through this month, not just this month's fee." last />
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

      <div className="card">
        <h3 style={{ marginTop: 0 }}>6-Month Financial Trend</h3>
        <p className="muted" style={{ marginTop: 0 }}>Revenue is RS net + CW payments received. The current month is month-to-date.</p>
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={data.trend || []}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--iron)" strokeOpacity={0.4} />
            <XAxis dataKey="month" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={fmt} />
            <Tooltip formatter={(v) => fmt(v)} />
            <Legend />
            <Line type="linear" dataKey="income" name="Revenue" stroke="#E85D20" strokeWidth={2.5} dot />
            <Line type="linear" dataKey="expenses" name="Expenses" stroke="#0C0A09" strokeWidth={2.5} dot />
            <Line type="linear" dataKey="net" name="Profit" stroke="#D9A441" strokeWidth={2.5} dot />
          </LineChart>
        </ResponsiveContainer>
      </div>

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
