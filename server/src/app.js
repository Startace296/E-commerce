import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import routes from './routes/index.js';
import { requestLog } from './middlewares/requestLog.middleware.js';
import { notFound, errorHandler } from './middlewares/error.middleware.js';
import { env } from './config/env.js';

const app = express();

// Request từ trình duyệt đi qua rewrite của Next.js -> cần tin X-Forwarded-For
// để req.ip là IP thật của người dùng (rate limit dựa vào đó). Xem env.trustProxy.
app.set('trust proxy', env.trustProxy);

app.use(requestLog);
// Header bảo mật cho API (CSP của trang web nằm ở client/security-headers.mjs)
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
