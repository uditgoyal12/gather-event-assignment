import express from 'express';
import multer from 'multer';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { organizations } from './organizations.js';
import { admin } from './admin.js';
import { organizerEvents, publicEvents } from './events.js';
import { fail } from './validation.js';
import { appOrigin } from './config.js';
import { Media } from './models.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: 3 * 1024 * 1024, fields: 0 } });

function imageExtension(buffer) {
  if (buffer.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return 'webp';
  fail('Upload a JPEG, PNG, or WebP image.');
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('X-Frame-Options', 'DENY');
    next();
  });
  app.use('/uploads', express.static('instance/uploads', { maxAge: '7d' }));
  app.use('/api', express.json({ limit: '200kb' }), (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('origin');
    const trusted = [appOrigin];
    if (process.env.NODE_ENV !== 'production') trusted.push('http://127.0.0.1:3001');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && !trusted.includes(origin)) fail('This request origin is not allowed.', 403);
    req.body ??= {};
    next();
  });
  app.use('/api/auth', organizations);
  app.use('/api/admin', admin);
  app.use('/api/events', organizerEvents);
  app.use('/api/public', publicEvents);
  app.get('/api/media/:filename', async (req, res) => {
    if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(req.params.filename)) fail('Image not found.', 404);
    const image = await Media.findById(req.params.filename);
    if (!image) fail('Image not found.', 404);
    res.set('Cache-Control', 'public, max-age=604800, immutable').type(image.contentType).send(image.contents);
  });
  app.post('/api/uploads', upload.single('image'), async (req, res) => {
    if (!req.file) fail('Choose an image.');
    const extension = imageExtension(req.file.buffer);
    const filename = randomBytes(16).toString('hex') + '.' + extension;
    await Media.create({ _id: filename, contents: req.file.buffer, contentType: extension === 'jpg' ? 'image/jpeg' : 'image/' + extension });
    res.status(201).json({ path: '/api/media/' + filename });
  });
  app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found.' }));
  if (existsSync('dist/index.html')) {
    app.use(express.static('dist'));
    app.get('/{*path}', (req, res) => res.sendFile(resolve('dist/index.html')));
  }
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === 11000) return res.status(409).json({ message: 'This email or public link already exists.' });
    if (error instanceof multer.MulterError) return res.status(400).json({ message: 'Upload one image under 3 MB.' });
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ message: status >= 500 ? 'Something went wrong. Please try again.' : error.message });
  });
  return app;
}

