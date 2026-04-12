(function registerForecast() {
  window.RADARB = window.RADARB || {};
  window.RADARB.modules = window.RADARB.modules || {};

  const core = window.RADARB.modules.core || {};
  const { clearElement, fetchWithTimeout } = core;

  let weatherUrl = null;
  let currentAmbientSnapshot = null;
  let weatherPayload = null;
  let dwmlOverlayByDay = new Map();
  let dayOverlayCharts = [];

  function configure(options = {}) {
    weatherUrl = options.weatherUrl || weatherUrl;
  }

  function setAmbientSnapshot(snapshot) {
    currentAmbientSnapshot = snapshot;
  }

  async function loadForecast(lat, lng) {
    if (!weatherUrl || !fetchWithTimeout) return;
    try {
      const response = await fetchWithTimeout(`${weatherUrl}?lat=${lat}&lng=${lng}`, {}, 12000);
      if (!response.ok) throw new Error(`Forecast response not ok (${response.status})`);
      const data = await response.json();
      weatherPayload = data;
      cacheForecastData(data);
      renderForecastCards();
    } catch (error) {
      console.error('Forecast summary fetch failed:', error);
      renderForecastCards();
    }
  }

  function loadCachedForecast() {
    try {
      const rawForecast = localStorage.getItem('forecastData');
      if (rawForecast) {
        weatherPayload = JSON.parse(rawForecast);
      }
    } catch (error) {
      console.warn('Forecast cache read failed:', error);
    }

    try {
      const rawDwml = localStorage.getItem('dwmlForecast');
      if (rawDwml) {
        dwmlOverlayByDay = parseDwmlOverlay(rawDwml);
      }
    } catch (error) {
      console.warn('DWML overlay cache read failed:', error);
    }

    renderForecastCards();
  }

  function setDwmlOverlayXml(xmlText) {
    if (!xmlText) return;
    dwmlOverlayByDay = parseDwmlOverlay(xmlText);
    renderForecastCards();
  }

  function renderForecastCards() {
    const forecastContainer = document.querySelector('.forecast-container');
    if (!forecastContainer) return;

    const daily = Array.isArray(weatherPayload?.daily) ? weatherPayload.daily.slice(0, 5) : [];
    if (!daily.length) {
      forecastContainer.textContent = 'Forecast unavailable.';
      forecastContainer.classList.remove('panel-loading');
      destroyDailyOverlayCharts();
      return;
    }

    clearElement(forecastContainer);
    forecastContainer.innerHTML = daily
      .map((day, index) => {
        const dayKey = dayKeyFromIso(day?.startTime);
        return `
          <article class="forecast day-card">
            <div class="day-overlay">
              <canvas id="day-overlay-sky-${index}" class="day-overlay-sky"></canvas>
              <canvas id="day-overlay-line-${index}" class="day-overlay-line"></canvas>
              <canvas id="day-overlay-ticks-${index}" class="day-overlay-ticks"></canvas>
            </div>
            <div class="day-content" data-day-key="${escapeHtml(dayKey)}" data-overlay-index="${index}">
              <div class="day-name">${escapeHtml(day?.name || '')}</div>
              <div class="day-temp">${formatDailyRangeDisplay(day)}</div>
              <div class="day-summary">${escapeHtml(day?.shortForecast || '')}</div>
            </div>
          </article>
        `;
      })
      .join('');

    forecastContainer.classList.remove('panel-loading');
    renderDailyOverlays();
  }

  function renderDailyOverlays() {
    destroyDailyOverlayCharts();
    if (!window.Chart) return;

    const forecastContainer = document.querySelector('.forecast-container');
    const dayContents = forecastContainer?.querySelectorAll('.day-content[data-overlay-index]');
    if (!dayContents?.length) return;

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
      if (!bucket || !bucket.labels?.length) return;

      const lineChart = new Chart(lineCanvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: bucket.labels,
          datasets: [
            {
              label: 'Temperature',
              data: bucket.temp,
              borderColor: 'rgba(255, 208, 122, 0.92)',
              borderWidth: 2.1,
              tension: 0.35,
              pointRadius: 0,
            },
            {
              label: 'Heat Index',
              data: bucket.heatIndex,
              borderColor: 'rgba(255, 110, 110, 0.96)',
              borderWidth: 1.9,
              tension: 0.35,
              pointRadius: 0,
              spanGaps: false,
            },
            {
              label: 'Wind Chill',
              data: bucket.windChill,
              borderColor: 'rgba(92, 171, 255, 0.96)',
              borderWidth: 1.9,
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
                  const value = Number(context.parsed?.y);
                  if (!Number.isFinite(value)) return null;
                  return `${context.dataset.label}: ${Math.round(value)}°`;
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
            tickDataset('Snow', bucket.weather.snow, 'rgba(255, 255, 255, 0.88)'),
            tickDataset('Sleet', bucket.weather.sleet, 'rgba(157, 130, 255, 0.66)'),
            tickDataset('Frz Rain', bucket.weather.freezingRain, 'rgba(255, 143, 143, 0.66)'),
          ],
        },
        plugins: [createThunderUnderlinePlugin(bucket.weather.thunder)],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title(items) {
                  const idx = items?.[0]?.dataIndex ?? 0;
                  const local = bucket.localTimes?.[idx] || items?.[0]?.label || '';
                  const z = bucket.utcTimes?.[idx] || '';
                  return z ? `${local} (${z})` : local;
                },
                label(context) {
                  const value = Number(context.parsed?.y);
                  if (!Number.isFinite(value) || value <= 0) return null;
                  return `${context.dataset.label}: ${Math.round(value)}%`;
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

  function tickDataset(label, values, color) {
    return {
      label,
      data: values,
      backgroundColor: color,
      borderWidth: 0,
      grouped: true,
      barThickness: 2,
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
          const t = Math.pow((100 - cloudCover) / 100, 1.10);
          const left = i > 0 ? xScale.getPixelForValue(i - 0.5) : area.left;
          const right = i < values.length - 1 ? xScale.getPixelForValue(i + 0.5) : area.right;
          const width = Math.max(2, right - left);
          const hue  = lerpRgba(126, 138, 150, 0.18,  72, 184, 255, 0.33, t);
          const fade = lerpRgba( 74,  82,  92, 0.05,  18, 104, 214, 0.07, t);
          const stroke = lerpRgba(171, 178, 186, 0.42, 117, 215, 255, 0.54, t);

          const fill = ctx.createLinearGradient(0, top, 0, top + height);
          fill.addColorStop(0, hue);
          fill.addColorStop(1, fade);
          ctx.fillStyle = fill;
          ctx.fillRect(left, top, width, height);

          ctx.strokeStyle = stroke;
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
    const byDay = new Map();
    if (!xmlText) return byDay;

    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    const tempSeries = getDwmlSeries(doc, 'temperature[type="hourly"]');
    const feelsSeries = getFirstDwmlSeries(doc, [
      'temperature[type="apparent"]',
      'temperature[type="heat index"]',
      'temperature[type="wind chill"]',
    ]);
    const popSeries = getDwmlSeries(doc, 'probability-of-precipitation');
    const skyCoverSeries = getFirstDwmlSeries(doc, ['cloud-amount[type="total"]', 'cloud-amount']);
    const weatherSeries = getDwmlWeatherSeries(doc);

    if (!tempSeries || !tempSeries.times.length) return byDay;

    for (let i = 0; i < tempSeries.times.length; i += 1) {
      const time = tempSeries.times[i];
      const tempValue = tempSeries.values[i];
      const feelsValue = feelsSeries?.values?.[i];
      if (!(time instanceof Date) || Number.isNaN(time.getTime())) continue;
      if (!Number.isFinite(tempValue)) continue;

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

      const popValue = normalizePopPercent(popSeries?.values?.[i]);
      const rainPresent = Boolean(weatherSeries?.present?.rain?.[i]);
      const snowPresent = Boolean(weatherSeries?.present?.snow?.[i]);
      const sleetPresent = Boolean(weatherSeries?.present?.sleet?.[i]);
      const freezingPresent = Boolean(weatherSeries?.present?.['freezing rain']?.[i]);
      const thunderPresent = Boolean(weatherSeries?.present?.thunder?.[i]);

      bucket.labels.push(formatHourTick(time));
      bucket.temp.push(tempValue);
      bucket.feels.push(Number.isFinite(feelsValue) ? feelsValue : tempValue);
      bucket.heatIndex.push(
        Number.isFinite(feelsValue) && feelsValue >= tempValue + 1 ? feelsValue : null
      );
      bucket.windChill.push(
        Number.isFinite(feelsValue) && feelsValue <= tempValue - 1 ? feelsValue : null
      );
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
        freezingPresent
          ? popValue ?? coverageScoreToPercent(weatherSeries?.series?.['freezing rain']?.[i])
          : 0
      );
      bucket.weather.thunder.push(
        thunderPresent
          ? popValue ?? coverageScoreToPercent(weatherSeries?.series?.thunder?.[i])
          : 0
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
      const value = Number(valueNode.textContent);
      return Number.isFinite(value) ? value : null;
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
        let score = coverageToScore(coverage);
        if (!score && !coverage && weatherType && fallbackScore > 0) {
          score = fallbackScore;
        }

        if (weatherTypeMatches(weatherType, 'rain')) hasType.rain = true;
        if (weatherTypeMatches(weatherType, 'snow')) hasType.snow = true;
        if (weatherTypeMatches(weatherType, 'sleet')) hasType.sleet = true;
        if (weatherTypeMatches(weatherType, 'freezing rain')) hasType['freezing rain'] = true;
        if (weatherTypeMatches(weatherType, 'thunder')) hasType.thunder = true;

        if (!score) continue;
        if (weatherTypeMatches(weatherType, 'rain')) bucket.rain = Math.max(bucket.rain, score);
        if (weatherTypeMatches(weatherType, 'snow')) bucket.snow = Math.max(bucket.snow, score);
        if (weatherTypeMatches(weatherType, 'sleet'))
          bucket.sleet = Math.max(bucket.sleet, score);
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

  function lerpRgba(r1, g1, b1, a1, r2, g2, b2, a2, t) {
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    const a = (a1 + (a2 - a1) * t).toFixed(3);
    return `rgba(${r},${g},${b},${a})`;
  }

  function isDaylightSample(sampleTime) {
    if (!(sampleTime instanceof Date) || Number.isNaN(sampleTime.getTime())) return false;
    const twilightTimes = window.RADARB.modules.sunTrack?.getTwilightTimes?.();
    const sunrise = dateWithSunClock(sampleTime, twilightTimes?.sunrise);
    const sunset = dateWithSunClock(sampleTime, twilightTimes?.sunset);
    if (sunrise && sunset) {
      return sampleTime >= sunrise && sampleTime < sunset;
    }
    const hour = sampleTime.getHours();
    return hour >= 6 && hour < 18;
  }

  function dateWithSunClock(baseDate, timeStr) {
    if (!(baseDate instanceof Date) || Number.isNaN(baseDate.getTime()) || !timeStr) return null;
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

  function formatDailyRangeDisplay(day) {
    const actual = `${formatTempPlain(day?.high)}/${formatTempPlain(day?.low)}`;
    const apparentHigh = Number(day?.apparentHigh);
    const apparentLow = Number(day?.apparentLow);
    const high = Number(day?.high);
    const low = Number(day?.low);
    const hasHeatIndex = Number.isFinite(high) && Number.isFinite(apparentHigh) && apparentHigh >= high + 1;
    const hasWindChill = Number.isFinite(low) && Number.isFinite(apparentLow) && apparentLow <= low - 1;

    if (!hasHeatIndex && !hasWindChill) return escapeHtml(actual);

    const heatText = hasHeatIndex
      ? `<span class="temp-impact temp-impact-heat">${escapeHtml(formatTempPlain(apparentHigh))}</span>`
      : escapeHtml(formatTempPlain(day?.high));
    const chillText = hasWindChill
      ? `<span class="temp-impact temp-impact-chill">${escapeHtml(formatTempPlain(apparentLow))}</span>`
      : escapeHtml(formatTempPlain(day?.low));

    return `${escapeHtml(actual)} <span class="day-temp-separator">-</span> ${heatText}/${chillText}`;
  }

  function formatTempPlain(value) {
    if (!Number.isFinite(Number(value))) return '--';
    return `${Math.round(Number(value))}`;
  }

  function dayKeyFromIso(isoValue) {
    if (!isoValue) return '';
    return dayKeyFromDate(new Date(isoValue));
  }

  function dayKeyFromDate(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-CA');
  }

  function formatHourTick(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString('en-US', { hour: 'numeric' }).replace(/\s/g, '');
  }

  function escapeHtml(input) {
    return String(input ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function cacheForecastData(payload) {
    try {
      if (!payload) {
        localStorage.removeItem('forecastData');
        return;
      }
      localStorage.setItem('forecastData', JSON.stringify(payload));
    } catch (error) {
      console.warn('Forecast cache write failed:', error);
    }
  }

  function updateForecastCurrentCard() {
    return currentAmbientSnapshot;
  }

  window.RADARB.modules.forecast = {
    configure,
    setAmbientSnapshot,
    loadForecast,
    loadCachedForecast,
    setDwmlOverlayXml,
    renderForecastCards,
    updateForecastCurrentCard,
  };
})();
