import express from 'express';
import multer from 'multer';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { createFAQFromWebpage, createFAQFromSpreadsheet, createFAQFromPicture } from './faq-generator.js';

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const app = express();
const serverPort = parseInt(process.env.PORT || '3000');
const SUPPORTED_LANGUAGES = new Set(['en', 'es', 'fr', 'de', 'pt', 'it', 'ja', 'zh']);

const tempFilesDir = path.join(currentDir, '..', 'uploads');
fs.mkdirSync(tempFilesDir, { recursive: true });

const fileHandler = multer({ 
  dest: tempFilesDir,
  limits: { fileSize: 10 * 1024 * 1024 }
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(currentDir, '..', 'public')));

app.get('/', (_req, res) => {
  res.sendFile(path.join(currentDir, '..', 'public', 'index.html'));
});

app.post('/api/generate-from-url', async (req, res) => {
  const targetUrl = req.body.url;
  const language = SUPPORTED_LANGUAGES.has(req.body.language) ? req.body.language : 'en';
  if (!targetUrl) {
    return res.status(400).json({ error: 'URL parameter missing' });
  }
  
  try {
    const parsedUrl = new URL(targetUrl);
    const generatedFAQ = await createFAQFromWebpage(parsedUrl.href, language);
    res.json({ faq: generatedFAQ });
  } catch (error) {
    console.error('URL processing error:', error);
    res.status(500).json({ error: 'Could not process URL' });
  }
});

app.post('/api/generate-from-excel', fileHandler.single('file'), async (req, res) => {
  const uploadedFile = req.file;
  if (!uploadedFile) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  const language = SUPPORTED_LANGUAGES.has(req.body.language) ? req.body.language : 'en';
  try {
    const generatedFAQ = await createFAQFromSpreadsheet(uploadedFile.path, language);
    fs.unlinkSync(uploadedFile.path);
    res.json({ faq: generatedFAQ });
  } catch (error) {
    console.error('Excel processing error:', error);
    try {
      if (uploadedFile && fs.existsSync(uploadedFile.path)) {
        fs.unlinkSync(uploadedFile.path);
      }
    } catch (cleanupError) {
      console.error('File cleanup error:', cleanupError);
    }
    res.status(500).json({ error: 'Could not process Excel file' });
  }
});

app.post('/api/generate-from-image', fileHandler.single('file'), async (req, res) => {
  const uploadedFile = req.file;
  if (!uploadedFile) {
    return res.status(400).json({ error: 'No image uploaded' });
  }
  const language = SUPPORTED_LANGUAGES.has(req.body.language) ? req.body.language : 'en';
  try {
    const generatedFAQ = await createFAQFromPicture(uploadedFile.path, language);
    fs.unlinkSync(uploadedFile.path);
    res.json({ faq: generatedFAQ });
  } catch (error) {
    console.error('Image processing error:', error);
    try {
      if (uploadedFile && fs.existsSync(uploadedFile.path)) {
        fs.unlinkSync(uploadedFile.path);
      }
    } catch (cleanupError) {
      console.error('File cleanup error:', cleanupError);
    }
    res.status(500).json({ error: 'Could not process image' });
  }
});

app.listen(serverPort, () => {
  console.log(`FAQ Generator available at http://localhost:${serverPort}`);
});
