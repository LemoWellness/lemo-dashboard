import { adminDb } from '../../../lib/firebaseAdmin';
import { withAuth } from '../../../lib/auth';

export default withAuth(async (req, res, session) => {
  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Missing id.' });
  const ref = adminDb.collection('installationRoi').doc(String(id));
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: 'Calculation not found.' });
  const current = { id: snap.id, ...snap.data() };

  if (req.method === 'GET') return res.status(200).json({ calculation: current });
  if (session.role !== 'Admin') return res.status(403).json({ error: 'Only an administrator can change calculations.' });

  if (req.method === 'PUT') {
    const body = req.body || {};
    const incoming = { ...body };
    delete incoming.id;
    const next = { ...current, ...incoming, updatedAt: new Date().toISOString(), updatedBy: session.email };
    delete next.id;
    await ref.set(next, { merge: false });
    return res.status(200).json({ success: true });
  }

  if (req.method === 'DELETE') {
    await ref.delete();
    return res.status(200).json({ success: true });
  }

  res.status(405).json({ error: 'Method not allowed.' });
}, { tab: 'installation-roi' });
