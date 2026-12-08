import { connectDatabase } from '../server/config.js';

let appPromise;

function loadApp() {
  appPromise ??= (async () => {
    if (!process.env.GATHER_MONGODB_URI || !process.env.SESSION_SECRET) throw new Error('Missing hosting configuration');
    const { createApp } = await import('../server/app.js');
    await connectDatabase();
    return createApp();
  })().catch(error => {
    appPromise = undefined;
    throw error;
  });
  return appPromise;
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const path = url.searchParams.get('__gather_route');
  if (path !== null) {
    url.searchParams.delete('__gather_route');
    url.pathname = '/api/' + path.split('/').map(encodeURIComponent).join('/');
    req.url = url.pathname + url.search;
  }
  let app;
  try {
    app = await loadApp();
  } catch (error) {
    console.error('Gather API configuration or database unavailable', error.name);
    return res.status(503).json({ message: 'Gather could not connect to its dedicated database.' });
  }
  return app(req, res);
}
