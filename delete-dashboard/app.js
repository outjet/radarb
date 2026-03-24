import { getJson as getJsonRequest } from './modules/api.js';
import { createStorage } from './modules/storage.js';
import { createEventsFeature } from './modules/events.js';
import { createRadarFeature } from './modules/radar.js';
import { createWeatherFeature } from './modules/weather.js';
import { createHaPanelsFeature } from './modules/ha-panels.js';
import { createHaCardConfigs } from './modules/ha-card-configs.js';
import { createHaTelemetryStore } from './modules/ha-store.js';

const radarTiles = [
  {
    label: 'CLE Radar',
    src: 'https://cdn.tegna-media.com/wkyc/weather/myownradar/comp/880x495/cleveland15.gif',
  },
  {
    label: 'WJW Radar',
    src: 'https://media.psg.nexstardigital.net/WJW/weather/west.jpg',
  },
  {
    label: 'Accu Mosaic',
    src: 'https://sirocco.accuweather.com/nx_mosaic_640x480_public/sir/inmsiroh_.gif',
  },
  {
    label: 'GOES16',
    src: 'https://cdn.star.nesdis.noaa.gov/GOES16/ABI/SECTOR/cgl/GEOCOLOR/GOES16-CGL-GEOCOLOR-600x600.gif',
  },
];

const garageChip = document.getElementById('garage-chip');
const tankAlertGroupEl = document.getElementById('tank-alert-group');
const clockEl = document.getElementById('clock');
const haLiveChipEl = document.getElementById('ha-live-chip');
const ambientTempEl = document.getElementById('ambient-temp');
const ambientFeelsEl = document.getElementById('ambient-feels');
const ambientApparentGroupEl = document.getElementById('ambient-apparent-group');
const eventsListEl = document.getElementById('events-list');
const eventsCacheIndicatorEl = document.getElementById('events-cache-indicator');
const dailyGridEl = document.getElementById('daily-grid');
const radarGridEl = document.getElementById('radar-grid');
const washerFinishCardEl = document.getElementById('washer-finish-card');
const washerFinishStatusEl = document.getElementById('washer-finish-status');
const washerCountdownEl = document.getElementById('washer-countdown');
const washerFinishTimeEl = document.getElementById('washer-finish-time');
const steamReadyCardEl = document.getElementById('steam-ready-card');
const steamReadyValueEl = document.getElementById('steam-ready-value');
const steamReadyDetailEl = document.getElementById('steam-ready-detail');
const washerStatusCardEl = document.getElementById('washer-status-card');
const washerStatusEl = document.getElementById('washer-status');
const washerStatusTimeEl = document.getElementById('washer-status-time');
const tankEmptyCardEl = document.getElementById('tank-empty-card');
const tankEmptyValueEl = document.getElementById('tank-empty-value');
const tankEmptyDetailEl = document.getElementById('tank-empty-detail');
const tankCleanCardEl = document.getElementById('tank-clean-card');
const tankCleanTitleEl = document.getElementById('tank-clean-title');
const tankCleanDetailEl = document.getElementById('tank-clean-detail');
const brewActiveCardEl = document.getElementById('brew-active-card');
const brewActiveValueEl = document.getElementById('brew-active-value');
const brewActiveDetailEl = document.getElementById('brew-active-detail');
const standbyCountdownCardEl = document.getElementById('standby-countdown-card');
const standbyCountdownValueEl = document.getElementById('standby-countdown-value');
const standbyCountdownDetailEl = document.getElementById('standby-countdown-detail');
const ringMotionCardEl = document.getElementById('ring-motion-card');
const ringMotionValueEl = document.getElementById('ring-motion-value');
const ringMotionDetailEl = document.getElementById('ring-motion-detail');
const precipAlertCardEl = document.getElementById('precip-alert-card');
const precipAlertTitleEl = document.getElementById('precip-alert-title');
const precipAlertDetailEl = document.getElementById('precip-alert-detail');
const nwsAlertCardEl = document.getElementById('nws-alert-card');
const nwsAlertTitleEl = document.getElementById('nws-alert-title');
const nwsAlertDetailEl = document.getElementById('nws-alert-detail');
const batteryAlertCardEl = document.getElementById('battery-alert-card');
const batteryAlertTitleEl = document.getElementById('battery-alert-title');
const batteryAlertDetailEl = document.getElementById('battery-alert-detail');
const serviceAlertCardEl = document.getElementById('service-alert-card');
const serviceAlertTitleEl = document.getElementById('service-alert-title');
const serviceAlertDetailEl = document.getElementById('service-alert-detail');
const litterWasteCardEl = document.getElementById('litter-waste-card');
const litterWasteValueEl = document.getElementById('litter-waste-value');
const litterWasteDetailEl = document.getElementById('litter-waste-detail');
const litterFillCardEl = document.getElementById('litter-fill-card');
const litterFillValueEl = document.getElementById('litter-fill-value');
const litterFillDetailEl = document.getElementById('litter-fill-detail');
const peanutSummaryCardEl = document.getElementById('peanut-summary-card');
const peanutWeightValueEl = document.getElementById('peanut-weight-value');
const peanutSummaryDetailEl = document.getElementById('peanut-summary-detail');
const recentIncidentsTitleEl = document.getElementById('recent-incidents-title');
const recentIncidentsEmptyEl = document.getElementById('recent-incidents-empty');
const recentIncidentsContentEl = document.getElementById('recent-incidents-content');
const recentIncidentsHeadlineEl = document.getElementById('recent-incidents-headline');
const recentIncidentsSummaryEl = document.getElementById('recent-incidents-summary');
const recentIncidentsTimeDetailEl = document.getElementById('recent-incidents-time-detail');
const sunLineEl = document.getElementById('sun-line');
const sunDotEl = document.getElementById('sun-dot');
const sunCountdownEl = document.getElementById('sun-countdown');
const sunTickEls = {
  dawn: document.getElementById('sun-tick-dawn'),
  sunrise: document.getElementById('sun-tick-sunrise'),
  sunset: document.getElementById('sun-tick-sunset'),
  dusk: document.getElementById('sun-tick-dusk'),
};

const sunEls = {
  dawn: document.getElementById('sun-dawn'),
  sunrise: document.getElementById('sun-sunrise'),
  sunset: document.getElementById('sun-sunset'),
  dusk: document.getElementById('sun-dusk'),
};

let currentSun = null;
const EVENTS_CACHE_KEY = 'homeboard_events_cache_v1';
const DWML_OVERLAY_CACHE_KEY = 'homeboard_dwml_overlay_v1';
const HA_SENSOR_CACHE_KEY = 'homeboard_ha_cache_v1';
const DOOR_ALERT_WINDOW_SECONDS = 3 * 60;
const WASHER_STATUS_STALE_MS = 3 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const WASHER_ACTIVE_STATES = new Set([
  'detecting',
  'running',
  'rinse_hold',
  'prewash',
  'drying',
  'spinning',
  'refreshing',
  'frozen_prevent_pause',
  'add_drain',
  'rinsing',
  'detergent_amount',
  'initial',
  'frozen_prevent_initial',
  'pause',
  'frozen_prevent_running',
  'reserved',
]);
const WASHER_INACTIVE_STATES = new Set(['power_off', 'end', 'error']);
const DWML_DEBUG = new URLSearchParams(window.location.search).get('debugDwml') === '1';
const dayOverlayCharts = [];
let dwmlOverlayByDay = new Map();
let lastHoverLogKey = '';
let lastWeatherPayload = null;
let haTelemetryRefreshTimer = null;
let lastHaConnected = null;
const haCardState = { lastAlertCount: 0 };
let recentIncidents = [];
let recentIncidentIndex = 0;
let recentIncidentRotationTimer = null;
let recentIncidentTransitionTimer = null;
let recentIncidentsRefreshTimer = null;

const storage = createStorage({
  eventsCacheKey: EVENTS_CACHE_KEY,
  dwmlOverlayCacheKey: DWML_OVERLAY_CACHE_KEY,
  haSensorCacheKey: HA_SENSOR_CACHE_KEY,
});
const haStore = createHaTelemetryStore({
  readPersisted: () => storage.readHaTelemetryCache(),
  writePersisted: (state) => storage.writeHaTelemetryCache(state),
});

const eventsFeature = createEventsFeature({
  eventsListEl,
  eventsCacheIndicatorEl,
  getJson: getJsonRequest,
  readEventsCache: () => storage.readEventsCache(),
  writeEventsCache: (events) => storage.writeEventsCache(events),
});

const radarFeature = createRadarFeature({
  radarGridEl,
  radarTiles,
});

const weatherFeature = createWeatherFeature({
  getJson: getJsonRequest,
  renderDaily,
  renderSun,
  renderPrecipAlert,
  renderNwsAlert,
  dailyGridEl,
});

const haPanelsFeature = createHaPanelsFeature({
  getJson: getJsonRequest,
  haStore,
  maybePlayRingDing,
});

const haCardConfigs = createHaCardConfigs({
  elements: {
    steamReadyCardEl,
    steamReadyValueEl,
    steamReadyDetailEl,
    washerStatusCardEl,
    washerStatusEl,
    washerStatusTimeEl,
    tankEmptyCardEl,
    tankEmptyValueEl,
    tankEmptyDetailEl,
    tankCleanCardEl,
    tankCleanTitleEl,
    tankCleanDetailEl,
    brewActiveCardEl,
    brewActiveValueEl,
    brewActiveDetailEl,
    standbyCountdownCardEl,
    standbyCountdownValueEl,
    standbyCountdownDetailEl,
    ringMotionCardEl,
    ringMotionValueEl,
    ringMotionDetailEl,
    batteryAlertCardEl,
    batteryAlertTitleEl,
    batteryAlertDetailEl,
    serviceAlertCardEl,
    serviceAlertTitleEl,
    serviceAlertDetailEl,
    litterWasteCardEl,
    litterWasteValueEl,
    litterWasteDetailEl,
    litterFillCardEl,
    litterFillValueEl,
    litterFillDetailEl,
    peanutSummaryCardEl,
    peanutWeightValueEl,
    peanutSummaryDetailEl,
  },
  state: haCardState,
  constants: {
    doorAlertWindowSeconds: DOOR_ALERT_WINDOW_SECONDS,
    washerStatusStaleMs: WASHER_STATUS_STALE_MS,
    hourMs: HOUR_MS,
  },
  utils: {
    formatStatusLabel,
    formatStatusTime,
    parseEventDate,
    shortLabel,
    formatHhMmAgo,
    formatRelativeAgo,
    isWithinLastHours,
    getWasherStatusMeta,
  },
});

init();

function init() {
  renderRadarTiles();
  renderEventsFromCache();
  loadCachedDwmlOverlay();
  connectRealtimeStream();
  initPageWatchdog();
  refreshAll();
  setInterval(refreshGarage, 30 * 1000);
  setInterval(refreshEvents, 5 * 60 * 1000);
  setInterval(refreshRecentIncidents, 3 * 60 * 1000);
  setInterval(refreshAmbient, 10 * 60 * 1000);
  setInterval(refreshWeatherAndSun, 10 * 60 * 1000);
  setInterval(refreshPrecipAlert, 3 * 60 * 1000);
  setInterval(refreshDwmlOverlay, 30 * 60 * 1000);
  setInterval(refreshHaTelemetry, 15 * 1000);
  setInterval(refreshRadarTiles, 3 * 60 * 1000);
  setInterval(updateSunTrack, 60 * 1000);
  setInterval(updateSunCountdown, 1000);
  setInterval(renderHaTelemetryPanels, 1000);
  setInterval(updateClock, 1000);
  haStore.subscribe(() => {
    renderHaTelemetryPanels();
  });
  renderHaTelemetryPanels();
  updateClock();
}

async function refreshAll() {
  await Promise.all([
    refreshGarage(),
    refreshEvents(),
    refreshRecentIncidents(),
    refreshAmbient(),
    refreshWeatherAndSun(),
    refreshPrecipAlert(),
    refreshDwmlOverlay(),
    refreshHaTelemetry(),
    refreshRadarTiles(),
  ]);
}

async function refreshGarage() {
  try {
    const data = await getJson('/api/garage');
    setGarageChip(data.status || 'unknown');
  } catch (error) {
    console.error('[refresh-garage] error:', error);
    setGarageChip('unknown');
  }
}

async function refreshEvents() {
  return eventsFeature.refreshEvents();
}

async function refreshRecentIncidents() {
  try {
    const data = await getJson('/api/recent-incidents');
    recentIncidentsTitleEl.textContent = data?.title || 'Recent incidents';
    recentIncidents = Array.isArray(data?.incidents) ? data.incidents : [];
    recentIncidentIndex = 0;
    clearRecentIncidentTimers();

    if (!recentIncidents.length) {
      renderRecentIncidentsEmpty('No recent incidents');
      return;
    }

    renderRecentIncident(recentIncidents[0], true);

    if (recentIncidents.length > 1) {
      recentIncidentRotationTimer = setInterval(() => {
        const nextIndex = (recentIncidentIndex + 1) % recentIncidents.length;
        transitionRecentIncident(nextIndex);
      }, 4 * 1000);
    }
  } catch (error) {
    console.error('[refresh-recent-incidents] error:', error);
    clearRecentIncidentTimers();
    renderRecentIncidentsEmpty('Incidents unavailable');
  }
}

function transitionRecentIncident(nextIndex) {
  if (!recentIncidents[nextIndex]) return;
  recentIncidentsContentEl.classList.remove('incident-visible');
  recentIncidentsContentEl.classList.add('incident-hidden');
  clearTimeout(recentIncidentTransitionTimer);
  recentIncidentTransitionTimer = setTimeout(() => {
    recentIncidentIndex = nextIndex;
    renderRecentIncident(recentIncidents[nextIndex]);
  }, 300);
}

function renderRecentIncident(incident, immediate = false) {
  recentIncidentsHeadlineEl.textContent = buildIncidentHeadline(incident);
  recentIncidentsSummaryEl.textContent = incident?.summary || 'No summary';
  const timeDetail = formatIncidentTimestamp(incident?.timestamp);
  if (timeDetail !== '--') {
    recentIncidentsTimeDetailEl.textContent = timeDetail;
    recentIncidentsTimeDetailEl.hidden = false;
  } else {
    recentIncidentsTimeDetailEl.textContent = '';
    recentIncidentsTimeDetailEl.hidden = true;
  }
  recentIncidentsContentEl.hidden = false;
  recentIncidentsEmptyEl.hidden = true;
  recentIncidentsContentEl.classList.remove('incident-hidden');
  if (immediate) {
    recentIncidentsContentEl.classList.add('incident-visible');
    return;
  }
  requestAnimationFrame(() => {
    recentIncidentsContentEl.classList.add('incident-visible');
  });
}

function buildIncidentHeadline(incident) {
  const relativeTime = formatIncidentRelativeTimestamp(incident?.timestamp);
  const nature = String(incident?.nature || 'Incident').trim();
  const location = String(incident?.location || '').trim();
  return [relativeTime, nature, location].filter(Boolean).join(' - ');
}

function formatIncidentRelativeTimestamp(value) {
  const parsed = parseIncidentTimestamp(value);
  if (!Number.isFinite(parsed.getTime())) return '';

  const elapsedMs = Date.now() - parsed.getTime();
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return '';

  const totalMinutes = Math.floor(elapsedMs / (60 * 1000));
  if (totalMinutes < 1) return 'now';
  if (totalMinutes < 60) return `${totalMinutes}m ago`;

  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) return `${totalHours}h ago`;

  const totalDays = Math.floor(totalHours / 24);
  return `${totalDays}d ago`;
}

function renderRecentIncidentsEmpty(message) {
  recentIncidentsContentEl.hidden = true;
  recentIncidentsEmptyEl.hidden = false;
  recentIncidentsEmptyEl.textContent = message;
}

function clearRecentIncidentTimers() {
  clearInterval(recentIncidentRotationTimer);
  clearTimeout(recentIncidentTransitionTimer);
  recentIncidentRotationTimer = null;
  recentIncidentTransitionTimer = null;
}

function formatIncidentTimestamp(value) {
  const parsed = parseIncidentTimestamp(value);
  if (!Number.isFinite(parsed.getTime())) return value;
  return parsed.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function parseIncidentTimestamp(value) {
  if (!value) return new Date(Number.NaN);

  const raw = String(value).trim();
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const direct = new Date(normalized);
  if (Number.isFinite(direct.getTime())) return direct;

  const withoutZoneAbbrev = normalized.replace(/\s+(ET|EST|EDT|CT|CST|CDT|MT|MST|MDT|PT|PST|PDT)$/i, '');
  const fallback = new Date(withoutZoneAbbrev);
  if (Number.isFinite(fallback.getTime())) return fallback;

  return new Date(Number.NaN);
}

async function refreshAmbient() {
  try {
    const data = await getJson('/api/ambient');
    const tempf = Number(data?.tempf);
    const windChill = Number(data?.windchill);
    const heatIndex = Number(data?.heatindex);
    const feelsLike = Number(data?.feelsLike);
    const windMph = Number(data?.windspeedmph);
    const apparent = pickAmbientApparent({ tempf, windChill, heatIndex, feelsLike, windMph });
    const hasMeaningfulApparent =
      Number.isFinite(apparent) &&
      Number.isFinite(tempf) &&
      Math.abs(apparent - tempf) >= 1;

    ambientTempEl.textContent = Number.isFinite(tempf) ? `${Math.round(tempf)}\u00b0` : '--';
    if (hasMeaningfulApparent) {
      ambientFeelsEl.textContent = `${Math.round(apparent)}\u00b0`;
      ambientApparentGroupEl.hidden = false;
    } else {
      ambientFeelsEl.textContent = '--';
      ambientApparentGroupEl.hidden = true;
    }
    if (ambientFeelsEl.textContent === '--') {
      ambientApparentGroupEl.hidden = true;
    }
  } catch (error) {
    console.error('[refresh-ambient] error:', error);
    ambientTempEl.textContent = '--';
    ambientFeelsEl.textContent = '--';
    ambientApparentGroupEl.hidden = true;
  }
}

async function refreshDwmlOverlay() {
  try {
    const response = await fetch('/api/dwml-forecast', { cache: 'no-store' });
    if (!response.ok) throw new Error(`DWML fetch failed (${response.status})`);
    const xmlText = await response.text();
    const parsed = parseDwmlOverlay(xmlText);
    dwmlOverlayByDay = parsed;
    cacheDwmlOverlay(xmlText);
    if (lastWeatherPayload) {
      renderDaily(lastWeatherPayload);
    } else {
      renderDailyOverlays();
    }
  } catch (error) {
    console.error('[refresh-dwml] error:', error);
    if (!dwmlOverlayByDay.size) {
      const cachedXml = readCachedDwmlOverlay();
      if (!cachedXml) return;
      dwmlOverlayByDay = parseDwmlOverlay(cachedXml);
      if (lastWeatherPayload) {
        renderDaily(lastWeatherPayload);
      } else {
        renderDailyOverlays();
      }
    }
  }
}

async function refreshWeatherAndSun() {
  return weatherFeature.refreshWeatherAndSun();
}

async function refreshPrecipAlert() {
  return weatherFeature.refreshPrecipAlert();
}

function renderPrecipAlert(payload) {
  const alert = payload?.alert;
  if (!alert?.message) {
    precipAlertCardEl.hidden = true;
    precipAlertCardEl.classList.remove('precip-upcoming', 'precip-active', 'attention');
    return;
  }

  const typeLabel = String(alert.type || 'Precipitation');
  const isActive = alert.status === 'active';
  precipAlertCardEl.hidden = false;
  precipAlertCardEl.classList.toggle('precip-upcoming', !isActive);
  precipAlertCardEl.classList.toggle('precip-active', isActive);
  precipAlertCardEl.classList.toggle('attention', isActive);
  precipAlertTitleEl.textContent = isActive ? `${typeLabel} active` : `${typeLabel} incoming`;
  precipAlertDetailEl.textContent = alert.message;
}

function renderNwsAlert(payload) {
  const alert = payload?.alert;
  if (!alert?.event) {
    nwsAlertCardEl.hidden = true;
    nwsAlertCardEl.classList.remove('attention', 'intensity-1', 'intensity-2', 'intensity-3');
    return;
  }

  nwsAlertCardEl.hidden = false;
  nwsAlertCardEl.classList.remove('intensity-1', 'intensity-2', 'intensity-3');
  const intensity = Number(alert.intensity) || 2;
  nwsAlertCardEl.classList.add(`intensity-${intensity}`);

  if (intensity >= 2) {
    nwsAlertCardEl.classList.add('attention');
  } else {
    nwsAlertCardEl.classList.remove('attention');
  }

  nwsAlertTitleEl.textContent = alert.event;
  nwsAlertDetailEl.textContent = buildNwsAlertDetail(alert);
}

function buildNwsAlertDetail(alert) {
  const parts = [];
  if (alert.area) parts.push(alert.area);
  if (alert.expires) {
    parts.push(
      `Until ${new Date(alert.expires).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      })}`
    );
  }
  if (!parts.length && alert.message) return String(alert.message);
  return parts.join(' • ');
}

function renderDaily(weather) {
  lastWeatherPayload = weather || null;
  const daily = weather?.daily || [];
  if (!daily.length) {
    dailyGridEl.innerHTML = '<div class="empty">No forecast periods.</div>';
    return;
  }

  dailyGridEl.innerHTML = daily
    .map((d, index) => {
      const dayKey = dayKeyFromIso(d.startTime);
      const tempDisplay = formatDailyRangeDisplay(d);
      return `
      <article class="day-card">
        <div class="day-overlay">
          <canvas id="day-overlay-sky-${index}" class="day-overlay-sky"></canvas>
          <canvas id="day-overlay-line-${index}" class="day-overlay-line"></canvas>
          <canvas id="day-overlay-ticks-${index}" class="day-overlay-ticks"></canvas>
        </div>
        <div class="day-content" data-day-key="${escapeHtml(dayKey)}" data-overlay-index="${index}">
          <div class="day-name">${escapeHtml(d.name)}</div>
          <div class="day-temp">${tempDisplay}</div>
          <div class="day-summary">${escapeHtml(d.shortForecast || '')}</div>
        </div>
      </article>`;
    })
    .join('');
  renderDailyOverlays();
}

function renderDailyOverlays() {
  destroyDailyOverlayCharts();
  if (!window.Chart) return;

  const dayContents = dailyGridEl.querySelectorAll('.day-content[data-overlay-index][data-day-key]');
  dayContents.forEach((content) => {
    const index = Number(content.getAttribute('data-overlay-index'));
    const dayKey = content.getAttribute('data-day-key');
    if (!Number.isFinite(index) || !dayKey) return;

    const lineCanvas = document.getElementById(`day-overlay-line-${index}`);
    const skyCanvas = document.getElementById(`day-overlay-sky-${index}`);
    const ticksCanvas = document.getElementById(`day-overlay-ticks-${index}`);
    if (!lineCanvas || !skyCanvas || !ticksCanvas) return;

    const sourceBucket = dwmlOverlayByDay.get(dayKey);
    const bucket = getDisplayBucketForDay(dayKey, sourceBucket);
    if (!bucket || !bucket.labels.length) return;

    const lineChart = new Chart(lineCanvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: bucket.labels,
        datasets: [
          {
            label: 'Temperature',
            data: bucket.temp,
            borderColor: 'rgba(255,208,122,0.9)',
            borderWidth: 2.25,
            tension: 0.35,
            pointRadius: 0,
          },
          {
            label: 'Heat Index',
            data: bucket.heatIndex,
            borderColor: 'rgba(255, 110, 110, 0.95)',
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 0,
            spanGaps: false,
          },
          {
            label: 'Wind Chill',
            data: bucket.windChill,
            borderColor: 'rgba(92, 171, 255, 0.95)',
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 0,
            spanGaps: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        onHover(_event, activeElements) {
          if (!activeElements?.length) return;
          const idx = activeElements[0].index;
          const local = bucket.localTimes?.[idx] || '';
          const z = bucket.utcTimes?.[idx] || '';
          const temp = Number(bucket.temp?.[idx]);
          const feels = Number(bucket.feels?.[idx]);
          const key = `line|${z}|${temp}|${feels}`;
          if (key === lastHoverLogKey) return;
          lastHoverLogKey = key;
          console.log('[day-hover]', {
            chart: 'temperature',
            local,
            z,
            tempF: Number.isFinite(temp) ? temp : null,
            feelsLikeF: Number.isFinite(feels) ? feels : null,
          });
        },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            displayColors: false,
            callbacks: {
              title(items) {
                const idx = items?.[0]?.dataIndex ?? 0;
                const local = bucket.localTimes?.[idx] || items?.[0]?.label || '';
                const z = bucket.utcTimes?.[idx] || '';
                return z ? `${local} (${z})` : local;
              },
              label(context) {
                const val = Number(context.parsed?.y);
                if (!Number.isFinite(val)) return null;
                return `${context.dataset.label}: ${Math.round(val)}\u00b0`;
              },
            },
          },
        },
        scales: {
          x: { display: false },
          y: { display: false, min: -10, max: 100 },
        },
      },
    });

    const ticksChart = new Chart(ticksCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: bucket.labels,
        datasets: [
          tickDataset('Rain', bucket.weather.rain, 'rgba(69, 214, 95, 0.62)'),
          tickDataset('Snow', bucket.weather.snow, 'rgba(255, 255, 255, 0.85)'),
          tickDataset('Sleet', bucket.weather.sleet, 'rgba(157, 130, 255, 0.62)'),
          tickDataset('Frz Rain', bucket.weather.freezingRain, 'rgba(255, 143, 143, 0.62)'),
        ],
      },
      plugins: [createThunderUnderlinePlugin(bucket.weather.thunder)],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        onHover(_event, activeElements) {
          if (!activeElements?.length) return;
          const idx = activeElements[0].index;
          const local = bucket.localTimes?.[idx] || '';
          const z = bucket.utcTimes?.[idx] || '';
          const rain = Number(bucket.weather?.rain?.[idx] || 0);
          const snow = Number(bucket.weather?.snow?.[idx] || 0);
          const sleet = Number(bucket.weather?.sleet?.[idx] || 0);
          const freezingRain = Number(bucket.weather?.freezingRain?.[idx] || 0);
          const thunder = Number(bucket.weather?.thunder?.[idx] || 0);
          const key = `ticks|${z}|${rain}|${snow}|${sleet}|${freezingRain}|${thunder}`;
          if (key === lastHoverLogKey) return;
          lastHoverLogKey = key;
          console.log('[day-hover]', {
            chart: 'precip',
            local,
            z,
            rain,
            snow,
            sleet,
            freezingRain,
            thunder,
          });
        },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            callbacks: {
              title(items) {
                const idx = items?.[0]?.dataIndex ?? 0;
                const local = bucket.localTimes?.[idx] || items?.[0]?.label || '';
                const z = bucket.utcTimes?.[idx] || '';
                return z ? `${local} (${z})` : local;
              },
              label(context) {
                const val = Number(context.parsed?.y);
                if (!Number.isFinite(val) || val <= 0) return null;
                return `${context.dataset.label}: ${Math.round(val)}%`;
              },
              afterBody(items) {
                const idx = items?.[0]?.dataIndex ?? -1;
                if (idx < 0) return [];
                const thunder = Number(bucket.weather?.thunder?.[idx] || 0);
                return thunder >= 40 ? [`Thunder: ${Math.round(thunder)}%`] : [];
              },
            },
          },
        },
        scales: {
          x: { display: false, stacked: false },
          y: { display: false, min: 0, max: 100, stacked: false },
        },
      },
    });

    const skyChart = new Chart(skyCanvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: bucket.labels,
        datasets: [],
      },
      plugins: [createDaylightSkyPlugin(bucket)],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        events: [],
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false },
        },
        scales: {
          x: { display: false },
          y: { display: false, min: 0, max: 100 },
        },
      },
    });

    dayOverlayCharts.push(lineChart, ticksChart, skyChart);
  });
}

function destroyDailyOverlayCharts() {
  while (dayOverlayCharts.length) {
    const chart = dayOverlayCharts.pop();
    chart?.destroy?.();
  }
}

function getDisplayBucketForDay(dayKey, bucket) {
  if (!bucket || !bucket.labels?.length) return bucket;

  const now = new Date();
  const todayKey = dayKeyFromDate(now);
  if (dayKey !== todayKey) return bucket;

  const cutoff = new Date(now.getTime());
  cutoff.setMinutes(0, 0, 0);
  if (now.getMinutes() >= 40) {
    cutoff.setHours(cutoff.getHours() + 1);
  }

  let startIdx = 0;
  while (startIdx < bucket.utcTimes.length) {
    const sampleTime = new Date(bucket.utcTimes[startIdx]);
    if (sampleTime >= cutoff) break;
    startIdx += 1;
  }
  if (startIdx === 0) return bucket;

  return {
    labels: bucket.labels.slice(startIdx),
    temp: bucket.temp.slice(startIdx),
    feels: bucket.feels.slice(startIdx),
    heatIndex: bucket.heatIndex.slice(startIdx),
    windChill: bucket.windChill.slice(startIdx),
    utcTimes: bucket.utcTimes.slice(startIdx),
    localTimes: bucket.localTimes.slice(startIdx),
    weather: {
      rain: bucket.weather.rain.slice(startIdx),
      snow: bucket.weather.snow.slice(startIdx),
      sleet: bucket.weather.sleet.slice(startIdx),
      freezingRain: bucket.weather.freezingRain.slice(startIdx),
      thunder: bucket.weather.thunder.slice(startIdx),
      skyCover: bucket.weather.skyCover.slice(startIdx),
    },
  };
}

function tickDataset(label, values, color, barThickness = 2) {
  return {
    label,
    data: values,
    backgroundColor: color,
    borderWidth: 0,
    grouped: true,
    barThickness,
    borderRadius: 2,
  };
}

function createThunderUnderlinePlugin(thunderValues) {
  return {
    id: `thunder-underline-${Math.random().toString(36).slice(2, 8)}`,
    afterDatasetsDraw(chart) {
      const values = Array.isArray(thunderValues) ? thunderValues : [];
      const xScale = chart.scales?.x;
      const area = chart.chartArea;
      if (!xScale || !area) return;

      const ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 55, 55, 0.95)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';

      for (let i = 0; i < values.length; i += 1) {
        const score = Number(values[i] || 0);
        if (score < 40) continue;
        const x = xScale.getPixelForValue(i);
        const left = i > 0 ? xScale.getPixelForValue(i - 0.5) : area.left;
        const right = i < values.length - 1 ? xScale.getPixelForValue(i + 0.5) : area.right;
        const width = Math.max(4, (right - left) * 0.62);
        const y = area.bottom - 2;

        ctx.beginPath();
        ctx.moveTo(x - width / 2, y);
        ctx.lineTo(x + width / 2, y);
        ctx.stroke();
      }

      ctx.restore();
    },
  };
}

function createDaylightSkyPlugin(bucket) {
  return {
    id: `daylight-sky-${Math.random().toString(36).slice(2, 8)}`,
    beforeDatasetsDraw(chart) {
      const values = Array.isArray(bucket?.weather?.skyCover) ? bucket.weather.skyCover : [];
      const times = Array.isArray(bucket?.utcTimes) ? bucket.utcTimes : [];
      const xScale = chart.scales?.x;
      const area = chart.chartArea;
      if (!xScale || !area || !values.length || !times.length) return;

      const ctx = chart.ctx;
      const top = area.top + 1;
      const height = Math.max(12, area.height * 0.34);

      ctx.save();

      for (let i = 0; i < values.length; i += 1) {
        const sampleTime = new Date(times[i]);
        if (!isDaylightSample(sampleTime)) continue;

        const cloudCover = clampPercent(values[i]);
        const sunnyPercent = Math.max(0, 100 - cloudCover);
        const left = i > 0 ? xScale.getPixelForValue(i - 0.5) : area.left;
        const right = i < values.length - 1 ? xScale.getPixelForValue(i + 0.5) : area.right;
        const width = Math.max(2, right - left);
        const hue = sunnyPercent >= 50 ? 'rgba(72, 184, 255, 0.18)' : 'rgba(126, 138, 150, 0.18)';
        const fade = sunnyPercent >= 50 ? 'rgba(18, 104, 214, 0.04)' : 'rgba(74, 82, 92, 0.05)';

        const fill = ctx.createLinearGradient(0, top, 0, top + height);
        fill.addColorStop(0, hue);
        fill.addColorStop(1, fade);
        ctx.fillStyle = fill;
        ctx.fillRect(left, top, width, height);

        ctx.strokeStyle =
          sunnyPercent >= 50 ? 'rgba(117, 215, 255, 0.55)' : 'rgba(171, 178, 186, 0.42)';
        ctx.lineWidth = 1;

        for (let x = left - height; x < right + height; x += 6) {
          ctx.beginPath();
          ctx.moveTo(x, top + height);
          ctx.lineTo(x + height * 0.5, top);
          ctx.stroke();
        }
      }

      ctx.restore();
    },
  };
}

function parseDwmlOverlay(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const tempSeries = getDwmlSeries(doc, 'temperature[type="hourly"]');
  const feelsSeries = getFirstDwmlSeries(doc, [
    'temperature[type="apparent"]',
    'temperature[type="heat index"]',
    'temperature[type="wind chill"]',
  ]);
  const popSeries = getDwmlSeries(doc, 'probability-of-precipitation');
  const skyCoverSeries = getFirstDwmlSeries(doc, [
    'cloud-amount[type="total"]',
    'cloud-amount',
  ]);
  const weatherSeries = getDwmlWeatherSeries(doc);
  const byDay = new Map();

  if (!tempSeries || !tempSeries.times.length) return byDay;

  for (let i = 0; i < tempSeries.times.length; i += 1) {
    const time = tempSeries.times[i];
    const tempVal = tempSeries.values[i];
    const feelsVal = feelsSeries?.values?.[i];
    if (!(time instanceof Date) || Number.isNaN(time.getTime())) continue;
    if (!Number.isFinite(tempVal)) continue;

    const key = dayKeyFromDate(time);
    if (!key) continue;
    const bucket = byDay.get(key) || {
      labels: [],
      temp: [],
      feels: [],
      heatIndex: [],
      windChill: [],
      utcTimes: [],
      localTimes: [],
      weather: {
        rain: [],
        snow: [],
        sleet: [],
        freezingRain: [],
        thunder: [],
        skyCover: [],
      },
    };

    bucket.labels.push(formatHourTick(time));
    bucket.temp.push(tempVal);
    bucket.feels.push(Number.isFinite(feelsVal) ? feelsVal : tempVal);
    bucket.heatIndex.push(
      Number.isFinite(feelsVal) && feelsVal >= tempVal + 1 ? feelsVal : null
    );
    bucket.windChill.push(
      Number.isFinite(feelsVal) && feelsVal <= tempVal - 1 ? feelsVal : null
    );
    const popValue = normalizePopPercent(popSeries?.values?.[i]);
    const rainPresent = Boolean(weatherSeries?.present?.rain?.[i]);
    const snowPresent = Boolean(weatherSeries?.present?.snow?.[i]);
    const sleetPresent = Boolean(weatherSeries?.present?.sleet?.[i]);
    const freezingRainPresent = Boolean(weatherSeries?.present?.['freezing rain']?.[i]);
    const thunderPresent = Boolean(weatherSeries?.present?.thunder?.[i]);

    // Use POP for precip intensity; type series only decides which bars to show.
    bucket.weather.rain.push(
      rainPresent ? popValue ?? coverageScoreToPercent(weatherSeries?.series?.rain?.[i]) : 0
    );
    bucket.weather.snow.push(
      snowPresent ? popValue ?? coverageScoreToPercent(weatherSeries?.series?.snow?.[i]) : 0
    );
    bucket.weather.sleet.push(
      sleetPresent ? popValue ?? coverageScoreToPercent(weatherSeries?.series?.sleet?.[i]) : 0
    );
    bucket.weather.freezingRain.push(
      freezingRainPresent
        ? popValue ?? coverageScoreToPercent(weatherSeries?.series?.['freezing rain']?.[i])
        : 0
    );
    bucket.weather.thunder.push(
      thunderPresent ? popValue ?? coverageScoreToPercent(weatherSeries?.series?.thunder?.[i]) : 0
    );
    bucket.weather.skyCover.push(clampPercent(skyCoverSeries?.values?.[i]));
    bucket.utcTimes.push(time.toISOString());
    bucket.localTimes.push(
      time.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
    );

    byDay.set(key, bucket);
  }

  return byDay;
}

function getDwmlSeries(doc, selector) {
  const node = doc.querySelector(selector);
  if (!node) return null;
  const layoutKey = node.getAttribute('time-layout');
  const times = getDwmlTimes(doc, layoutKey);
  const values = Array.from(node.querySelectorAll('value')).map((valueNode) => {
    const nil =
      valueNode.getAttribute('xsi:nil') ||
      valueNode.getAttributeNS('http://www.w3.org/2001/XMLSchema-instance', 'nil');
    if (nil === 'true') return null;
    const val = Number(valueNode.textContent);
    return Number.isFinite(val) ? val : null;
  });
  const length = Math.min(times.length, values.length);
  return {
    times: times.slice(0, length),
    values: values.slice(0, length),
  };
}

function getFirstDwmlSeries(doc, selectors) {
  for (const selector of selectors) {
    const series = getDwmlSeries(doc, selector);
    if (series) return series;
  }
  return null;
}

function getDwmlTimes(doc, layoutKey) {
  const layouts = Array.from(doc.querySelectorAll('time-layout'));
  const layout = layouts.find((item) => {
    const keyNode = item.querySelector('layout-key');
    return keyNode && keyNode.textContent === layoutKey;
  });
  if (!layout) return [];
  return Array.from(layout.querySelectorAll('start-valid-time')).map(
    (node) => new Date(node.textContent)
  );
}

function getDwmlWeatherSeries(doc) {
  const weatherNode = doc.querySelector('weather');
  if (!weatherNode) return null;
  const layoutKey = weatherNode.getAttribute('time-layout');
  const times = getDwmlTimes(doc, layoutKey);
  const conditions = Array.from(weatherNode.querySelectorAll('weather-conditions'));
  const length = Math.min(times.length, conditions.length);
  const series = {
    snow: [],
    rain: [],
    thunder: [],
    sleet: [],
    'freezing rain': [],
  };
  const present = {
    snow: [],
    rain: [],
    thunder: [],
    sleet: [],
    'freezing rain': [],
  };

  for (let i = 0; i < length; i += 1) {
    const conditionNode = conditions[i];
    const valueNodes = Array.from(conditionNode?.querySelectorAll('value') || []);
    const fallbackScore = valueNodes.reduce((max, node) => {
      const coverage = (node?.getAttribute('coverage') || '').toLowerCase();
      return Math.max(max, coverageToScore(coverage));
    }, 0);
    const bucket = {
      snow: 0,
      rain: 0,
      thunder: 0,
      sleet: 0,
      'freezing rain': 0,
    };
    const hasType = {
      snow: false,
      rain: false,
      thunder: false,
      sleet: false,
      'freezing rain': false,
    };

    for (const valueNode of valueNodes) {
      const coverage = (valueNode?.getAttribute('coverage') || '').toLowerCase();
      const weatherType = (valueNode?.getAttribute('weather-type') || '').toLowerCase();
      if (weatherTypeMatches(weatherType, 'rain')) hasType.rain = true;
      if (weatherTypeMatches(weatherType, 'snow')) hasType.snow = true;
      if (weatherTypeMatches(weatherType, 'sleet')) hasType.sleet = true;
      if (weatherTypeMatches(weatherType, 'freezing rain')) hasType['freezing rain'] = true;
      if (weatherTypeMatches(weatherType, 'thunder')) hasType.thunder = true;

      let score = coverageToScore(coverage);
      if (!score && !coverage && weatherType && fallbackScore > 0) {
        score = fallbackScore;
      }
      if (!score) continue;

      if (weatherTypeMatches(weatherType, 'rain')) {
        bucket.rain = Math.max(bucket.rain, score);
      }
      if (weatherTypeMatches(weatherType, 'snow')) {
        bucket.snow = Math.max(bucket.snow, score);
      }
      if (weatherTypeMatches(weatherType, 'sleet')) {
        bucket.sleet = Math.max(bucket.sleet, score);
      }
      if (weatherTypeMatches(weatherType, 'freezing rain')) {
        bucket['freezing rain'] = Math.max(bucket['freezing rain'], score);
      }
      if (weatherTypeMatches(weatherType, 'thunder')) {
        bucket.thunder = Math.max(bucket.thunder, score);
      }
    }

    Object.keys(series).forEach((key) => {
      series[key].push(bucket[key] || 0);
      present[key].push(Boolean(hasType[key]));
    });

    if (DWML_DEBUG) {
      const rawTypes = valueNodes.map((node) => ({
        coverage: (node?.getAttribute('coverage') || '').toLowerCase(),
        weatherType: (node?.getAttribute('weather-type') || '').toLowerCase(),
      }));
      const stamp =
        times[i] instanceof Date && !Number.isNaN(times[i].getTime())
          ? times[i].toISOString()
          : `index:${i}`;
      // Per-hour DWML debug to inspect precip/thunder classification.
      console.log('[dwml-debug]', stamp, {
        rain: bucket.rain,
        snow: bucket.snow,
        sleet: bucket.sleet,
        freezingRain: bucket['freezing rain'],
        thunder: bucket.thunder,
        rawTypes,
      });
    }
  }
  return { times: times.slice(0, length), series, present };
}

function weatherTypeMatches(weatherType, category) {
  const type = String(weatherType || '').toLowerCase();
  if (!type) return false;

  if (category === 'rain') {
    return (
      type.includes('rain') ||
      type.includes('shower') ||
      type.includes('drizzle') ||
      type.includes('sprinkle')
    );
  }
  if (category === 'snow') {
    return type.includes('snow') || type.includes('flurr');
  }
  if (category === 'sleet') {
    return type.includes('sleet') || type.includes('ice pellets');
  }
  if (category === 'freezing rain') {
    return type.includes('freezing rain') || type.includes('freezing drizzle');
  }
  if (category === 'thunder') {
    return type.includes('thunder') || type.includes('tstm') || type.includes('storm');
  }
  return false;
}

function coverageToScore(coverage) {
  switch (coverage) {
    case 'slight chance':
      return 1;
    case 'chance':
      return 2;
    case 'likely':
      return 3;
    case 'occasional':
    case 'definitely':
      return 3;
    default:
      return 0;
  }
}

function coverageScoreToPercent(scoreValue) {
  const score = Number(scoreValue);
  if (!Number.isFinite(score) || score <= 0) return 0;
  if (score >= 3) return 75;
  if (score >= 2) return 50;
  return 25;
}

function normalizePopPercent(popValue) {
  const pop = Number(popValue);
  if (!Number.isFinite(pop)) return null;
  return Math.max(0, Math.min(100, pop));
}

function clampPercent(value) {
  const percent = Number(value);
  if (!Number.isFinite(percent)) return 0;
  return Math.max(0, Math.min(100, percent));
}

function loadCachedDwmlOverlay() {
  const xml = readCachedDwmlOverlay();
  if (!xml) return;
  dwmlOverlayByDay = parseDwmlOverlay(xml);
}

function cacheDwmlOverlay(xmlText) {
  storage.cacheDwmlOverlay(xmlText);
}

function readCachedDwmlOverlay() {
  return storage.readCachedDwmlOverlay();
}

function renderSun(sun) {
  currentSun = sun || null;
  sunEls.dawn.textContent = `Dawn ${sun?.dawn || '--'}`;
  sunEls.sunrise.textContent = `Sunrise ${sun?.sunrise || '--'}`;
  sunEls.sunset.textContent = `Sunset ${sun?.sunset || '--'}`;
  sunEls.dusk.textContent = `Dusk ${sun?.dusk || '--'}`;
  updateSunTrack();
  updateSunCountdown();
}

function renderRadarTiles() {
  radarFeature.renderRadarTiles();
}

function renderEvents(events) {
  const rendered = [];
  let lastDay = '';
  for (const event of events) {
    const dayKey = eventDayKey(event);
    if (dayKey !== lastDay) {
      rendered.push(`<div class="event-day-separator">${escapeHtml(formatEventDayHeader(event))}</div>`);
      lastDay = dayKey;
    }
    rendered.push(`
      <article class="event-item ${event.color}">
        <div class="event-row">
          <span class="event-time">${escapeHtml(formatEventClock(event))}</span>
          <span class="event-title">${escapeHtml(event.title)}</span>
          <span class="event-location">${escapeHtml(event.location || '')}</span>
        </div>
      </article>`);
  }
  eventsListEl.innerHTML = rendered.join('');
}

function renderEventsFromCache() {
  eventsFeature.renderEventsFromCache();
}

function readEventsCache() {
  return storage.readEventsCache();
}

function writeEventsCache(events) {
  storage.writeEventsCache(events);
}

function setEventsCachedIndicator(isCached) {
  eventsCacheIndicatorEl.hidden = !isCached;
}

function refreshRadarTiles() {
  radarFeature.refreshRadarTiles();
}

async function refreshHaTelemetry() {
  await haPanelsFeature.refreshHaTelemetry();
}

function connectRealtimeStream() {
  if (typeof EventSource !== 'function') return;
  const stream = new EventSource('/api/stream');

  stream.addEventListener('ha_state_changed', () => {
    scheduleHaRefresh(100);
  });

  stream.addEventListener('ha_status', () => {
    scheduleHaRefresh(100);
  });

  stream.addEventListener('ring_motion', () => {
    scheduleHaRefresh(20);
  });

  stream.addEventListener('weather_alert', () => {
    refreshPrecipAlert();
  });

  stream.addEventListener('recent_incident_priority', () => {
    scheduleRecentIncidentsRefresh(20);
  });

  stream.onerror = () => {
    scheduleHaRefresh(500);
  };
}

function initPageWatchdog() {
  // Reload the entire page every 12 hours to clear any memory leaks or stale state.
  setInterval(() => {
    console.log('[watchdog] performing periodic page reload');
    window.location.reload();
  }, 12 * 60 * 60 * 1000);
}

function scheduleHaRefresh(delayMs = 100) {
  if (haTelemetryRefreshTimer) clearTimeout(haTelemetryRefreshTimer);
  haTelemetryRefreshTimer = setTimeout(() => {
    haTelemetryRefreshTimer = null;
    refreshHaTelemetry();
  }, delayMs);
}

function scheduleRecentIncidentsRefresh(delayMs = 100) {
  if (recentIncidentsRefreshTimer) clearTimeout(recentIncidentsRefreshTimer);
  recentIncidentsRefreshTimer = setTimeout(() => {
    recentIncidentsRefreshTimer = null;
    refreshRecentIncidents();
  }, delayMs);
}

function renderHaTelemetryPanels() {
  if (!washerFinishCardEl || !washerFinishStatusEl || !washerCountdownEl || !washerFinishTimeEl) return;

  const cache = haStore.getState();
  renderHaLiveChip(cache);
  if (tankAlertGroupEl) {
    tankAlertGroupEl.hidden = !Boolean(cache.tankEmpty);
  }
  const washerStatusMeta = getWasherStatusMeta(cache?.currentStatus);
  const washerStatusLabel = formatStatusLabel(cache?.currentStatus);
  washerFinishStatusEl.textContent = washerStatusLabel;
  const cachedFinishIso = String(cache.predictedFinish || '').trim();
  const finishDate = new Date(cachedFinishIso);
  const hasFutureFinish =
    cachedFinishIso &&
    !Number.isNaN(finishDate.getTime()) &&
    finishDate.getTime() > Date.now();

  if (!washerStatusMeta.hasStatus && !hasFutureFinish) {
    washerFinishCardEl.hidden = true;
    washerFinishStatusEl.textContent = '--';
    washerCountdownEl.textContent = '--';
    washerFinishTimeEl.textContent = 'Waiting for status';
    renderHaCards(cache);
    return;
  }

  const hasFreshStatus = isTimestampFresh(cache?.statusLastChanged, { maxAgeMs: WASHER_STATUS_STALE_MS });
  const shouldShowFinish =
    hasFutureFinish ||
    washerStatusMeta.isActive ||
    (hasFreshStatus && washerStatusMeta.hasStatus && !washerStatusMeta.isInactive);

  if (!shouldShowFinish) {
    washerFinishCardEl.hidden = true;
    renderHaCards(cache);
    return;
  }
  washerFinishCardEl.hidden = false;

  if (!cachedFinishIso) {
    washerCountdownEl.textContent = '--';
    washerFinishTimeEl.textContent = 'Waiting for history';
    renderHaCards(cache);
    return;
  }

  if (Number.isNaN(finishDate.getTime())) {
    washerCountdownEl.textContent = '--';
    washerFinishTimeEl.textContent = 'Invalid finish timestamp';
    renderHaCards(cache);
    return;
  }

  const nowMs = Date.now();
  const diffMs = finishDate.getTime() - nowMs;
  if (diffMs <= 0) {
    washerCountdownEl.textContent = 'Done';
    washerFinishTimeEl.textContent = `Finished at ${finishDate.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    })}`;
    renderHaCards(cache);
    return;
  }

  const totalMinutes = Math.ceil(diffMs / (60 * 1000));
  washerCountdownEl.textContent =
    totalMinutes >= 60
      ? `${Math.floor(totalMinutes / 60)}h ${String(totalMinutes % 60).padStart(2, '0')}m`
      : `${totalMinutes}m`;
  washerFinishTimeEl.textContent = `Finishes ${finishDate.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
  renderHaCards(cache);
}

function renderHaCards(cache) {
  const nowMs = Date.now();
  for (const config of haCardConfigs) {
    if (!config?.element) continue;
    const show = Boolean(config.visibleWhen?.(cache, { nowMs }));
    config.element.hidden = !show;
    if (!show) {
      config.onHidden?.(cache, { nowMs });
      continue;
    }
    config.render?.(cache, { nowMs });
  }
}

function formatStatusLabel(status) {
  const raw = String(status || '').trim();
  if (!raw) return '--';
  return raw
    .replaceAll('_', ' ')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

function getWasherStatusMeta(status) {
  const raw = String(status || '').trim().toLowerCase();
  return {
    raw,
    hasStatus: raw.length > 0,
    isActive: WASHER_ACTIVE_STATES.has(raw),
    isInactive: WASHER_INACTIVE_STATES.has(raw),
  };
}

function formatStatusTime(lastChangedIso) {
  const date = new Date(lastChangedIso || '');
  if (Number.isNaN(date.getTime())) return 'Last update --';
  return `Last update ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

function parseTimestampMs(value) {
  const ms = Date.parse(String(value || ''));
  return Number.isFinite(ms) ? ms : null;
}

function isWithinLastMs(value, maxAgeMs, nowMs = Date.now()) {
  if (!Number.isFinite(maxAgeMs) || maxAgeMs < 0) return false;
  const ts = parseTimestampMs(value);
  if (!Number.isFinite(ts)) return false;
  const age = nowMs - ts;
  return age >= 0 && age <= maxAgeMs;
}

function isWithinLastHours(value, hours, nowMs = Date.now()) {
  const hoursNum = Number(hours);
  if (!Number.isFinite(hoursNum) || hoursNum < 0) return false;
  return isWithinLastMs(value, hoursNum * HOUR_MS, nowMs);
}

function isTimestampFresh(value, { maxAgeMs, nowMs = Date.now() }) {
  return isWithinLastMs(value, maxAgeMs, nowMs);
}

function renderHaLiveChip(cache) {
  if (!haLiveChipEl) return;
  const apiOk = cache?.haApiOk !== false;
  const connected = Boolean(cache?.haRealtimeConnected);
  const stateKey = !apiOk ? 'offline' : connected ? 'realtime' : 'api-only';
  if (stateKey !== lastHaConnected) {
    if (stateKey === 'realtime') {
      console.log('[ha-status] connected');
    } else if (stateKey === 'api-only') {
      console.warn('[ha-status] websocket disconnected; API polling still active');
    } else {
      console.error('[ha-status] API disconnected - check HOME_ASSISTANT_URL/TOKEN/network');
    }
    lastHaConnected = stateKey;
  }
  if (!apiOk) {
    haLiveChipEl.className = 'status-chip red';
    haLiveChipEl.textContent = 'HA !';
    return;
  }
  haLiveChipEl.className = `status-chip ${connected ? 'green' : 'amber'}`;
  haLiveChipEl.textContent = connected ? 'HA \u2713' : 'HA ~';
}

function maybePlayRingDing(previous, next) {
  const prevTs = latestDoorTimestamp(previous);
  const nextTs = latestDoorTimestamp(next);
  if (!nextTs || nextTs === prevTs) return;
  const nextMs = Date.parse(nextTs);
  if (!Number.isFinite(nextMs)) return;
  if (Date.now() - nextMs > 5 * 60 * 1000) return;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq, start, duration, gain) => {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      amp.gain.value = gain;
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    const now = ctx.currentTime + 0.02;
    playTone(880, now, 0.11, 0.1);
    playTone(1175, now + 0.14, 0.16, 0.1);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 550);
  } catch {
    // Audio may be blocked by browser policy until interaction.
  }
}

function parseEventDate(value) {
  const date = new Date(String(value || ''));
  return Number.isNaN(date.getTime()) ? null : date;
}

function latestDoorTimestamp(cache) {
  const front = Date.parse(String(cache?.ringLastEventAt || ''));
  const side = Date.parse(String(cache?.sideDoorLastEventAt || ''));
  const best = Math.max(Number.isFinite(front) ? front : -Infinity, Number.isFinite(side) ? side : -Infinity);
  return Number.isFinite(best) ? new Date(best).toISOString() : '';
}

function formatHhMmAgo(isoValue) {
  const date = new Date(String(isoValue || ''));
  if (Number.isNaN(date.getTime())) return '--';
  const elapsedMs = Date.now() - date.getTime();
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return '--';
  const totalMinutes = Math.floor(elapsedMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}:${String(minutes).padStart(2, '0')} ago`;
}

function formatRelativeAgo(isoValue) {
  const date = new Date(String(isoValue || ''));
  if (Number.isNaN(date.getTime())) return '--';
  const elapsedMs = Date.now() - date.getTime();
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return '--';
  const totalMinutes = Math.floor(elapsedMs / (60 * 1000));
  if (totalMinutes < 1) return 'just now';
  if (totalMinutes < 60) return `${totalMinutes} min ago`;
  if (totalMinutes < 24 * 60) {
    const hours = Math.floor(totalMinutes / 60);
    return `${hours} ${hours === 1 ? 'hr' : 'hrs'} ago`;
  }
  const days = Math.floor(totalMinutes / (24 * 60));
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

function shortLabel(label) {
  return String(label || '')
    .replace(/^yello!\s*/i, '')
    .replace(/\s+motion detection$/i, '')
    .trim();
}

function setGarageChip(status) {
  garageChip.className = 'status-chip';
  if (status === 'closed') {
    garageChip.classList.add('green');
    garageChip.textContent = 'Garage Closed';
    return;
  }
  if (status === 'open') {
    garageChip.classList.add('red');
    garageChip.textContent = 'Garage Open';
    return;
  }
  if (status === 'in transition') {
    garageChip.classList.add('amber');
    garageChip.textContent = 'Garage In Transition';
    return;
  }
  garageChip.classList.add('neutral');
  garageChip.textContent = 'Garage Unknown';
}

function updateClock() {
  const now = new Date();
  clockEl.textContent = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function updateSunTrack() {
  if (!currentSun) return;
  const dawn = parseLocalTimeToDate(currentSun.dawn);
  const sunrise = parseLocalTimeToDate(currentSun.sunrise);
  const sunset = parseLocalTimeToDate(currentSun.sunset);
  const dusk = parseLocalTimeToDate(currentSun.dusk);
  if (!dawn || !dusk) return;

  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 24, 0, 0, 0);
  const dayTotal = dayEnd.getTime() - dayStart.getTime();

  const dawnRatio = ratioInDay(dawn, dayStart, dayTotal);
  const sunriseRatio = sunrise ? ratioInDay(sunrise, dayStart, dayTotal) : null;
  const sunsetRatio = sunset ? ratioInDay(sunset, dayStart, dayTotal) : null;
  const duskRatio = ratioInDay(dusk, dayStart, dayTotal);
  const nowRatio = ratioInDay(now, dayStart, dayTotal);

  if (sunTickEls.dawn) sunTickEls.dawn.style.left = `${(dawnRatio * 100).toFixed(2)}%`;
  if (sunTickEls.sunrise && sunriseRatio !== null) {
    sunTickEls.sunrise.style.left = `${(sunriseRatio * 100).toFixed(2)}%`;
  }
  if (sunTickEls.sunset && sunsetRatio !== null) {
    sunTickEls.sunset.style.left = `${(sunsetRatio * 100).toFixed(2)}%`;
  }
  if (sunTickEls.dusk) sunTickEls.dusk.style.left = `${(duskRatio * 100).toFixed(2)}%`;
  if (sunDotEl) sunDotEl.style.left = `${(nowRatio * 100).toFixed(2)}%`;

  if (sunLineEl) {
    sunLineEl.style.setProperty('--dawn', `${(dawnRatio * 100).toFixed(2)}%`);
    sunLineEl.style.setProperty('--dusk', `${(duskRatio * 100).toFixed(2)}%`);
    if (sunriseRatio !== null) {
      sunLineEl.style.setProperty('--sunrise', `${(sunriseRatio * 100).toFixed(2)}%`);
    }
    if (sunsetRatio !== null) {
      sunLineEl.style.setProperty('--sunset', `${(sunsetRatio * 100).toFixed(2)}%`);
    }
  }
}

function updateSunCountdown() {
  if (!currentSun || !sunCountdownEl) return;
  const now = new Date();
  const dawn = parseLocalTimeToDate(currentSun.dawn);
  const sunrise = parseLocalTimeToDate(currentSun.sunrise);
  const sunset = parseLocalTimeToDate(currentSun.sunset);
  const dusk = parseLocalTimeToDate(currentSun.dusk);

  let target = null;
  let label = '';

  if (dawn && now < dawn) {
    target = dawn;
    label = 'dawn';
  } else if (sunrise && now < sunrise) {
    target = sunrise;
    label = 'sunrise';
  } else if (sunset && now < sunset) {
    target = sunset;
    label = 'sunset';
  } else if (dusk && now < dusk) {
    target = dusk;
    label = 'dusk';
  } else if (dawn) {
    target = new Date(dawn.getTime());
    target.setDate(target.getDate() + 1);
    label = 'dawn';
  }

  if (!target) {
    sunCountdownEl.textContent = '--';
    return;
  }

  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalMinutes = Math.ceil(diffMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  sunCountdownEl.textContent = `${hours}:${String(minutes).padStart(2, '0')} until ${label}`;
}

function ratioInDay(date, dayStart, dayTotal) {
  const value = (date.getTime() - dayStart.getTime()) / dayTotal;
  return Math.min(Math.max(value, 0), 1);
}

function isDaylightSample(sampleTime) {
  if (!(sampleTime instanceof Date) || Number.isNaN(sampleTime.getTime())) return false;
  const sunrise = dateWithSunClock(sampleTime, currentSun?.sunrise);
  const sunset = dateWithSunClock(sampleTime, currentSun?.sunset);
  if (sunrise && sunset) {
    return sampleTime >= sunrise && sampleTime < sunset;
  }
  const hour = sampleTime.getHours();
  return hour >= 6 && hour < 18;
}

function dateWithSunClock(baseDate, timeStr) {
  if (!(baseDate instanceof Date) || Number.isNaN(baseDate.getTime()) || !timeStr || timeStr === '--') {
    return null;
  }
  const match = String(timeStr).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hour !== 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    hour,
    minute,
    0,
    0
  );
}

function parseLocalTimeToDate(timeStr) {
  if (!timeStr || timeStr === '--') return null;
  const match = String(timeStr).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hour !== 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
}

async function getJson(url) {
  return getJsonRequest(url);
}

function escapeHtml(input) {
  return String(input)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function eventDayKey(event) {
  const date = new Date(event?.startIso || '');
  return dayKeyFromDate(date) || 'unknown';
}

function formatEventDayHeader(event) {
  const date = new Date(event?.startIso || '');
  if (Number.isNaN(date.getTime())) return 'Upcoming';
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

function formatEventClock(event) {
  if (event?.allDay) return 'All day';
  const date = new Date(event?.startIso || '');
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function dayKeyFromIso(isoValue) {
  if (!isoValue) return '';
  const date = new Date(isoValue);
  return dayKeyFromDate(date) || '';
}

function dayKeyFromDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-CA');
}

function formatHourTick(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-US', { hour: 'numeric' }).replace(/\s/g, '');
}

function formatTemp(value) {
  if (!Number.isFinite(Number(value))) return '--';
  return `${Math.round(Number(value))}\u00b0`;
}

function formatTempPlain(value) {
  if (!Number.isFinite(Number(value))) return '--';
  return `${Math.round(Number(value))}`;
}

function formatDailyRangeDisplay(day) {
  const actual = `${formatTempPlain(day?.high)}/${formatTempPlain(day?.low)}`;
  const apparentHigh = Number(day?.apparentHigh);
  const apparentLow = Number(day?.apparentLow);
  const hasHeatIndex =
    Number.isFinite(Number(day?.high)) &&
    Number.isFinite(apparentHigh) &&
    apparentHigh >= Number(day.high) + 1;
  const hasWindChill =
    Number.isFinite(Number(day?.low)) &&
    Number.isFinite(apparentLow) &&
    apparentLow <= Number(day.low) - 1;

  if (!hasHeatIndex && !hasWindChill) return escapeHtml(actual);

  const heatHighText = hasHeatIndex
    ? `<span class="temp-impact temp-impact-heat">${escapeHtml(formatTempPlain(apparentHigh))}</span>`
    : escapeHtml(formatTempPlain(day?.high));
  const chillLowText = hasWindChill
    ? `<span class="temp-impact temp-impact-chill">${escapeHtml(formatTempPlain(apparentLow))}</span>`
    : escapeHtml(formatTempPlain(day?.low));

  return `${escapeHtml(actual)} <span class="day-temp-separator">-</span> ${heatHighText}/${chillLowText}`;
}

function pickAmbientApparent({ tempf, windChill, heatIndex, feelsLike, windMph }) {
  const hasTemp = Number.isFinite(tempf);
  const hasWind = Number.isFinite(windMph);

  // Wind chill is only meaningful in cold/windy conditions; ignore common 0 placeholders.
  if (
    hasTemp &&
    Number.isFinite(windChill) &&
    windChill !== 0 &&
    tempf <= 50 &&
    hasWind &&
    windMph >= 3
  ) {
    return windChill;
  }

  // Heat index is only meaningful in hot conditions.
  if (hasTemp && Number.isFinite(heatIndex) && tempf >= 80) {
    return heatIndex;
  }

  if (Number.isFinite(feelsLike)) return feelsLike;
  return NaN;
}
