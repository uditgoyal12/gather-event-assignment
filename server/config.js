import mongoose from 'mongoose';

export const databaseName = 'gather_assignment';
export const appOrigin = process.env.APP_ORIGIN ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : 'http://localhost:3001');

export function connectDatabase() {
  return mongoose.connect(process.env.GATHER_MONGODB_URI || 'mongodb://127.0.0.1:27028', {
    dbName: databaseName,
    serverSelectionTimeoutMS: 5000,
  });
}

