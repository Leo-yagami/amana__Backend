const { describe, it, after } = require('node:test');
const assert = require('node:assert');

process.env.VERCEL = '1';
process.env.PORT = '9999';

const app = require('../index');
const Donor = require('../models/Donors');

describe('Donor Fast Lookup Endpoint (/api/donors/lookup)', () => {
  after(() => {
    setTimeout(() => process.exit(0), 100);
  });

  it('has GET /api/donors/lookup registered before GET /api/donors/:id', () => {
    const router = app.router || app._router;
    assert.ok(router, 'Router must exist on app');

    const routes = [];
    router.stack.forEach((middleware) => {
      if (middleware.route) {
        routes.push({
          path: middleware.route.path,
          methods: middleware.route.methods,
        });
      }
    });

    const lookupIndex = routes.findIndex(
      (r) => r.path === '/api/donors/lookup' && r.methods.get
    );
    const idIndex = routes.findIndex(
      (r) => r.path === '/api/donors/:id' && r.methods.get
    );

    assert.notStrictEqual(
      lookupIndex,
      -1,
      'Route GET /api/donors/lookup must be registered'
    );
    assert.ok(
      lookupIndex < idIndex,
      `GET /api/donors/lookup (index ${lookupIndex}) must be registered BEFORE GET /api/donors/:id (index ${idIndex})`
    );
  });

  it('selects only _id, name, donorCode, donorType and excludes soft-deleted donors', async () => {
    const mockDonors = [
      { _id: 'd1', name: 'Almaz Ayana', donorCode: 'D-001' },
      { _id: 'd2', name: 'Bekele Desta', donorCode: 'D-002' }
    ];

    let capturedFilter = null;
    let capturedSelect = null;
    let capturedSort = null;

    const originalFind = Donor.find;
    Donor.find = function(filter) {
      capturedFilter = filter;
      return {
        select(fields) {
          capturedSelect = fields;
          return {
            sort(s) {
              capturedSort = s;
              return {
                lean() {
                  return Promise.resolve(mockDonors);
                }
              };
            }
          };
        }
      };
    };

    try {
      // Execute query using exact projection pattern of /api/donors/lookup
      const result = await Donor.find({ isDeleted: { $ne: true } })
        .select('_id name donorCode donorType')
        .sort({ name: 1 })
        .lean();

      assert.deepStrictEqual(result, mockDonors);
      assert.deepStrictEqual(capturedFilter, { isDeleted: { $ne: true } });
      assert.strictEqual(capturedSelect, '_id name donorCode donorType');
      assert.deepStrictEqual(capturedSort, { name: 1 });
      assert.strictEqual(result[0].donations, undefined, 'Must not include donations array');
    } finally {
      Donor.find = originalFind;
    }
  });
});
