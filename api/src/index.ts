import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { nowIso, type ApiResponse, type HealthStatus } from '@repa/shared';

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  const body: ApiResponse<HealthStatus> = { data: { status: 'ok', timestamp: nowIso() } };
  res.json(body);
});

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
