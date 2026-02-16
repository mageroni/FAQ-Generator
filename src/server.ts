import express from 'express';
import multer from 'multer';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { createFAQFromWebpage, createFAQFromSpreadsheet, createFAQFromPicture } from './faq-generator.js';

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const webApp = express();
const serverPort = parseInt(process.env.PORT || '3000');

const tempFilesDir = path.join(currentDir, '..', 'uploads');
fs.mkdirSync(tempFilesDir, { recursive: true });

const fileHandler = multer({ 
  dest: tempFilesDir,
  limits: { fileSize: 10 * 1024 * 1024 }
});

webApp.use(express.json());
webApp.use(express.urlencoded({ extended: true }));
webApp.use(express.static(path.join(currentDir, '..', 'public')));

webApp.get('/', (_req, res) => {
  res.sendFile(path.join(currentDir, '..', 'public', 'index.html'));
});

webApp.post('/api/generate-from-url', async (req, res) => {
  const targetUrl = req.body.url;
  if (!targetUrl) {
    return res.status(400).json({ error: 'URL parameter missing' });
  }
  
  try {
    const parsedUrl = new URL(targetUrl);
    const generatedFAQ = await createFAQFromWebpage(parsedUrl.href);
    res.json({ faq: generatedFAQ });
  } catch (error) {
    console.error('URL processing error:', error);
    res.status(500).json({ error: 'Could not process URL' });
  }
});

webApp.post('/api/generate-from-excel', fileHandler.single('file'), async (req, res) => {
  const uploadedFile = req.file;
  if (!uploadedFile) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  
  try {
    const generatedFAQ = await createFAQFromSpreadsheet(uploadedFile.path);
    fs.unlinkSync(uploadedFile.path);
    res.json({ faq: generatedFAQ });
  } catch (error) {
    console.error('Excel processing error:', error);
    if (uploadedFile) fs.unlinkSync(uploadedFile.path);
    res.status(500).json({ error: 'Could not process Excel file' });
  }
});

webApp.post('/api/generate-from-image', fileHandler.single('file'), async (req, res) => {
  const uploadedFile = req.file;
  if (!uploadedFile) {
    return res.status(400).json({ error: 'No image uploaded' });
  }
  
  try {
    const generatedFAQ = await createFAQFromPicture(uploadedFile.path);
    fs.unlinkSync(uploadedFile.path);
    res.json({ faq: generatedFAQ });
  } catch (error) {
    console.error('Image processing error:', error);
    if (uploadedFile) fs.unlinkSync(uploadedFile.path);
    res.status(500).json({ error: 'Could not process image' });
  }
});

webApp.listen(serverPort, () => {
  console.log(`FAQ Generator available at http://localhost:${serverPort}`);
});
