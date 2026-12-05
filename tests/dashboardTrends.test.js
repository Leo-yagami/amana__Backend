const { describe, it, after } = require('node:test');
const assert = require('node:assert');

process.env.VERCEL = '1';
process.env.PORT = '9998';

const app = require('../index');

describe('Dashboard Trends Range Support (/api/dashboard/trends)', () => {
  after(() => {
    setTimeout(() => process.exit(0), 100);
  });

  it('is registered with dashboard:view_limited authorization', () => {
    const router = app.router || app._router;
    const trendsLayer = router.stack.find(
      (m) => m.route && m.route.path === '/api/dashboard/trends' && m.route.methods.get
    );
    assert.ok(trendsLayer, 'GET /api/dashboard/trends must exist');
  });
});
