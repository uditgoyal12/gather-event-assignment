import { createApp } from './app.js';
import { connectDatabase, databaseName } from './config.js';
import { once } from 'node:events';
import { Event, Organization } from './models.js';

try {
  await connectDatabase();
  await Promise.all([Event.init(), Organization.init()]);
  const port = Number(process.env.PORT || 3001);
  const server = createApp().listen(port, process.env.BIND_HOST || '127.0.0.1');
  await once(server, 'listening');
  console.log('Gather API listening on port %s with MongoDB database %s', port, databaseName);
} catch (error) {
  const hint = error.code === 'EADDRINUSE' ? 'The app port is already in use.' : 'Check MongoDB connectivity and configuration.';
  console.error('Gather could not start. ' + hint, error.name, error.code || '');
  process.exit(1);
}
