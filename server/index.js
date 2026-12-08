import { createApp } from './app.js';
import { connectDatabase, databaseName } from './config.js';
import { Event, Organization } from './models.js';

try {
  await connectDatabase();
  await Promise.all([Event.init(), Organization.init()]);
  const port = Number(process.env.PORT || 3001);
  createApp().listen(port, process.env.BIND_HOST || '127.0.0.1', () => {
    console.log('Gather API listening on port %s with MongoDB database %s', port, databaseName);
  });
} catch (error) {
  console.error('Gather could not start. Check MongoDB connectivity and configuration.', error.name, error.code || '');
  process.exit(1);
}
