(function registerAlertsModule() {
  window.RADARB = window.RADARB || {};
  window.RADARB.modules = window.RADARB.modules || {};

  const core = window.RADARB.modules.core || {};
  const { fetchWithTimeout, updateAlertsVisibility } = core;

  let endpoints = null;
  let activeToastMessage = '';
  let toastTimerId = null;

  function configure(options = {}) {
    endpoints = options.endpoints || endpoints;
  }

  function initFlightDelays(airportCode = 'KCLE') {
    if (!endpoints || !fetchWithTimeout) return;
    checkFlightDelays(airportCode);
  }

  function checkFlightDelays(airportCode) {
    if (!endpoints || !fetchWithTimeout) return;
    fetchWithTimeout(`${endpoints.flightDelaysUrl}?airportCode=${airportCode}`, {}, 8000)
      .then((response) => response.text())
      .then((data) => {
        const airportDelays = document.querySelector('.airportDelays');
        const delaysContainer = document.querySelector('.delays-container');
        if (!airportDelays || !delaysContainer) return;
        const trimmed = (data || '').trim();
        if (!trimmed) {
          delaysContainer.style.display = 'none';
          if (updateAlertsVisibility) updateAlertsVisibility();
          return;
        }
        airportDelays.textContent = `✈ ${trimmed}`;
        delaysContainer.style.display = 'block';
        if (updateAlertsVisibility) updateAlertsVisibility();
      })
      .catch((error) => console.error('Error fetching flight delays:', error));
  }

  function initPrecipAlerts() {
    if (!endpoints || !fetchWithTimeout) return;
    checkPrecipAlert();
  }

  function checkPrecipAlert() {
    if (!endpoints?.tomorrowMinutelyPrecipUrl || !fetchWithTimeout) return;
    fetchWithTimeout(endpoints.tomorrowMinutelyPrecipUrl, {}, 8000)
      .then((response) => {
        if (!response.ok) throw new Error(`Tomorrow.io alert request failed: ${response.status}`);
        return response.json();
      })
      .then((payload) => {
        const message = buildPrecipAlertMessage(payload?.data?.timelines?.minutely || []);
        renderPrecipToast(message);
      })
      .catch((error) => console.error('Error fetching Tomorrow.io precip alerts:', error));
  }

  function buildPrecipAlertMessage(minutely = []) {
    if (!Array.isArray(minutely) || !minutely.length) return '';
    const nowState = getMinutePrecipState(minutely[0]);
    if (nowState.active) {
      for (let index = 1; index < minutely.length; index += 1) {
        const nextState = getMinutePrecipState(minutely[index]);
        if (!nextState.active) {
          const minutes = minutesUntil(minutely[0], minutely[index]);
          if (minutes <= 0 || minutes > 90) return '';
          return `${nowState.type} ending in ${minutes} minute${minutes === 1 ? '' : 's'}`;
        }
      }
      return '';
    }

    for (let index = 1; index < minutely.length; index += 1) {
      const nextState = getMinutePrecipState(minutely[index]);
      if (nextState.active) {
        const minutes = minutesUntil(minutely[0], minutely[index]);
        if (minutes <= 0 || minutes > 90) return '';
        return `${nextState.type} starting in ${minutes} minute${minutes === 1 ? '' : 's'}`;
      }
    }
    return '';
  }

  function getMinutePrecipState(entry) {
    const values = entry?.values || {};
    const type = mapPrecipitationType(values.precipitationType);
    const intensity = Number(values.precipitationIntensity) || 0;
    const probability = Number(values.precipitationProbability) || 0;
    const active = type !== 'Precipitation' && (intensity > 0 || probability >= 25);
    return { active, type };
  }

  function mapPrecipitationType(value) {
    const typeMap = {
      0: 'Precipitation',
      1: 'Rain',
      2: 'Snow',
      3: 'Freezing rain',
      4: 'Ice pellets',
    };
    return typeMap[Number(value)] || 'Precipitation';
  }

  function minutesUntil(currentEntry, futureEntry) {
    const currentTime = Date.parse(currentEntry?.time);
    const futureTime = Date.parse(futureEntry?.time);
    if (!Number.isFinite(currentTime) || !Number.isFinite(futureTime)) return 0;
    return Math.round((futureTime - currentTime) / 60000);
  }

  function renderPrecipToast(message) {
    const toast = document.querySelector('.precip-toast');
    if (!toast) return;

    if (!message) {
      activeToastMessage = '';
      toast.classList.remove('is-visible');
      toast.textContent = '';
      return;
    }

    if (activeToastMessage === message && toast.classList.contains('is-visible')) return;

    activeToastMessage = message;
    toast.textContent = message;
    toast.classList.remove('is-visible');
    requestAnimationFrame(() => toast.classList.add('is-visible'));

    if (toastTimerId) window.clearTimeout(toastTimerId);
    toastTimerId = window.setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 8000);
  }

  window.RADARB.modules.alerts = {
    configure,
    initFlightDelays,
    checkFlightDelays,
    initPrecipAlerts,
    checkPrecipAlert,
  };
})();
