// Signed contracts. Upload a PDF and list them.
import formidable from 'formidable';
import fs from 'fs';
import { adminDb, adminStorage } from '../../../lib/firebaseAdmin';
import { withAuth } from '../../../lib/auth';

export const config = { api: { bodyParser: false } };

function bucket() {
  const name = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  return name ? adminStorage.bucket(name) : adminStorage.bucket();
}

async function listContracts() {
  const snap = await adminDb.collection('contracts').orderBy('uploadedAt', 'desc').limit(100).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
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

  const form = formidable({ maxFileSize: 15 * 1024 * 1024 });
  const [fields, files] = await new Promise((resolve, reject) => {
    form.parse(req, (err, f, fl) => (err ? reject(err) : resolve([f, fl])));
  });
  const file = Array.isArray(files.file) ? files.file[0] : files.file;
  if (!file) return res.status(400).json({ error: 'Choose a file to upload.' });
  const account = String(fields.account || '').trim();
  const original = file.originalFilename || 'contract.pdf';
  const id = adminDb.collection('contracts').doc().id;
  const path = `contracts/${id}-${original.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  try {
    const b = bucket();
    await b.upload(file.filepath, { destination: path, metadata: { contentType: file.mimetype || 'application/pdf' } });
    const [url] = await b.file(path).getSignedUrl({ action: 'read', expires: '2030-01-01' });
    const doc = {
      account: account || 'Unassigned',
      fileName: original,
      storagePath: path,
      url,
      uploadedAt: new Date().toISOString(),
      uploadedBy: session?.email || '',
    };
    await adminDb.collection('contracts').doc(id).set(doc);
    try { fs.unlinkSync(file.filepath); } catch (e) {}
    return res.status(200).json({ id, ...doc });
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Upload failed. Check that Firebase Storage is enabled for this project.' });
  }
});
