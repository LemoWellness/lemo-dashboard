// Signed contracts. Saves to Firebase Storage (what earlier uploads used).
// Falls back to Firestore if Storage is unavailable.
import formidable from 'formidable';
import fs from 'fs';
import crypto from 'crypto';
import { adminDb, adminStorage } from '../../../lib/firebaseAdmin';
import { withAuth } from '../../../lib/auth';

export const config = { api: { bodyParser: false } };

const CHUNK = 400000;

function bucket() {
  const name = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  return name ? adminStorage.bucket(name) : adminStorage.bucket();
}

async function listContracts() {
  const snap = await adminDb.collection('contracts').get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || '')))
    .slice(0, 100);
}

async function saveToStorage(id, original, buf, contentType) {
  const safe = original.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `contracts/${id}-${safe}`;
  const token = crypto.randomUUID();
  const b = bucket();
  const file = b.file(path);
  await file.save(buf, {
    metadata: {
      contentType: contentType || 'application/pdf',
      metadata: { firebaseStorageDownloadTokens: token },
    },
  });
  const url = `https://firebasestorage.googleapis.com/v0/b/${b.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
  return { storagePath: path, url };
}

async function saveToFirestore(id, buf) {
  const b64 = buf.toString('base64');
  const parts = [];
  for (let i = 0; i < b64.length; i += CHUNK) parts.push(b64.slice(i, i + CHUNK));
  const batch = adminDb.batch();
  parts.forEach((part, i) => {
    batch.set(adminDb.collection('contracts').doc(id).collection('chunks').doc(String(i)), { i, data: part });
  });
  await batch.commit();
  return { chunks: parts.length, url: `/api/contracts/${id}/file` };
}

export default withAuth(async (req, res, session) => {
  if (req.method === 'GET') {
    try {
      return res.status(200).json({ contracts: await listContracts() });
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

    if (buf.length > 4 * 1024 * 1024) {
      return res.status(400).json({ error: 'This file is over 4 MB. Export a smaller PDF and try again.' });
    }

    let stored;
    try {
      stored = await saveToStorage(id, original, buf, file.mimetype);
    } catch (storageErr) {
      stored = await saveToFirestore(id, buf);
      stored.storageError = storageErr.message;
    }

    const doc = {
      account: account || 'Unassigned',
      fileName: original,
      contentType: file.mimetype || 'application/pdf',
      size: buf.length,
      url: stored.url,
      storagePath: stored.storagePath || '',
      chunks: stored.chunks || 0,
      uploadedAt: new Date().toISOString(),
      uploadedBy: session?.email || '',
    };
    await adminDb.collection('contracts').doc(id).set(doc);
    return res.status(200).json({ id, ...doc });
  } catch (e) {
    const msg = e.message || 'Upload failed.';
    if (/maxFileSize|max file size|request entity too large|413/i.test(msg)) {
      return res.status(400).json({ error: 'This file is too large. Export a smaller PDF (under 4 MB) and try again.' });
    }
    return res.status(500).json({ error: msg });
  }
});
