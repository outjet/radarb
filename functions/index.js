const { onRequest } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');

const tomorrowRuntime = {
  serviceAccount: 'radarb-caller@radarb.iam.gserviceaccount.com',
};

const ohgo = require('./lib/handlers/ohgo');
const closings = require('./lib/handlers/closings');
const flight = require('./lib/handlers/flight');
const weather = require('./lib/handlers/weather');
const dwml = require('./lib/handlers/dwml');
const pivotal = require('./lib/handlers/pivotal');
const radar = require('./lib/handlers/radar');

exports.getCameraDatav2 = onRequest(ohgo.getCameraDatav2);
exports.getSensorDatav2 = onRequest(ohgo.getSensorDatav2);
exports.getOhgoIncidentsv1 = onRequest(ohgo.getOhgoIncidentsv1);

exports.getSchoolClosingsv1 = onRequest(closings.getSchoolClosingsv1);

exports.getFlightDelaysv2 = onRequest(flight.getFlightDelaysv2);
exports.getGroundStopInfov2 = onRequest(flight.getGroundStopInfov2);
exports.getCityNamev2 = onRequest(flight.getCityNamev2);

exports.getWeatherDatav2 = onRequest(weather.getWeatherDatav2);
exports.getNwsForecastSummaryv1 = onRequest(weather.getNwsForecastSummaryv1);
exports.getAmbientWeatherDatav2 = onRequest(weather.getAmbientWeatherDatav2);
exports.getTomorrowMinutelyPrecipv1 = onRequest(
  { serviceAccount: tomorrowRuntime.serviceAccount },
  weather.getTomorrowMinutelyPrecipv1
);
exports.refreshTomorrowMinutelyCache = onSchedule(
  {
    schedule: '*/3 6-23 * * *',
    serviceAccount: tomorrowRuntime.serviceAccount,
    timeZone: 'America/New_York',
  },
  weather.refreshTomorrowMinutelyCache
);

exports.getNdfdSnowv1 = onRequest(dwml.getNdfdSnowv1);
exports.getDwmlForecastv1 = onRequest(dwml.getDwmlForecastv1);
exports.getTwilightTimesv1 = onRequest(dwml.getTwilightTimesv1);

exports.grabPivotalHRRR6hQPFv2 = onRequest(pivotal.grabPivotalHRRR6hQPFv2);

exports.getRadarProxyv1 = onRequest(radar.getRadarProxyv1);
