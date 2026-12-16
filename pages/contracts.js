import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { authedFetch } from '../lib/firebaseClient';

export default function Contracts() {
  const router = useRouter();
  const { session } = useAuth();
  const [contracts, setContracts] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [account, setAccount] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  function navigate(code) {
    if (code === 'admin-users') return router.push('/admin/users');
    if (code === 'admin-import') return router.push('/admin/import');
    if (code === 'loc') return router.push('/');
    if (code === 'tasks') return router.push('/tasks');
    if (code === 'financials') return router.push('/financials');
    if (code === 'risk') return router.push('/risk');
    if (code === 'mo') return router.push('/monthly');
    if (code === 'monthly-reporting') return router.push('/monthly-reporting');
  }

  function load() {
    authedFetch('/api/contracts').then((r) => r.json()).then((d) => setContracts(d.contracts || [])).catch(() => {});
  }
  useEffect(() => {
    if (!session) return;
    load();
    authedFetch('/api/projects').then((r) => r.json()).then((d) => {
      const list = (d.projects || []).map((p) => p.name).filter(Boolean).sort();
      setAccounts(list);
    }).catch(() => {});
  }, [session]);

  async function onSubmit(e) {
    e.preventDefault();
    if (!file) { setError('Choose a file.'); return; }
    setBusy(true); setError(''); setStatus('');
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('account', account);
      const r = await authedFetch('/api/contracts', { method: 'POST', body });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || (r.status === 413 ? 'This file is too large. Export a smaller PDF (under 4 MB).' : 'Upload failed.'));
      setStatus(`Uploaded ${file.name}.`);
      setFile(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Layout active="contracts" onNavigate={navigate}>
      <h1>Signed contracts</h1>
      <p className="muted">Upload a signed contract PDF for an account. Linked from Monthly Reporting.</p>
      <form className="card" onSubmit={onSubmit} style={{ maxWidth: 480 }}>
        <label className="stack-field">Account
          <select className="stack-input" value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">Unassigned</option>
            {accounts.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="stack-field">File
          <input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        {error && <p className="form-error">{error}</p>}
        {status && <p className="muted">{status}</p>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Upload contract'}</button>
      </form>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Uploaded</h3>
        {contracts.length === 0 && <p className="muted">No contracts uploaded yet.</p>}
        {contracts.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Account</th><th>File</th><th>Uploaded</th></tr></thead>
              <tbody>
                {contracts.map((c) => (
                  <tr key={c.id}>
                    <td>{c.account}</td>
                    <td><button type="button" onClick={async () => { const r = await authedFetch(c.url || `/api/contracts/${c.id}/file`); if (r.ok) { const blob = await r.blob(); window.open(URL.createObjectURL(blob), '_blank'); } }} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--ember)', cursor: 'pointer' }}>{c.fileName}</button></td>
                    <td>{c.uploadedAt ? new Date(c.uploadedAt).toLocaleDateString() : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}
