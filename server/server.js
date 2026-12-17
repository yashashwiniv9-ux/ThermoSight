/**
 * FireCast AI - Main Express Application Server
 * Serves real-time NASA FIRMS data, OSM industrial intelligence,
 * AI classification engine, and geospatial frontend dashboard.
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const https = require('https');
const { getLiveFIRMSData, getAllPresets, getPresetRegion, queryFIRMSByArea, queryFIRMSByCountry } = require('./firmsClient');
const { classifyHotspotBatch, classifyThermalAnomaly, CLASSIFICATION_CLASSES } = require('./classifier');
const { getAllFacilities, getFacilitiesInBBox, findNearestFireStations, getAllFireStations } = require('./industrialDb');

/**
 * Send SMS via Fast2SMS API (free for Indian +91 numbers)
 * Get free API key at: https://www.fast2sms.com/dashboard/dev
 * Free account gives ₹50 credit (~100 SMS), no credit card needed.
 */
function sendSMS(phone, message) {
  return new Promise((resolve) => {
    const apiKey = process.env.FAST2SMS_KEY;
    if (!apiKey || apiKey === 'YOUR_FAST2SMS_KEY_HERE') {
      return resolve({ success: false, error: 'FAST2SMS_KEY not configured in .env — get free key at fast2sms.com' });
    }

    const tenDigit = String(phone || '').replace(/^\+?91/, '').replace(/\D/g, '').slice(-10);
    if (tenDigit.length !== 10) {
      return resolve({ success: false, error: `Invalid phone number: ${phone}` });
    }

    const trimText = String(message || '').replace(/\s+/g, ' ').trim();
    const routes = ['q', 'v3'];

    const attempt = (index) => {
      const route = routes[index];
      if (!route) {
        return resolve({ success: false, error: 'Fast2SMS delivery failed on all supported routes.' });
      }

      const params = new URLSearchParams({
        authorization: apiKey,
        route,
        message: trimText,
        flash: '0',
        numbers: tenDigit
      });

      const options = {
        hostname: 'www.fast2sms.com',
        port: 443,
        path: `/dev/bulkV2?${params.toString()}`,
        method: 'GET',
        headers: {
          authorization: apiKey,
          'Cache-Control': 'no-cache'
        }
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data || '{}');
            const status = parsed.status ?? parsed.return ?? parsed.success ?? false;
            const success = status === true || status === 'success' || status === 'SUCCESS';
            const requestId = parsed.request_id ?? parsed.requestId ?? parsed.data?.request_id ?? null;
            const quotaRemaining = parsed.quota_remaining ?? parsed.quotaRemaining ?? parsed.data?.quota_remaining ?? parsed.data?.quotaRemaining ?? null;
            const messageText = parsed.message || parsed.error || parsed.response || (success ? 'SMS delivered' : JSON.stringify(parsed));

            if (success) {
              return resolve({ success: true, requestId, quotaRemaining, error: null });
            }

            if (index < routes.length - 1 && /no route|invalid route|route/i.test(String(messageText))) {
              return attempt(index + 1);
            }

            return resolve({ success: false, requestId, quotaRemaining, error: messageText });
          } catch (e) {
            if (index < routes.length - 1) {
              return attempt(index + 1);
            }

            return resolve({ success: false, error: data || 'Fast2SMS returned an unreadable response.' });
          }
        });
      });

      req.on('error', (err) => {
        if (index < routes.length - 1) {
          return attempt(index + 1);
        }

        return resolve({ success: false, error: err.message });
      });

      req.end();
    };

    attempt(0);
  });
}


function readNumber(...values) {
  for (const value of values) {
    if (value === null || value === undefined || value === '') {
      continue;
    }

    const numericValue = Number(value);
    if (!Number.isNaN(numericValue)) {
      return numericValue;
    }
  }

  return NaN;
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '../public')));

// --- API Endpoints ---

// 1. Health & Metadata Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    system: 'FireCast AI Spaceborne Thermal Intelligence',
    version: '1.0.0',
    satelliteSources: ['VIIRS Suomi-NPP 375m', 'VIIRS NOAA-20', 'MODIS Terra/Aqua'],
    classificationClasses: Object.keys(CLASSIFICATION_CLASSES),
    timestamp: new Date().toISOString()
  });
});

// 2. Presets Directory
app.get('/api/presets', (req, res) => {
  res.json({
    presets: getAllPresets()
  });
});

// 3. Preset Region Detail with AI Classified Hotspots
app.get('/api/presets/:id', (req, res) => {
  const preset = getPresetRegion(req.params.id);
  if (!preset) {
    return res.status(404).json({ error: 'Preset not found', presetId: req.params.id });
  }

  const classified = classifyHotspotBatch(preset.hotspots);

  // Compute summary stats
  let totalFRP = 0;
  const categoryCounts = {};
  classified.forEach(h => {
    totalFRP += h.radiometry.frp;
    categoryCounts[h.category] = (categoryCounts[h.category] || 0) + 1;
  });

  res.json({
    preset: {
      id: preset.id,
      name: preset.name,
      country: preset.country,
      center: preset.center,
      zoom: preset.zoom,
      description: preset.description
    },
    hotspots: classified,
    summary: {
      totalHotspots: classified.length,
      totalFRP_MW: Math.round(totalFRP * 10) / 10,
      totalPower_GW: Math.round((totalFRP / 1000) * 100) / 100,
      categoryCounts
    }
  });
});

// 4. Live NASA FIRMS Ingestion + Real-time AI Classification
app.get('/api/firms/live', async (req, res) => {
  try {
    const region = req.query.region || 'south_asia';
    const limit = parseInt(req.query.limit, 10) || 300;

    const { data, source, timestamp, error } = await getLiveFIRMSData(region, limit);
    const classified = classifyHotspotBatch(data);

    // Compute summary stats
    let totalFRP = 0;
    const categoryCounts = {};
    let industrialAlerts = 0;

    classified.forEach(h => {
      totalFRP += h.radiometry.frp;
      categoryCounts[h.category] = (categoryCounts[h.category] || 0) + 1;
      if (h.category === 'ACCIDENTAL_INDUSTRIAL_FIRE') {
        industrialAlerts++;
      }
    });

    res.json({
      source,
      region,
      timestamp: new Date(timestamp).toISOString(),
      hotspotCount: classified.length,
      warning: error || null,
      hotspots: classified,
      summary: {
        totalHotspots: classified.length,
        totalFRP_MW: Math.round(totalFRP * 10) / 10,
        totalPower_GW: Math.round((totalFRP / 1000) * 100) / 100,
        industrialAlerts,
        categoryCounts
      }
    });
  } catch (err) {
    console.error('Error in /api/firms/live:', err);
    res.status(500).json({ error: 'Failed to process live satellite feed', details: err.message });
  }
});

// 4b. Custom BBox / Country Query with NASA FIRMS MAP_KEY
app.post('/api/firms/query', async (req, res) => {
  try {
    const { bbox, country, mapKey, days } = req.body;
    let rawHotspots = [];

    if (bbox) {
      rawHotspots = await queryFIRMSByArea(bbox, mapKey, days || 1);
    } else if (country) {
      rawHotspots = await queryFIRMSByCountry(country, mapKey, days || 1);
    } else {
      return res.status(400).json({ error: 'Either bbox or country must be provided' });
    }

    const classified = classifyHotspotBatch(rawHotspots);

    let totalFRP = 0;
    const categoryCounts = {};
    classified.forEach(h => {
      totalFRP += h.radiometry.frp;
      categoryCounts[h.category] = (categoryCounts[h.category] || 0) + 1;
    });

    res.json({
      source: 'nasa_firms_map_key_query',
      hotspotCount: classified.length,
      hotspots: classified,
      summary: {
        totalHotspots: classified.length,
        totalFRP_MW: Math.round(totalFRP * 10) / 10,
        totalPower_GW: Math.round((totalFRP / 1000) * 100) / 100,
        categoryCounts
      }
    });
  } catch (err) {
    console.error('Error in /api/firms/query:', err);
    res.status(500).json({ error: 'Failed to execute NASA FIRMS query', details: err.message });
  }
});

// 5. Custom / Upload Hotspot Classification API
app.post('/api/classify', (req, res) => {
  try {
    const hotspots = req.body.hotspots || [];
    if (!Array.isArray(hotspots) || hotspots.length === 0) {
      return res.status(400).json({ error: 'Invalid payload: hotspots array required' });
    }

    const classified = classifyHotspotBatch(hotspots);
    res.json({
      processedCount: classified.length,
      hotspots: classified
    });
  } catch (err) {
    console.error('Error in /api/classify:', err);
    res.status(500).json({ error: 'Classification pipeline error', details: err.message });
  }
});

// 6. OSM Industrial Facilities Catalog
app.get('/api/osm/facilities', (req, res) => {
  const minLat = parseFloat(req.query.minLat);
  const minLon = parseFloat(req.query.minLon);
  const maxLat = parseFloat(req.query.maxLat);
  const maxLon = parseFloat(req.query.maxLon);

  if (!isNaN(minLat) && !isNaN(minLon) && !isNaN(maxLat) && !isNaN(maxLon)) {
    return res.json({ facilities: getFacilitiesInBBox(minLat, minLon, maxLat, maxLon) });
  }

  res.json({ facilities: getAllFacilities() });
});

// 7. Fire Stations Geospatial Directory
app.get('/api/firestations', (req, res) => {
  res.json({
    count: getAllFireStations().length,
    fireStations: getAllFireStations()
  });
});

// 8. Incident Assessment & Emergency Hazard Modeling with Fire Station Dispatch
app.post('/api/analyze/incident', (req, res) => {
  try {
    const hotspot = req.body.hotspot;
    if (!hotspot) {
      return res.status(400).json({ error: 'Hotspot details required' });
    }

    const lat = readNumber(hotspot.lat, hotspot.latitude, hotspot.Lat, hotspot.y);
    const lon = readNumber(hotspot.lon, hotspot.longitude, hotspot.Lon, hotspot.x);
    const classification = classifyThermalAnomaly(hotspot);
    const frp = classification.radiometry.frp;

    // Environmental dispersion vector (mock meteorological wind angle 45 deg, 15 km/h)
    const windSpeedKmh = 14.5;
    const windDirectionDeg = 55; // Blowing towards NE

    // Evacuation perimeter zones (meters)
    const blastRadius = classification.anomaly.blastRadiusMeters || Math.round(90 * Math.pow(frp, 0.4));
    const isolationZoneMeters = Math.max(800, blastRadius * 2);
    const downwindToxicZoneMeters = Math.max(1500, blastRadius * 4.5);

    // Compute Nearest Emergency Fire Stations with estimated transit ETA
    const nearestStations = findNearestFireStations(lat, lon, 3);

    // Recommended Response Package based on thermal intensity
    const recommendedTenders = Math.max(2, Math.round(frp / 25));
    const responsePackage = {
      foamTendersRequired: recommendedTenders,
      hazmatUnitsRequired: frp > 60 ? 2 : 1,
      aerialPlatforms: frp > 100 ? 2 : 1,
      waterSlurrySupplyLPM: Math.round(frp * 250)
    };

    res.json({
      incidentId: `INC-${Date.now().toString(36).toUpperCase()}`,
      timestamp: new Date().toISOString(),
      classification,
      hazardModel: {
        blastRadiusMeters: blastRadius,
        immediateIsolationZoneMeters: isolationZoneMeters,
        downwindProtectiveActionZoneMeters: downwindToxicZoneMeters,
        windVector: {
          speedKmh: windSpeedKmh,
          directionDeg: windDirectionDeg,
          directionCardinal: 'NE'
        }
      },
      nearestFireStations: nearestStations,
      responsePackage: responsePackage,
      emergencyChecklist: [
        `Activate District Disaster Incident Command System (ICS).`,
        `Transmit automated dispatch telemetry to nearest responder: ${nearestStations[0] ? nearestStations[0].name : 'Regional Fire Command'} (ETA: ${nearestStations[0] ? nearestStations[0].etaMinutes : 5} mins).`,
        `Establish immediate perimeter isolation zone (${isolationZoneMeters}m radius).`,
        `Issue downwind toxic plume alert along ${windDirectionDeg}° (NE) corridor up to ${downwindToxicZoneMeters}m.`,
        `Deploy ${recommendedTenders}x Heavy Class-B Foam Tenders and ${responsePackage.hazmatUnitsRequired}x Hazmat units to target tank cooling.`
      ]
    });
  } catch (err) {
    console.error('Error in /api/analyze/incident:', err);
    res.status(500).json({ error: 'Incident analysis error', details: err.message });
  }
});

// 9. Real-Time Emergency Dispatch Broadcast API (SMS via TextBelt)
app.post('/api/dispatch/alert', async (req, res) => {
  try {
    const { incidentId, stationId, stationName, facilityName, coordinates, blastRadius } = req.body;
    const targetPhone = req.body.phone || process.env.EMERGENCY_DISPATCH_PHONE || '+916302646117';

    // Build concise SMS (SMS max ~160 chars per segment)
    const coordStr = coordinates
      ? `${coordinates.lat.toFixed(4)}N ${coordinates.lon.toFixed(4)}E`
      : 'See map';
    const mapUrl = coordinates
      ? `maps.google.com/?q=${coordinates.lat},${coordinates.lon}`
      : '';

    const smsMessage =
`FIRECAST EMERGENCY ALERT
Incident: ${incidentId || 'INC-LIVE'}
Facility: ${facilityName || 'Industrial Zone'}
Coords: ${coordStr}
Station: ${stationName || 'Regional Fire Unit'}
Blast Zone: ${blastRadius || 800}m
ACTION: CODE-3 IMMEDIATE DISPATCH
Map: ${mapUrl}`;

    console.log(`\n🚨 ================= EMERGENCY SMS DISPATCH =================`);
    console.log(`INCIDENT:     ${incidentId || 'INC-LIVE'}`);
    console.log(`FACILITY:     ${facilityName || 'Industrial Site'}`);
    console.log(`COORDINATES:  ${coordStr}`);
    console.log(`STATION:      ${stationName || stationId}`);
    console.log(`TARGET PHONE: ${targetPhone}`);
    console.log(`SMS MESSAGE:\n${smsMessage}`);
    console.log(`TIMESTAMP:    ${new Date().toISOString()}`);
    console.log(`=============================================================\n`);

    // Send real SMS via TextBelt
    let smsResult = { success: false, error: 'Not attempted' };
    let smsStatus = 'SMS_QUEUED';
    try {
      smsResult = await sendSMS(targetPhone, smsMessage);
      smsStatus = smsResult.success ? 'SMS_DELIVERED' : 'SMS_FAILED';
      console.log('TextBelt SMS result:', smsResult);
    } catch (smsErr) {
      console.error('SMS send error:', smsErr.message);
      smsStatus = 'SMS_ERROR';
      smsResult = { success: false, error: smsErr.message };
    }

    const dispatchId = `DSP-${Date.now().toString(36).toUpperCase()}`;

    res.json({
      success: true,
      dispatchId,
      transmissionStatus: smsStatus,
      smsDelivered: smsResult.success,
      smsQuotaRemaining: smsResult.quotaRemaining,
      smsError: smsResult.error || null,
      acknowledgedBy: stationName || 'Central Fire Dispatch Desk',
      targetPhone,
      alertText: smsMessage,
      dispatchedAt: new Date().toISOString(),
      radioChannel: 'VHF Ch 16 (156.800 MHz) & State Emergency Radio Network',
      message: smsResult.success
        ? `SMS successfully delivered to ${targetPhone} via TextBelt.`
        : `SMS dispatch attempted to ${targetPhone}. TextBelt free quota (1/day) may be exhausted — upgrade key for unlimited SMS.`
    });
  } catch (err) {
    console.error('Error in /api/dispatch/alert:', err);
    res.status(500).json({ error: 'Dispatch broadcast failed', details: err.message });
  }
});

// Catch-all route to serve SPA frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Start listening with a graceful fallback when the default port is already occupied.
function startServer(port) {
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`=====================================================`);
    console.log(` FireCast AI - Spaceborne Thermal Intelligence Engine `);
    console.log(` Server active on: http://localhost:${port}           `);
    console.log(` Direct IPv4 URL:  http://127.0.0.1:${port}           `);
    console.log(`=====================================================`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      const nextPort = port + 1;
      console.warn(`Port ${port} is in use. Retrying on ${nextPort}...`);
      startServer(nextPort);
      return;
    }

    console.error('Server startup error:', err);
    process.exit(1);
  });
}

startServer(PORT);
