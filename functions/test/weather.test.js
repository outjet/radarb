const test = require('node:test');
const assert = require('node:assert/strict');

const { __test__ } = require('../lib/handlers/weather');

test('buildTomorrowRequestUrl includes the fixed Tomorrow.io query', () => {
  const url = __test__.buildTomorrowRequestUrl();

  assert.match(url, /^https:\/\/api\.tomorrow\.io\/v4\/weather\/forecast\?/);
  assert.match(url, /location=41\.48%2C-81\.82/);
  assert.match(url, /timesteps=1m/);
  assert.match(url, /fields=precipitationIntensity%2CprecipitationProbability/);
});

test('normalizeTomorrowPayload keeps only the minutely timeline and location', () => {
  const normalized = __test__.normalizeTomorrowPayload({
    timelines: {
      minutely: [{ time: '2026-03-07T14:52:00Z', values: { precipitationProbability: 0 } }],
      hourly: [{ ignored: true }],
    },
    location: { lat: 41.48, lon: -81.82 },
    ignored: true,
  });

  assert.deepEqual(normalized, {
    timelines: {
      minutely: [{ time: '2026-03-07T14:52:00Z', values: { precipitationProbability: 0 } }],
    },
    location: { lat: 41.48, lon: -81.82 },
  });
});

test('isFreshCache enforces the Tomorrow.io cache TTL', () => {
  const now = 1_000_000;

  assert.equal(__test__.isFreshCache(null, now), false);
  assert.equal(
    __test__.isFreshCache({ cachedAt: now - (__test__.TOMORROW_CACHE_TTL_MS - 1) }, now),
    true
  );
  assert.equal(
    __test__.isFreshCache({ cachedAt: now - __test__.TOMORROW_CACHE_TTL_MS }, now),
    false
  );
});
