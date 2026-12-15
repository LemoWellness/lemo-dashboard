// Serves a stored contract file. Auth required.
import { adminDb } from '../../../../lib/firebaseAdmin';
import { withAuth } from '../../../../lib/auth';

export default withAuth(async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  const id = String(req.query.id || '');
  if (!id) return res.status(400).json({ error: 'Missing id.' });

  const ref = adminDb.collection('contracts').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return res.status(404).json({ error: 'Contract not found.' });
  const meta = snap.data();

  const chunks = await ref.collection('chunks').orderBy('i').get();
  const b64 = chunks.docs.map((d) => d.data().data || '').join('');
  const buf = Buffer.from(b64, 'base64');

  const name = String(meta.fileName || 'contract.pdf').replace(/[^\w.\- ]/g, '_');
  res.setHeader('Content-Type', meta.contentType || 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${name}"`);
  res.setHeader('Content-Length', buf.length);
  res.status(200).send(buf);
});
