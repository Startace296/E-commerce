import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB() {
  mongoose.connection.on('connected', () =>
    console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`)
  );
  mongoose.connection.on('error', (err) => console.error('MongoDB error:', err.message));
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));

  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
}

export async function disconnectDB() {
  await mongoose.connection.close();
}
