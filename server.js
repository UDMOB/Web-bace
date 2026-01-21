import express from 'express';
import cors from 'cors';
import multer from 'multer';
import dotenv from 'dotenv';
import axios from 'axios';

dotenv.config();

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024 // 20 MB limit (WhatsApp limit for documents is higher, adjust if needed)
  }
});

const PORT = process.env.APP_PORT ? Number(process.env.APP_PORT) : 4000;
const TOKEN = process.env.WHATSAPP_TOKEN || '';
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID || '';

app.use(cors({
  origin: process.env.CORS_ORIGIN || '*'
}));
app.use(express.json());

function assertEnv() {
  if (!TOKEN || !PHONE_NUMBER_ID) {
    throw new Error('Missing WHATSAPP_TOKEN or PHONE_NUMBER_ID environment variables');
  }
}

function sanitizeE164(num) {
  // Keep only digits; assumes caller includes country code
  return String(num || '').replace(/\D/g, '');
}

async function uploadMediaToGraph(fileBuffer, filename, mime) {
  const url = `https://graph.facebook.com/v19.0/${PHONE_NUMBER_ID}/media`;
  const formData = new FormData();
  formData.append('file', new Blob([fileBuffer], { type: mime }), filename);
  formData.append('type', mime);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`
      },
      body: formData
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(`Graph upload error ${res.status}: ${JSON.stringify(data)}`);
    }
    return data.id;
  } catch (err) {
    throw err;
  }
}

async function sendDocumentMessage(recipient, mediaId, caption) {
  const url = `https://graph.facebook.com/v19.0/${PHONE_NUMBER_ID}/messages`;
  const payload = {
    messaging_product: 'whatsapp',
    to: recipient,
    type: 'document',
    document: {
      id: mediaId,
      caption: caption || undefined
    }
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN}`
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Graph send error ${res.status}: ${JSON.stringify(data)}`);
  }
  const msg = data.messages && data.messages[0];
  return msg && msg.id ? msg.id : null;
}

app.post('/send-pdf', upload.single('file'), async (req, res) => {
  try {
    assertEnv();

    const recipient = sanitizeE164(req.body.recipient);
    const caption = req.body.caption || '';
    const file = req.file;

    if (!recipient) {
      return res.status(400).json({ error: 'recipient is required (E.164 digits, include country code)' });
    }
    if (!file) {
      return res.status(400).json({ error: 'file is required (multipart/form-data field name "file")' });
    }
    if (file.mimetype !== 'application/pdf') {
      return res.status(415).json({ error: 'Only application/pdf is supported' });
    }

    const mediaId = await uploadMediaToGraph(file.buffer, file.originalname || 'document.pdf', file.mimetype);
    const messageId = await sendDocumentMessage(recipient, mediaId, caption);

    return res.json({ ok: true, mediaId, messageId });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
});

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
