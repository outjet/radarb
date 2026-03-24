const axios = require('axios');
const admin = require('firebase-admin');
const { getSecret, handleCors } = require('../core');

const TOMORROW_LOCATION = '41.48,-81.82';
const TOMORROW_TIMESTEPS = '1m';
const TOMORROW_FIELDS = [
  'precipitationIntensity',
  'precipitationProbability',
  'precipitationType',
];
const TOMORROW_CACHE_TTL_MS = 4 * 60 * 1000;
const TOMORROW_CACHE_DOC = 'weatherCache/tomorrowMinutelyPrecipV1';
const TOMORROW_SECRET = 'projects/358874041676/secrets/tomorrow-io-api-key/versions/latest';

async function getWeatherDatav2(req, res) {
  if (handleCors(req, res)) return;
  try {
    const openWeatherMapApiKey = await getSecret(
      'projects/358874041676/secrets/openweathermap/versions/latest'
    );
    const { lat, lng } = req.query;
    const url = `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lng}&exclude=minutely&units=imperial&appid=${openWeatherMapApiKey}`;
    const response = await axios.get(url);
    res.set('Access-Control-Allow-Origin', '*');
    res.json(response.data);
  } catch (error) {
    console.error('Error in getWeatherData:', error);
    res.status(500).send('Error fetching weather data.');
  }
}

async function getNwsForecastSummaryv1(req, res) {
  if (handleCors(req, res)) return;
  try {
    const { lat, lng } = req.query;
    if (!lat || !lng) {
      res.status(400).json({ error: 'Missing lat/lng query parameters' });
      return;
    }

    const headers = {
      Accept: 'application/geo+json',
      'User-Agent': 'RadarB/1.0',
    };

    const pointsRes = await axios.get(`https://api.weather.gov/points/${lat},${lng}`, { headers });
    const forecastUrl = pointsRes.data?.properties?.forecast;
    const hourlyUrl = pointsRes.data?.properties?.forecastHourly;

    if (!forecastUrl || !hourlyUrl) {
      throw new Error('Missing NWS forecast URLs');
    }

    const [forecastRes, hourlyRes] = await Promise.all([
      axios.get(forecastUrl, { headers }),
      axios.get(hourlyUrl, { headers }),
    ]);

    const payload = buildNwsDailyForecastPayload(forecastRes.data, hourlyRes.data, {
      location: pointsRes.data?.properties?.relativeLocation?.properties?.city || 'Home',
      zone: pointsRes.data?.properties?.timeZone || null,
    });

    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=300, s-maxage=300');
    res.json(payload);
  } catch (error) {
    console.error('Error in getNwsForecastSummaryv1:', error);
    res.status(500).json({ error: 'Error fetching NWS forecast summary' });
  }
}

async function getAmbientWeatherDatav2(req, res) {
  if (handleCors(req, res)) return;
  try {
    const applicationKey = await getSecret(
      'projects/358874041676/secrets/ambient-weather-application-key/versions/latest'
    );
    const apiKey = await getSecret(
      'projects/358874041676/secrets/ambient-weather-api-key/versions/latest'
    );
    const API_URL = `https://api.ambientweather.net/v1/devices?applicationKey=${applicationKey}&apiKey=${apiKey}`;
    const response = await axios.get(API_URL);
    res.set('Access-Control-Allow-Origin', '*');
    res.json(response.data);
  } catch (error) {
    console.error('Error in getAmbientWeatherData:', error);
    res.status(500).json({ error: 'Error retrieving Ambient Weather data' });
  }
}

function buildTomorrowRequestUrl() {
  const params = new URLSearchParams({
    location: TOMORROW_LOCATION,
    timesteps: TOMORROW_TIMESTEPS,
    fields: TOMORROW_FIELDS.join(','),
  });
  return `https://api.tomorrow.io/v4/weather/forecast?${params.toString()}`;
}

function normalizeTomorrowPayload(payload) {
  return {
    timelines: {
      minutely: payload?.timelines?.minutely || [],
    },
    location: payload?.location || null,
  };
}

function isFreshCache(cache, now = Date.now()) {
  if (!cache?.cachedAt) return false;
  return now - cache.cachedAt < TOMORROW_CACHE_TTL_MS;
}

async function readTomorrowCache() {
  const snapshot = await admin.firestore().doc(TOMORROW_CACHE_DOC).get();
  if (!snapshot.exists) return null;
  return snapshot.data();
}

async function fetchTomorrowMinutelyForecast() {
  const tomorrowApiKey = await getSecret(TOMORROW_SECRET);
  const response = await axios.get(buildTomorrowRequestUrl(), {
    headers: {
      apikey: tomorrowApiKey,
    },
  });
  const data = normalizeTomorrowPayload(response.data);
  const cachedAt = Date.now();
  const cacheRecord = {
    cachedAt,
    data,
    source: 'tomorrow.io',
    location: TOMORROW_LOCATION,
    timesteps: TOMORROW_TIMESTEPS,
    fields: TOMORROW_FIELDS,
  };
  await admin.firestore().doc(TOMORROW_CACHE_DOC).set(cacheRecord);
  return cacheRecord;
}

async function getTomorrowMinutelyPrecipv1(req, res) {
  if (handleCors(req, res)) return;
  try {
    let cache = await readTomorrowCache();
    if (!isFreshCache(cache)) {
      cache = await fetchTomorrowMinutelyForecast();
    }
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cache-Control', 'public, max-age=120, s-maxage=120');
    res.json({
      cachedAt: cache.cachedAt,
      location: cache.location,
      timesteps: cache.timesteps,
      fields: cache.fields,
      data: cache.data,
    });
  } catch (error) {
    console.error('Error in getTomorrowMinutelyPrecipv1:', error);
    res.status(500).json({ error: 'Error retrieving Tomorrow.io precipitation forecast' });
  }
}

async function refreshTomorrowMinutelyCache() {
  try {
    const cache = await fetchTomorrowMinutelyForecast();
    console.log('Refreshed Tomorrow.io minutely cache at', new Date(cache.cachedAt).toISOString());
    return null;
  } catch (error) {
    console.error('Error refreshing Tomorrow.io minutely cache:', error);
    throw error;
  }
}

module.exports = {
  getWeatherDatav2,
  getNwsForecastSummaryv1,
  getAmbientWeatherDatav2,
  getTomorrowMinutelyPrecipv1,
  refreshTomorrowMinutelyCache,
  __test__: {
    buildNwsDailyForecastPayload,
    buildDailyApparentRange,
    collectHourlyFeelsLike,
    computeFeelsLike,
    parseWindSpeedMph,
    buildTomorrowRequestUrl,
    normalizeTomorrowPayload,
    isFreshCache,
    TOMORROW_CACHE_TTL_MS,
  },
};

function buildNwsDailyForecastPayload(forecastJson, hourlyJson, meta = {}) {
  const allPeriods = forecastJson?.properties?.periods || [];
  const allHourlyPeriods = hourlyJson?.properties?.periods || [];

  const daily = allPeriods
    .filter((period) => period?.isDaytime)
    .slice(0, 5)
    .map((period) => {
      const idx = allPeriods.findIndex((candidate) => candidate?.number === period?.number);
      const sameDayNight =
        idx >= 0
          ? allPeriods.slice(idx + 1, idx + 4).find((candidate) => candidate?.isDaytime === false)
          : null;
      const nextDayPeriod =
        idx >= 0
          ? allPeriods.slice(idx + 1).find((candidate) => candidate?.isDaytime)
          : null;
      const apparent = buildDailyApparentRange({
        dayPeriod: period,
        nightPeriod: sameDayNight,
        nextDayPeriod,
        hourlyPeriods: allHourlyPeriods,
      });

      return {
        name: period?.name || '',
        startTime: period?.startTime || null,
        high: Number.isFinite(Number(period?.temperature)) ? Number(period.temperature) : null,
        low: Number.isFinite(Number(sameDayNight?.temperature))
          ? Number(sameDayNight.temperature)
          : null,
        apparentHigh: apparent.high,
        apparentLow: apparent.low,
        temperatureUnit: period?.temperatureUnit || 'F',
        shortForecast: period?.shortForecast || '',
        icon: period?.icon || '',
      };
    });

  return {
    location: meta.location || 'Home',
    zone: meta.zone || null,
    daily,
    fetchedAt: new Date().toISOString(),
  };
}

function parseWindSpeedMph(windSpeed) {
  if (!windSpeed || typeof windSpeed !== 'string') return 0;
  const first = windSpeed.match(/\d+/);
  return first ? Number(first[0]) : 0;
}

function buildDailyApparentRange({ dayPeriod, nightPeriod, nextDayPeriod, hourlyPeriods }) {
  const dayWindow = collectHourlyFeelsLike(
    hourlyPeriods,
    dayPeriod?.startTime,
    nightPeriod?.startTime || dayPeriod?.endTime
  );
  const nightWindow = collectHourlyFeelsLike(
    hourlyPeriods,
    nightPeriod?.startTime,
    nextDayPeriod?.startTime || nightPeriod?.endTime
  );

  const high = dayWindow.length ? Math.max(...dayWindow) : null;
  const low = nightWindow.length ? Math.min(...nightWindow) : null;

  return {
    high: Number.isFinite(high) ? Math.round(high) : null,
    low: Number.isFinite(low) ? Math.round(low) : null,
  };
}

function collectHourlyFeelsLike(hourlyPeriods, startIso, endIso) {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return [];

  return hourlyPeriods
    .filter((period) => {
      const sampleMs = Date.parse(period?.startTime);
      return Number.isFinite(sampleMs) && sampleMs >= startMs && sampleMs < endMs;
    })
    .map((period) => {
      const tempF = Number(period?.temperature);
      const rh = Number(period?.relativeHumidity?.value);
      const windMph = parseWindSpeedMph(period?.windSpeed);
      return computeFeelsLike(tempF, rh, windMph);
    })
    .filter((value) => Number.isFinite(value));
}

function computeFeelsLike(tempF, rh, windMph) {
  if (!Number.isFinite(tempF)) return tempF;
  const hasWind = Number.isFinite(windMph) && windMph > 2;
  const hasHumidity = Number.isFinite(rh);

  if (tempF <= 50 && hasWind) {
    return (
      35.74 +
      0.6215 * tempF -
      35.75 * Math.pow(windMph, 0.16) +
      0.4275 * tempF * Math.pow(windMph, 0.16)
    );
  }

  if (tempF >= 80 && hasHumidity) {
    return (
      -42.379 +
      2.04901523 * tempF +
      10.14333127 * rh -
      0.22475541 * tempF * rh -
      0.00683783 * tempF * tempF -
      0.05481717 * rh * rh +
      0.00122874 * tempF * tempF * rh +
      0.00085282 * tempF * rh * rh -
      0.00000199 * tempF * tempF * rh * rh
    );
  }

  return tempF;
}
