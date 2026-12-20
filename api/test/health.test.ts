import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiErrorCode, HealthState } from '@repa/shared';
import { startTestServer, type TestContext } from './helpers.js';

describe('GET /api/health', () => {
  let ctx: TestContext;
  before(async () => { ctx = await startTestServer(); });
  after(async () => { await ctx.close(); });

  it('returns ok with an ISO timestamp', async () => {
    const res = await ctx.request('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, HealthState.Ok);
    assert.ok(!Number.isNaN(Date.parse(res.body.data.timestamp)));
  });

  it('returns a NOT_FOUND error envelope for unknown routes', async () => {
    const res = await ctx.request('/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, ApiErrorCode.NotFound);
  });
});
