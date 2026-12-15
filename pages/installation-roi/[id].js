import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Layout from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { authedFetch } from '../../lib/firebaseClient';
import { MODELS, compute, emptyRoi, isShoppingCenter } from '../../lib/installationRoiMath';

const EM = '—';
const fmt = (v) => (typeof v === 'number' && Number.isFinite(v) ? `$${Math.round(v).toLocaleString()}` : EM);
const fmtN = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : EM);

function Field({ label, children }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.8rem' }}>
      <span className="muted">{label}</span>
      {children}
    </label>
  );
}

export default function InstallationRoiDetail() {
  const router = useRouter();
  const { id } = router.query;
  const { session } = useAuth();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [busy, setBusy] = useState(false);

  function navigate(code) {
    if (code === 'admin-users') return router.push('/admin/users');
    if (code === 'admin-import') return router.push('/admin/import');
    if (code === 'loc') return router.push('/');
    if (code === 'tasks') return router.push('/tasks');
    if (code === 'mo') return router.push('/monthly');
    if (code === 'financials') return router.push('/financials');
    if (code === 'installation-roi') return router.push('/installation-roi');
  }

  function load() {
    if (!id) return;
    setLoading(true);
    authedFetch(`/api/installation-roi/${id}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Not found.');
        const blank = emptyRoi();
        const loaded = d.calculation || {};
        const opexItems = loaded.opexItems || blank.opexItems;
        if (isShoppingCenter(loaded.businessModel) && loaded.scFixedMonthlyPayment != null && loaded.scFixedMonthlyPayment !== '') {
          const rentIdx = opexItems.findIndex((i) => i.key === 'rent');
          if (rentIdx >= 0 && (opexItems[rentIdx].amount === '' || opexItems[rentIdx].amount == null)) {
            opexItems[rentIdx] = { ...opexItems[rentIdx], amount: loaded.scFixedMonthlyPayment };
          }
        }
        setForm({
          ...blank,
          ...loaded,
          rs: { ...blank.rs, ...(loaded.rs || {}) },
          upfrontItems: loaded.upfrontItems || blank.upfrontItems,
          opexItems,
          scFixedMonthlyPayment: '',
        });
        setLoading(false);
      })
      .catch((e) => { setError(e.message); setLoading(false); });
  }
  useEffect(() => { if (session && id) load(); }, [session, id]);

  const isAdmin = session?.role === 'Admin';
  const locked = !isAdmin;
  const c = useMemo(() => (form ? compute(form) : null), [form]);

  function set(key, val) {
    setForm((f) => ({ ...f, [key]: val }));
  }
  function setRs(key, val) {
    setForm((f) => ({ ...f, rs: { ...f.rs, [key]: val } }));
  }
  function setItem(listKey, idx, val) {
    setForm((f) => {
      const next = [...(f[listKey] || [])];
      next[idx] = { ...next[idx], amount: val };
      return { ...f, [listKey]: next };
    });
  }

  async function save() {
    setBusy(true); setError(''); setSaveMsg('');
    const payload = { ...form };
    delete payload.id;
    const res = await authedFetch(`/api/installation-roi/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) { setError(d.error); return; }
    setSaveMsg('Saved.');
    load();
  }

  if (loading || !form) {
    return <Layout active="installation-roi" onNavigate={navigate}><p className="muted">{error || 'Loading…'}</p></Layout>;
  }

  const sc = isShoppingCenter(form.businessModel);
  const cw = form.businessModel === 'Corporate Wellness';
  const rs = form.businessModel === 'Revenue Sharing';

  return (
    <Layout active="installation-roi" onNavigate={navigate}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <button className="btn" type="button" onClick={() => router.push('/installation-roi')}>← All calculations</button>
        {isAdmin && <button className="btn" type="button" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>}
      </div>
      {error && <p className="form-error">{error}</p>}
      {saveMsg && <p className="muted">{saveMsg}</p>}
      {!isAdmin && <p className="muted">View only.</p>}

      <h1 style={{ marginBottom: 6 }}>{form.name || 'Untitled calculation'}</h1>

      <div className="grid-4">
        <div className="card"><div className="muted" style={{ fontSize: '0.7rem' }}>UPFRONT</div><div style={{ fontSize: '1.35rem' }}>{fmt(c.upfront)}</div></div>
        <div className="card"><div className="muted" style={{ fontSize: '0.7rem' }}>MONTHLY OPEX</div><div style={{ fontSize: '1.35rem' }}>{fmt(c.opex)}</div></div>
        <div className="card"><div className="muted" style={{ fontSize: '0.7rem' }}>NET CASH / MO</div><div style={{ fontSize: '1.35rem' }}>{fmt(c.netOperatingCash)}</div></div>
        <div className="card"><div className="muted" style={{ fontSize: '0.7rem' }}>PAYBACK</div><div style={{ fontSize: '1.35rem' }}>{c.paybackMonths ? `${c.paybackMonths.toFixed(1)} mo` : EM}</div></div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Project</h3>
        <div className="inline-form">
          <Field label="Name / location"><input disabled={locked} value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <Field label="Business model">
            <select disabled={locked} value={form.businessModel} onChange={(e) => set('businessModel', e.target.value)}>
              {MODELS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="Chair quantity"><input type="number" disabled={locked} value={form.chairQty} onChange={(e) => set('chairQty', e.target.value)} /></Field>
          <Field label="Target payback (months)"><input type="number" disabled={locked} value={form.targetPaybackMonths} onChange={(e) => set('targetPaybackMonths', e.target.value)} /></Field>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Optional upfront costs</h3>
        <div className="table-wrap"><table>
          <thead><tr><th>Item</th><th>Amount</th></tr></thead>
          <tbody>
            {(form.upfrontItems || []).map((row, i) => (
              <tr key={row.key}>
                <td>{row.label}</td>
                <td><input type="number" disabled={locked} value={row.amount} onChange={(e) => setItem('upfrontItems', i, e.target.value)} style={{ width: 120 }} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {sc && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Revenue Details</h3>
          <p className="muted">LEMO retains 100% of customer revenue.</p>
          <div className="inline-form">
            <Field label="Expected paid sessions per chair per day"><input type="number" disabled={locked} value={form.spdExpected} onChange={(e) => set('spdExpected', e.target.value)} /></Field>
            <Field label="Average revenue per paid session"><input type="number" disabled={locked} value={form.scAvgRevenuePerSession} onChange={(e) => set('scAvgRevenuePerSession', e.target.value)} /></Field>
            <Field label="Operating days per month"><input type="number" disabled={locked} value={form.daysPerMonth} onChange={(e) => set('daysPerMonth', e.target.value)} /></Field>
          </div>
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Recurring monthly costs</h3>
        <div className="table-wrap"><table>
          <thead><tr><th>Item</th><th>Amount</th></tr></thead>
          <tbody>
            {(form.opexItems || []).map((row) => {
              const realIdx = (form.opexItems || []).findIndex((x) => x.key === row.key);
              return (
                <tr key={row.key}>
                  <td>{sc && row.key === 'rent' ? 'Monthly rent — total for location' : row.label}</td>
                  <td><input type="number" disabled={locked} value={row.amount} onChange={(e) => setItem('opexItems', realIdx, e.target.value)} style={{ width: 120 }} /></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        <div style={{ marginTop: 12 }} className="inline-form">
          <Field label="Payment processing % of gross"><input type="number" disabled={locked} value={form.processingPct} onChange={(e) => set('processingPct', e.target.value)} /></Field>
          {sc && <Field label="Consultant commission % (optional, default 0)"><input type="number" disabled={locked} value={form.scConsultantPct} onChange={(e) => set('scConsultantPct', e.target.value)} /></Field>}
        </div>
      </div>

      {cw && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Corporate Wellness</h3>
          <div className="inline-form">
            <Field label="Monthly fee per chair"><input type="number" disabled={locked} value={form.cwFeePerChair} onChange={(e) => set('cwFeePerChair', e.target.value)} /></Field>
            <Field label="Or total monthly contract fee"><input type="number" disabled={locked} value={form.cwTotalMonthlyFee} onChange={(e) => set('cwTotalMonthlyFee', e.target.value)} /></Field>
          </div>
          <p className="muted">Total monthly fee is used if entered; otherwise chairs × fee per chair. Sessions are not used.</p>
        </div>
      )}

      {rs && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Revenue Sharing</h3>
          <div className="inline-form">
            <Field label="10-min price"><input type="number" disabled={locked} value={form.rs.price10} onChange={(e) => setRs('price10', e.target.value)} /></Field>
            <Field label="15-min price"><input type="number" disabled={locked} value={form.rs.price15} onChange={(e) => setRs('price15', e.target.value)} /></Field>
            <Field label="25-min price"><input type="number" disabled={locked} value={form.rs.price25} onChange={(e) => setRs('price25', e.target.value)} /></Field>
            <Field label="10-min mix %"><input type="number" disabled={locked} value={form.rs.mix10} onChange={(e) => setRs('mix10', e.target.value)} /></Field>
            <Field label="15-min mix %"><input type="number" disabled={locked} value={form.rs.mix15} onChange={(e) => setRs('mix15', e.target.value)} /></Field>
            <Field label="25-min mix %"><input type="number" disabled={locked} value={form.rs.mix25} onChange={(e) => setRs('mix25', e.target.value)} /></Field>
          </div>
          <div className="inline-form">
            <Field label="LEMO share %"><input type="number" disabled={locked} value={form.rs.lemoPct} onChange={(e) => setRs('lemoPct', e.target.value)} /></Field>
            <Field label="Venue share %"><input type="number" disabled={locked} value={form.rs.venuePct} onChange={(e) => setRs('venuePct', e.target.value)} /></Field>
            <Field label="BD share %"><input type="number" disabled={locked} value={form.rs.bdPct} onChange={(e) => setRs('bdPct', e.target.value)} /></Field>
          </div>
          <div className="inline-form">
            <Field label="Expected paid sessions / chair / day"><input type="number" disabled={locked} value={form.spdExpected} onChange={(e) => set('spdExpected', e.target.value)} /></Field>
            <Field label="Operating days / month"><input type="number" disabled={locked} value={form.daysPerMonth} onChange={(e) => set('daysPerMonth', e.target.value)} /></Field>
          </div>
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Results</h3>
        <p className="muted">Monthly gross {fmt(c.gross)} · Net operating cash {fmt(c.netOperatingCash)} · Payback {c.paybackMonths ? `${c.paybackMonths.toFixed(1)} months` : 'none'}</p>
        {sc && (
          <p className="muted">
            Gross = chairs × sessions/chair/day × avg revenue × days.<br />
            Net = gross − processing − consultant commission − monthly rent − other monthly costs.
          </p>
        )}
        {c.required?.sessionsChairDay != null && <p className="muted">Required sessions / chair / day for target payback: {fmtN(c.required.sessionsChairDay, 2)}</p>}
        {c.required?.monthlyFee != null && <p className="muted">Required monthly fee for target payback: {fmt(c.required.monthlyFee)}</p>}
        <Field label="Notes"><textarea disabled={locked} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>
    </Layout>
  );
}
