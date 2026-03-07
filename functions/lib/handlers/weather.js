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
  getAmbientWeatherDatav2,
  getTomorrowMinutelyPrecipv1,
  refreshTomorrowMinutelyCache,
  __test__: {
    buildTomorrowRequestUrl,
    normalizeTomorrowPayload,
    isFreshCache,
    TOMORROW_CACHE_TTL_MS,
  },
};
