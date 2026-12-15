import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { authedFetch } from '../lib/firebaseClient';

export default function InstallationRoiList() {
  const router = useRouter();
  const { session } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
    setLoading(true); setError('');
    authedFetch('/api/installation-roi').then(async (r) => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not load calculations.');
      setRows(d.calculations || []); setLoading(false);
    }).catch((e) => { setError(e.message); setLoading(false); });
  }
  useEffect(() => { if (session) load(); }, [session]);

  const isAdmin = session?.role === 'Admin';

  async function createNew() {
    const res = await authedFetch('/api/installation-roi', { method: 'POST', body: JSON.stringify({ name: 'Untitled calculation' }) });
    const d = await res.json();
    if (!res.ok) { setError(d.error || 'Could not create.'); return; }
    router.push(`/installation-roi/${d.id}`);
  }

  async function remove(id) {
    if (!confirm('Delete this calculation?')) return;
    const res = await authedFetch(`/api/installation-roi/${id}`, { method: 'DELETE' });
    if (!res.ok) { setError((await res.json()).error); return; }
    load();
  }

  return (
    <Layout active="installation-roi" onNavigate={navigate}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>Installation ROI</h1>
        {isAdmin && <button className="btn" onClick={createNew}>+ New calculation</button>}
      </div>
      <p className="muted">Simplified ROI for Corporate Wellness, Revenue Sharing, and Shopping Center — Fixed Monthly Payment. Separate from Deployment Risk.</p>
      {loading && <p className="muted">Loading…</p>}
      {error && <p className="form-error">{error}</p>}
      {!loading && rows.length === 0 && <p className="muted">No calculations yet.</p>}
      {!loading && rows.length > 0 && (
        <div className="table-wrap"><table>
          <thead><tr><th>Name</th><th>Model</th><th>Chairs</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => router.push(`/installation-roi/${r.id}`)}>
                <td>{r.name || '—'}</td>
                <td>{r.businessModel || '—'}</td>
                <td>{r.chairQty || '—'}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="btn" onClick={() => router.push(`/installation-roi/${r.id}`)}>{isAdmin ? 'Edit' : 'View'}</button>
                  {isAdmin && <button type="button" className="btn" style={{ marginLeft: 6 }} onClick={() => remove(r.id)}>Delete</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </Layout>
  );
}
