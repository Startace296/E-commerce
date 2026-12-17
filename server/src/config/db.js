import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';
import { reportError } from '../utils/monitoring.js';

export async function connectDB() {
  mongoose.connection.on('connected', () =>
    logger.info({ host: mongoose.connection.host, db: mongoose.connection.name }, 'Đã kết nối MongoDB')
  );
  mongoose.connection.on('error', (err) =>
    reportError(err, 'Lỗi kết nối MongoDB', { area: 'mongodb' }, { throttleKey: 'mongodb' })
  );
  mongoose.connection.on('disconnected', () => logger.warn('Mất kết nối MongoDB'));

  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
}

export async function disconnectDB() {
  await mongoose.connection.close();
}
