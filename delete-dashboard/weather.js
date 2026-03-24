import { createMemoryCache, getCachedOrFetch } from '../lib/cache.js';
import { toLocalTime } from '../lib/time.js';

export function registerWeatherRoutes(app, options) {
  const {
    lat,
    lng,
    timeZone,
    dwmlForecastUrl,
    ndfdSnowUrl,
    ambientWeatherUrl,
    toFiniteOrNull,
    logPoll,
    broadcastSse,
    ttl = {},
  } = options;

  const forecastCache = createMemoryCache(ttl.forecastMs ?? 10 * 60 * 1000);
  const sunCache = createMemoryCache(ttl.sunMs ?? 6 * 60 * 60 * 1000);
  const dwmlCache = createMemoryCache(ttl.dwmlMs ?? 30 * 60 * 1000);
  const ndfdSnowCache = createMemoryCache(ttl.ndfdSnowMs ?? 60 * 60 * 1000);
  const ambientCache = createMemoryCache(ttl.ambientMs ?? 10 * 60 * 1000);
  const minutelyPrecipCache = createMemoryCache(ttl.minutelyPrecipMs ?? 3 * 60 * 1000);
  const nwsAlertsCache = createMemoryCache(ttl.nwsAlertsMs ?? 2 * 60 * 1000);

  let lastAlertSentAt = null;
  let lastAlertEvent = null;

  async function pollNwsAlerts() {
    try {
      const response = await fetch(`https://api.weather.gov/alerts/active?point=${lat},${lng}`, {
        headers: { Accept: 'application/geo+json', 'User-Agent': 'HomeBoard/1.0' },
      });
      if (!response.ok) return;
      const payload = await response.json();
      const features = Array.isArray(payload?.features) ? payload.features : [];
      const alert = buildNwsSevereAlert(features);

      if (alert?.event && (alert.sent !== lastAlertSentAt || alert.event !== lastAlertEvent)) {
        lastAlertSentAt = alert.sent;
        lastAlertEvent = alert.event;
        if (broadcastSse) {
          broadcastSse('weather_alert', { event: alert.event, sent: alert.sent });
        }
      } else if (!alert?.event && lastAlertEvent) {
        lastAlertSentAt = null;
        lastAlertEvent = null;
        if (broadcastSse) {
          broadcastSse('weather_alert', { event: null });
        }
      }
    } catch {
      // Best-effort server-side poll.
    }
  }

  setInterval(pollNwsAlerts, 2 * 60 * 1000);
  pollNwsAlerts();

  app.get('/api/weather', async (_req, res) => {
    try {
      const result = await getCachedOrFetch({
        cache: forecastCache,
        onHit: (cached) => logPoll('weather', `cache hit age_ms=${cached.ageMs}`),
        onMiss: (miss) =>
          logPoll(
            'weather',
            `live daily=${Array.isArray(miss.data?.daily) ? miss.data.daily.length : 0} hourly=${Array.isArray(miss.data?.hourly) ? miss.data.hourly.length : 0}`
          ),
        fetchFresh: async () => {
          const pointsRes = await fetch(`https://api.weather.gov/points/${lat},${lng}`, {
            headers: { Accept: 'application/geo+json' },
          });
          if (!pointsRes.ok) {
            throw new Error(`points lookup failed (${pointsRes.status})`);
          }

          const points = await pointsRes.json();
          const forecastUrl = points?.properties?.forecast;
          const hourlyUrl = points?.properties?.forecastHourly;
          if (!forecastUrl || !hourlyUrl) {
            throw new Error('Missing NWS forecast URLs');
          }

          const [forecastRes, hourlyRes] = await Promise.all([
            fetch(forecastUrl, { headers: { Accept: 'application/geo+json' } }),
            fetch(hourlyUrl, { headers: { Accept: 'application/geo+json' } }),
          ]);

          if (!forecastRes.ok || !hourlyRes.ok) {
            throw new Error(`forecast fetch failed (${forecastRes.status}/${hourlyRes.status})`);
          }

          const [forecastJson, hourlyJson] = await Promise.all([
            forecastRes.json(),
            hourlyRes.json(),
          ]);

          const allPeriods = forecastJson?.properties?.periods || [];
          const allHourlyPeriods = hourlyJson?.properties?.periods || [];
          const dailyPeriods = allPeriods
            .filter((p) => p?.isDaytime)
            .slice(0, 5)
            .map((p) => {
              const idx = allPeriods.findIndex((candidate) => candidate.number === p.number);
              const sameDayNight =
                idx >= 0
                  ? allPeriods
                      .slice(idx + 1, idx + 4)
                      .find((candidate) => candidate?.isDaytime === false)
                  : null;
              const nextDayPeriod =
                idx >= 0
                  ? allPeriods.slice(idx + 1).find((candidate) => candidate?.isDaytime)
                  : null;
              const apparent = buildDailyApparentRange({
                dayPeriod: p,
                nightPeriod: sameDayNight,
                nextDayPeriod,
                hourlyPeriods: allHourlyPeriods,
              });
              return {
                name: p.name,
                startTime: p.startTime,
                high: Number.isFinite(Number(p.temperature)) ? Number(p.temperature) : null,
                low: Number.isFinite(Number(sameDayNight?.temperature))
                  ? Number(sameDayNight.temperature)
                  : null,
                apparentHigh: apparent.high,
                apparentLow: apparent.low,
                temperatureUnit: p.temperatureUnit,
                shortForecast: p.shortForecast,
                icon: p.icon,
              };
            });

          const hourlyPeriods = allHourlyPeriods.slice(0, 24).map((p) => {
            const tempF = Number(p.temperature);
            const rh = Number(p.relativeHumidity?.value);
            const windMph = parseWindSpeedMph(p.windSpeed);
            return {
              startTime: p.startTime,
              temperature: tempF,
              temperatureUnit: p.temperatureUnit,
              feelsLike: Math.round(computeFeelsLike(tempF, rh, windMph)),
              shortForecast: p.shortForecast,
              icon: p.icon,
            };
          });

          return {
            location: points?.properties?.relativeLocation?.properties?.city || 'Home',
            zone: points?.properties?.timeZone || timeZone,
            daily: dailyPeriods,
            hourly: hourlyPeriods,
            fetchedAt: new Date().toISOString(),
          };
        },
      });

      res.json(result.data);
    } catch (error) {
      logPoll('weather', `error: ${error.message}`);
      res.status(500).json({ error: 'Weather unavailable', detail: error.message });
    }
  });

  app.get('/api/sun', async (_req, res) => {
    try {
      const result = await getCachedOrFetch({
        cache: sunCache,
        onHit: (cached) => logPoll('sun', `cache hit age_ms=${cached.ageMs}`),
        onMiss: (miss) =>
          logPoll(
            'sun',
            `live dawn=${miss.data?.dawn || '--'} sunrise=${miss.data?.sunrise || '--'} sunset=${miss.data?.sunset || '--'} dusk=${miss.data?.dusk || '--'}`
          ),
        fetchFresh: async () => {
          const response = await fetch(
            `https://api.sunrise-sunset.org/json?lat=${lat}&lng=${lng}&formatted=0`
          );
          if (!response.ok) {
            throw new Error(`sun endpoint failed (${response.status})`);
          }
          const json = await response.json();
          const results = json?.results;
          if (!results) {
            throw new Error('Sun results missing');
          }

          return {
            dawn: toLocalTime(results.civil_twilight_begin, timeZone),
            sunrise: toLocalTime(results.sunrise, timeZone),
            sunset: toLocalTime(results.sunset, timeZone),
            dusk: toLocalTime(results.civil_twilight_end, timeZone),
            date: new Date().toLocaleDateString('en-US', { timeZone }),
          };
        },
      });

      res.json(result.data);
    } catch (error) {
      logPoll('sun', `error: ${error.message}`);
      res.status(500).json({ error: 'Sun data unavailable', detail: error.message });
    }
  });

  app.get('/api/dwml-forecast', async (_req, res) => {
    try {
      const result = await getCachedOrFetch({
        cache: dwmlCache,
        onHit: (cached) => logPoll('dwml', `cache hit age_ms=${cached.ageMs}`),
        onMiss: (miss) => logPoll('dwml', `live bytes=${miss.data.length}`),
        fetchFresh: async () => {
          const response = await fetch(dwmlForecastUrl);
          if (!response.ok) {
            throw new Error(`dwml fetch failed (${response.status})`);
          }
          return response.text();
        },
      });

      res.type('application/xml').send(result.data);
    } catch (error) {
      logPoll('dwml', `error: ${error.message}`);
      res.status(500).json({ error: 'DWML unavailable', detail: error.message });
    }
  });

  app.get('/api/ndfd-snow', async (_req, res) => {
    try {
      const result = await getCachedOrFetch({
        cache: ndfdSnowCache,
        onHit: (cached) => logPoll('ndfd-snow', `cache hit age_ms=${cached.ageMs}`),
        onMiss: (miss) => logPoll('ndfd-snow', `live bytes=${miss.data.length}`),
        fetchFresh: async () => {
          const response = await fetch(ndfdSnowUrl);
          if (!response.ok) {
            throw new Error(`ndfd snow fetch failed (${response.status})`);
          }
          return response.text();
        },
      });

      res.type('application/xml').send(result.data);
    } catch (error) {
      logPoll('ndfd-snow', `error: ${error.message}`);
      res.status(500).json({ error: 'NDFD snow unavailable', detail: error.message });
    }
  });

  app.get('/api/ambient', async (_req, res) => {
    try {
      const result = await getCachedOrFetch({
        cache: ambientCache,
        onHit: (cached) => logPoll('ambient', `cache hit age_ms=${cached.ageMs}`),
        onMiss: (miss) =>
          logPoll(
            'ambient',
            `live tempf=${miss.data.tempf} feelsLike=${miss.data.feelsLike} windchill=${miss.data.windchill} heatindex=${miss.data.heatindex} wind=${miss.data.windspeedmph}`
          ),
        fetchFresh: async () => {
          if (!ambientWeatherUrl) {
            throw new Error('AMBIENT_WEATHER_URL is not configured');
          }

          const response = await fetch(ambientWeatherUrl, {
            headers: { Accept: 'application/json' },
          });
          if (!response.ok) {
            throw new Error(`ambient fetch failed (${response.status})`);
          }

          const payload = await response.json();
          const first = Array.isArray(payload) ? payload[0] : payload;
          const lastData = first?.lastData || {};
          return {
            tempf: toFiniteOrNull(lastData.tempf),
            feelsLike: toFiniteOrNull(lastData.feelsLike),
            windchill: toFiniteOrNull(lastData.windchill),
            heatindex: toFiniteOrNull(lastData.heatindex ?? lastData.heatindexf),
            windspeedmph: toFiniteOrNull(lastData.windspeedmph),
            fetchedAt: new Date().toISOString(),
          };
        },
      });

      res.json(result.data);
    } catch (error) {
      logPoll('ambient', `error: ${error.message}`);
      if (error.message === 'AMBIENT_WEATHER_URL is not configured') {
        res.status(500).json({ error: 'AMBIENT_WEATHER_URL is not configured' });
        return;
      }
      res.status(500).json({ error: 'Ambient weather unavailable', detail: error.message });
    }
  });

  app.get('/api/minutely-precip', async (_req, res) => {
    try {
      const result = await getCachedOrFetch({
        cache: minutelyPrecipCache,
        onHit: (cached) => logPoll('minutely-precip', `cache hit age_ms=${cached.ageMs}`),
        onMiss: (miss) =>
          logPoll(
            'minutely-precip',
            `live alert=${miss.data?.alert?.status || 'none'} minutes_until=${miss.data?.alert?.minutesUntil ?? 'na'}`
          ),
        fetchFresh: async () => {
          const response = await fetch(
            'https://us-central1-radarb.cloudfunctions.net/getTomorrowMinutelyPrecipv1',
            { headers: { Accept: 'application/json' } }
          );
          if (!response.ok) {
            throw new Error(`minutely precip fetch failed (${response.status})`);
          }

          const payload = await response.json();
          const minutely = Array.isArray(payload?.data?.timelines?.minutely)
            ? payload.data.timelines.minutely
            : [];

          return {
            cachedAt: payload?.cachedAt ?? null,
            location: payload?.location ?? null,
            fetchedAt: new Date().toISOString(),
            alert: buildMinutelyPrecipAlert(minutely),
          };
        },
      });

      res.json(result.data);
    } catch (error) {
      logPoll('minutely-precip', `error: ${error.message}`);
      res.status(500).json({ error: 'Minutely precipitation unavailable', detail: error.message });
    }
  });

  app.get('/api/nws-alerts', async (_req, res) => {
    try {
      const result = await getCachedOrFetch({
        cache: nwsAlertsCache,
        onHit: (cached) => logPoll('nws-alerts', `cache hit age_ms=${cached.ageMs}`),
        onMiss: (miss) =>
          logPoll(
            'nws-alerts',
            `live alert=${miss.data?.alert?.event || 'none'} severity=${miss.data?.alert?.severity || 'na'}`
          ),
        fetchFresh: async () => {
          const response = await fetch(`https://api.weather.gov/alerts/active?point=${lat},${lng}`, {
            headers: { Accept: 'application/geo+json' },
          });
          if (!response.ok) {
            throw new Error(`nws alerts fetch failed (${response.status})`);
          }

          const payload = await response.json();
          const features = Array.isArray(payload?.features) ? payload.features : [];

          return {
            fetchedAt: new Date().toISOString(),
            alert: buildNwsSevereAlert(features),
          };
        },
      });

      res.json(result.data);
    } catch (error) {
      logPoll('nws-alerts', `error: ${error.message}`);
      res.status(500).json({ error: 'NWS alerts unavailable', detail: error.message });
    }
  });
}

function buildMinutelyPrecipAlert(minutely) {
  if (!Array.isArray(minutely) || !minutely.length) return null;

  const nowEntry = minutely[0];
  const nowState = getMinutelyPrecipState(nowEntry);
  if (!nowState.active) {
    for (let i = 1; i < minutely.length; i += 1) {
      const nextState = getMinutelyPrecipState(minutely[i]);
      if (!nextState.active) continue;
      const minutesUntil = getMinutesBetween(nowEntry, minutely[i]);
      if (minutesUntil > 0 && minutesUntil <= 60) {
        return {
          status: 'upcoming',
          minutesUntil,
          type: nextState.type,
          message: `${nextState.type} starting in ${minutesUntil} minute${minutesUntil === 1 ? '' : 's'}`,
        };
      }
      return null;
    }
    return null;
  }

  for (let i = 1; i < minutely.length; i += 1) {
    const nextState = getMinutelyPrecipState(minutely[i]);
    if (nextState.active) continue;
    const minutesUntil = getMinutesBetween(nowEntry, minutely[i]);
    if (minutesUntil > 0 && minutesUntil <= 60) {
      return {
        status: 'active',
        minutesUntil,
        type: nowState.type,
        message: `${nowState.type} ending in ${minutesUntil} minute${minutesUntil === 1 ? '' : 's'}`,
      };
    }
    return {
      status: 'active',
      minutesUntil: null,
      type: nowState.type,
      message: `${nowState.type} active now`,
    };
  }

  return {
    status: 'active',
    minutesUntil: null,
    type: nowState.type,
    message: `${nowState.type} active now`,
  };
}

function getMinutelyPrecipState(entry) {
  const values = entry?.values || {};
  const intensity = Number(values.precipitationIntensity) || 0;
  const probability = Number(values.precipitationProbability) || 0;
  const typeCode = Number(values.precipitationType);
  const typeMap = {
    1: 'Rain',
    2: 'Snow',
    3: 'Freezing rain',
    4: 'Ice pellets',
  };
  const type = typeMap[typeCode] || 'Precipitation';
  const active = typeCode !== 0 && (intensity > 0 || probability >= 25);
  return { active, type };
}

function getMinutesBetween(fromEntry, toEntry) {
  return Math.round((Date.parse(toEntry?.time) - Date.parse(fromEntry?.time)) / 60000);
}

export function buildNwsSevereAlert(features) {
  if (!Array.isArray(features) || !features.length) return null;

  const candidates = features
    .map((feature) => normalizeNwsAlert(feature))
    .filter(Boolean)
    .filter((alert) => isSevereNwsAlert(alert))
    .sort(compareNwsAlerts);

  if (!candidates.length) return null;
  return candidates[0];
}

function normalizeNwsAlert(feature) {
  const props = feature?.properties;
  if (!props || typeof props !== 'object') return null;

  const event = String(props.event || '').trim();
  if (!event) return null;

  const severity = String(props.severity || '').trim() || null;
  const certainty = String(props.certainty || '').trim() || null;
  const urgency = String(props.urgency || '').trim() || null;
  const area = String(props.areaDesc || '').trim() || null;
  const headline = String(props.headline || '').trim() || null;
  const description = String(props.description || '').trim() || null;
  const instruction = String(props.instruction || '').trim() || null;
  const sent = normalizeIso(props.sent);
  const effective = normalizeIso(props.effective);
  const onset = normalizeIso(props.onset);
  const expires = normalizeIso(props.expires);
  const ends = normalizeIso(props.ends);

  const intensity = computeNwsIntensity(event, headline, description);

  return {
    event,
    severity,
    certainty,
    urgency,
    area,
    headline,
    description,
    instruction,
    sent,
    effective,
    onset,
    expires,
    ends,
    intensity,
    message: headline || description || event,
  };
}

function computeNwsIntensity(event, headline, description) {
  const text = `${event} ${headline} ${description}`.toLowerCase();
  const isPds = text.includes('particularly dangerous situation');

  if (event.toLowerCase() === 'tornado warning' || isPds) {
    return 3;
  }
  if (event.toLowerCase() === 'high wind warning') {
    return 1;
  }
  return 2;
}

function isSevereNwsAlert(alert) {
  const event = String(alert?.event || '');
  const severity = String(alert?.severity || '').toLowerCase();
  const certainty = String(alert?.certainty || '').toLowerCase();
  const urgency = String(alert?.urgency || '').toLowerCase();

  const severeEvent =
    /warning$/i.test(event) ||
    /^tornado watch$/i.test(event) ||
    /^severe thunderstorm watch$/i.test(event);
  const severeSeverity = severity === 'severe' || severity === 'extreme';
  const actionableCertainty = certainty === 'observed' || certainty === 'likely';
  const actionableUrgency = urgency === 'immediate' || urgency === 'expected';

  return severeEvent || (severeSeverity && actionableCertainty && actionableUrgency);
}

function compareNwsAlerts(a, b) {
  return (
    rankSeverity(b?.severity) - rankSeverity(a?.severity) ||
    rankUrgency(b?.urgency) - rankUrgency(a?.urgency) ||
    safeTime(b?.sent) - safeTime(a?.sent) ||
    safeTime(b?.effective) - safeTime(a?.effective)
  );
}

function rankSeverity(severity) {
  const value = String(severity || '').toLowerCase();
  if (value === 'extreme') return 4;
  if (value === 'severe') return 3;
  if (value === 'moderate') return 2;
  if (value === 'minor') return 1;
  return 0;
}

function rankUrgency(urgency) {
  const value = String(urgency || '').toLowerCase();
  if (value === 'immediate') return 3;
  if (value === 'expected') return 2;
  if (value === 'future') return 1;
  return 0;
}

function safeTime(value) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeIso(value) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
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
