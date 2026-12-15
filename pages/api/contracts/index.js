// Signed contracts. Stores the file in Firestore so upload works without Firebase Storage.
import formidable from 'formidable';
import fs from 'fs';
import { adminDb } from '../../../lib/firebaseAdmin';
import { withAuth } from '../../../lib/auth';

export const config = { api: { bodyParser: false } };

const CHUNK = 400000;

async function listContracts() {
  const snap = await adminDb.collection('contracts').orderBy('uploadedAt', 'desc').limit(100).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), data: undefined }));
}

export default withAuth(async (req, res, session) => {
  if (req.method === 'GET') {
    try {
      const contracts = await listContracts();
      return res.status(200).json({ contracts });
    } catch (e) {
      return res.status(500).json({ error: e.message || 'Could not list contracts.' });
    }
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  try {
    const form = formidable({ maxFileSize: 12 * 1024 * 1024 });
    const [fields, files] = await new Promise((resolve, reject) => {
      form.parse(req, (err, f, fl) => (err ? reject(err) : resolve([f, fl])));
    });
    const file = Array.isArray(files.file) ? files.file[0] : files.file;
    if (!file) return res.status(400).json({ error: 'Choose a file to upload.' });

    const account = String(fields.account || '').trim();
    const original = file.originalFilename || 'contract.pdf';
    const id = adminDb.collection('contracts').doc().id;
    const buf = fs.readFileSync(file.filepath);
    try { fs.unlinkSync(file.filepath); } catch (e) {}

    const b64 = buf.toString('base64');
    const parts = [];
    for (let i = 0; i < b64.length; i += CHUNK) parts.push(b64.slice(i, i + CHUNK));

    const doc = {
      account: account || 'Unassigned',
      fileName: original,
      contentType: file.mimetype || 'application/pdf',
      size: buf.length,
      chunks: parts.length,
      url: `/api/contracts/${id}/file`,
      uploadedAt: new Date().toISOString(),
      uploadedBy: session?.email || '',
    };
    await adminDb.collection('contracts').doc(id).set(doc);
    const batch = adminDb.batch();
    parts.forEach((part, i) => {
      batch.set(adminDb.collection('contracts').doc(id).collection('chunks').doc(String(i)), { i, data: part });
    });
    await batch.commit();

    return res.status(200).json({ id, ...doc });
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Upload failed.' });
  }
});
