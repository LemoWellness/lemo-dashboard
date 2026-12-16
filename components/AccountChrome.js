import { useRef, useState } from 'react';
import { authedFetch } from '../lib/firebaseClient';
export default function AccountChrome({ selected, isAdmin, contracts = [], onContractsChange, onBack, onEdit, onNote, onIncome, onExpense }) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  async function openContract(c) {
    try {
      const r = await authedFetch(c.url || `/api/contracts/${c.id}/file`);
      if (!r.ok) throw new Error('Could not open contract.');
      const blob = await r.blob();
      const href = URL.createObjectURL(blob);
      window.open(href, '_blank');
    } catch (err) {
      setUploadError(err.message);
    }
  }

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setUploadError('This file is over 4 MB. Export a smaller PDF and try again.'); return; }
    setUploading(true); setUploadError('');
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('account', selected.name);
      const r = await authedFetch('/api/contracts', { method: 'POST', body });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || (r.status === 413 ? 'This file is too large. Export a smaller PDF (under 4 MB).' : 'Upload failed.'));
      if (onContractsChange) onContractsChange();
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  }
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <button type="button" className="btn btn-ghost" onClick={onBack}>{String.fromCharCode(0x2190)} Back</button>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost" onClick={onNote}>+ Communication Log</button>
          {isAdmin && selected.businessModel === 'Corporate Wellness' && <button type="button" className="btn" onClick={onIncome}>+ Add Income</button>}
          {isAdmin && <button type="button" className="btn" onClick={onExpense}>+ Add Expense</button>}
        </div>
      </div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>{selected.name}</h2>
          {isAdmin && <button type="button" className="btn btn-ghost" onClick={onEdit}>Edit Company</button>}
        </div>
        <div className="grid-3">
          <div>
            <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase' }}>Install Date</div>
            <div>{selected.goLiveDate || '-'}</div>
            <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', marginTop: 12 }}>Address</div>
            <div>{selected.streetAddress}<br />{selected.city}, {selected.state} {selected.zipCode}</div>
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase' }}>Contact</div>
            <div>{selected.customerContactName || '-'}</div>
            <div className="muted">{selected.customerContactPhone}</div>
            <div className="muted">{selected.customerContactEmail}</div>
            {selected.contact2Name ? (
              <>
                <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', marginTop: 12 }}>Additional Contact</div>
                <div>{selected.contact2Name}</div>
                <div className="muted">{selected.contact2Phone}</div>
                <div className="muted">{selected.contact2Email}</div>
              </>
            ) : (isAdmin && <button type="button" className="btn btn-ghost" style={{ marginTop: 10 }} onClick={onEdit}>+ Add Contact</button>)}
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase' }}>BD Consultant</div>
            <div>{selected.bdConsultantName || '-'}</div>
            <div className="muted">{selected.bdConsultantPhone}</div>
            <div className="muted">{selected.bdConsultantEmail}</div>
            <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', marginTop: 12 }}>Chairs</div>
            <div>{selected.numberOfChairs != null && selected.numberOfChairs !== '' ? selected.numberOfChairs : '-'}</div>
            <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', marginTop: 12 }}>Contract</div>
            {contracts.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                {contracts.map((c) => (
                  <button key={c.id} type="button" onClick={() => openContract(c)} style={{ background: 'none', border: 'none', padding: 0, fontSize: 13, color: 'var(--ember)', cursor: 'pointer' }}>View</button>
                ))}
                <button type="button" className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => fileRef.current && fileRef.current.click()} disabled={uploading}>{uploading ? 'Uploading…' : 'Upload'}</button>
              </div>
            ) : (
              <button type="button" className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 10px', marginTop: 4 }} onClick={() => fileRef.current && fileRef.current.click()} disabled={uploading}>{uploading ? 'Uploading…' : 'Upload'}</button>
            )}
            <input ref={fileRef} type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={onFile} style={{ display: 'none' }} />
            {uploadError && <div className="form-error" style={{ fontSize: 12, marginTop: 4 }}>{uploadError}</div>}
          </div>
        </div>
      </div>
    </>
  );
}
