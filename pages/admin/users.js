import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Layout from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { authedFetch } from '../../lib/firebaseClient';

const ALL_TABS = [{ code: 'mo', label: 'Monthly Overview' }, { code: 'monthly-reporting', label: 'Monthly Reporting' }, { code: 'loc', label: 'Installations' }, { code: 'reporting', label: 'Reporting' }, { code: 'tasks', label: 'Tasks' }, { code: 'timeoff', label: 'Time Off' }, { code: 'financials', label: 'Financials' }, { code: 'risk', label: 'Deployment Risk' }, { code: 'installation-roi', label: 'Installation ROI' }, { code: 'opportunities', label: 'Venue Directory' }];

function fmtWhen(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString();
}

export default function Users() {
  const router = useRouter();
  const { session } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ email: '', name: '', password: '', role: 'Viewer', tabs: [], timeOffAdmin: false, taskAdmin: false });
  const [busy, setBusy] = useState(false);

  function navigate(code) {
    if (code === 'admin-users') return router.push('/admin/users');
    if (code === 'admin-import') return router.push('/admin/import');
    if (code === 'loc') return router.push('/');
    if (code === 'tasks') return router.push('/tasks');
    if (code === 'daily') return router.push('/daily');
    if (code === 'usage') return router.push('/usage');
    if (code === 'mo') return router.push('/monthly');
    if (code === 'financials') return router.push('/financials');
    if (code === 'risk') return router.push('/risk');
    if (code === 'installation-roi') return router.push('/installation-roi');
  }

  function load() {
    setLoading(true);
    authedFetch('/api/admin/users').then(async (r) => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not load users.');
      setUsers(d.users || []);
      setLoading(false);
    }).catch((e) => { setError(e.message); setLoading(false); });
  }
  useEffect(() => { if (session) load(); }, [session]);

  function openNew() {
    setEditing('new');
    setForm({ email: '', name: '', password: '', role: 'Viewer', tabs: [], timeOffAdmin: false, taskAdmin: false });
  }
  function openEdit(u) {
    setEditing(u.uid);
    setForm({
      email: u.email,
      name: u.name || '',
      password: '',
      role: u.role || 'Viewer',
      tabs: u.tabs === 'all' ? ALL_TABS.map((t) => t.code) : [...(u.tabs || [])],
      timeOffAdmin: !!u.timeOffAdmin,
      taskAdmin: !!u.taskAdmin,
    });
  }

  function toggleTab(code) {
    setForm((f) => ({
      ...f,
      tabs: f.tabs.includes(code) ? f.tabs.filter((t) => t !== code) : [...f.tabs, code],
    }));
  }

  async function save() {
    setBusy(true); setError('');
    const payload = {
      ...form,
      tabs: form.role === 'Admin' ? 'all' : form.tabs,
    };
    const method = editing === 'new' ? 'POST' : 'PUT';
    const url = editing === 'new' ? '/api/admin/users' : `/api/admin/users/${editing}`;
    const res = await authedFetch(url, { method, body: JSON.stringify(payload) });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) { setError(d.error || 'Save failed.'); return; }
    setEditing(null);
    load();
  }

  async function remove(uid) {
    if (!confirm('Delete this user?')) return;
    const res = await authedFetch(`/api/admin/users/${uid}`, { method: 'DELETE' });
    if (!res.ok) { setError((await res.json()).error); return; }
    load();
  }

  if (session && session.role !== 'Admin') {
    return <Layout active="admin-users" onNavigate={navigate}><p className="muted">Admin only.</p></Layout>;
  }

  return (
    <Layout active="admin-users" onNavigate={navigate}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ margin: 0 }}>Manage Users</h1>
        <button className="btn" onClick={openNew}>+ New user</button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {loading && <p className="muted">Loading…</p>}
      {!loading && (
        <div className="table-wrap"><table>
          <thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Tabs</th><th>Time Off Admin</th><th>Task Admin</th><th>Last login</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.uid}>
                <td>{u.email}</td>
                <td>{u.name || '—'}</td>
                <td>{u.role}</td>
                <td>{u.tabs === 'all' ? 'all' : (u.tabs || []).join(', ')}</td>
                <td>{u.timeOffAdmin ? 'Yes' : ''}</td>
                <td>{u.taskAdmin ? 'Yes' : ''}</td>
                <td>{fmtWhen(u.lastLogin)}</td>
                <td>
                  <button className="btn" onClick={() => openEdit(u)}>Edit</button>
                  <button className="btn" style={{ marginLeft: 6 }} onClick={() => remove(u.uid)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editing === 'new' ? 'New user' : 'Edit user'}</h2>
            <div className="inline-form">
              <Field label="Email"><input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={editing !== 'new'} /></Field>
              <Field label="Name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              {editing === 'new' && <Field label="Password"><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
              <Field label="Role">
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option>Viewer</option><option>Admin</option>
                </select>
              </Field>
            </div>
            {form.role !== 'Admin' && (
              <div style={{ marginTop: 12 }}>
                <div className="muted" style={{ marginBottom: 6 }}>Tabs</div>
                {ALL_TABS.map((t) => (
                  <label key={t.code} style={{ display: 'block', marginBottom: 4 }}>
                    <input type="checkbox" checked={form.tabs.includes(t.code)} onChange={() => toggleTab(t.code)} /> {t.label}
                  </label>
                ))}
              </div>
            )}
            <label style={{ display: 'block', marginTop: 12 }}>
              <input type="checkbox" checked={form.timeOffAdmin} onChange={(e) => setForm({ ...form, timeOffAdmin: e.target.checked })} /> Time Off admin
            </label>
            <label style={{ display: 'block', marginTop: 8 }}>
              <input type="checkbox" checked={form.taskAdmin} onChange={(e) => setForm({ ...form, taskAdmin: e.target.checked })} /> Task admin
            </label>
            <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
              <button className="btn" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
              <button className="btn" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

function Field({ label, children }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span className="muted">{label}</span>
      {children}
    </label>
  );
}
