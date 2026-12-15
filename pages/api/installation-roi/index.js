import { adminDb } from '../../../lib/firebaseAdmin';
import { withAuth } from '../../../lib/auth';
import { emptyRoi } from '../../../lib/installationRoiMath';

export default withAuth(async (req, res, session) => {
  if (req.method === 'GET') {
    const snap = await adminDb.collection('installationRoi').get();
    const calculations = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return res.status(200).json({ calculations });
  }

  if (req.method === 'POST') {
    if (session.role !== 'Admin') {
      return res.status(403).json({ error: 'Only an administrator can create calculations.' });
    }
    const body = req.body || {};
    const base = emptyRoi();
    const doc = {
      ...base,
      ...body,
      name: String(body.name || '').trim() || 'Untitled calculation',
      createdAt: new Date().toISOString(),
      createdBy: session.email,
      updatedAt: new Date().toISOString(),
      updatedBy: session.email,
    };
    const ref = await adminDb.collection('installationRoi').add(doc);
    return res.status(200).json({ id: ref.id, success: true });
  }

  res.status(405).json({ error: 'Method not allowed.' });
}, { tab: 'installation-roi' });
