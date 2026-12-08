import { createApp } from '../server/app.js';
import { connectDatabase } from '../server/config.js';

let connection;
const app = createApp();

export default async function handler(req, res) {
  try {
    connection ??= connectDatabase().catch(error => {
      connection = undefined;
      throw error;
    });
    await connection;
  } catch (error) {
    console.error('Gather database unavailable', error.name);
    return res.status(503).json({ message: 'Gather could not connect to its dedicated database.' });
  }
  return app(req, res);
}
