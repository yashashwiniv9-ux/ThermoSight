/**
 * FireCast AI - Main Application Controller
 * Coordinates live NASA FIRMS satellite ingestion, OSM geospatial topology,
 * real-time AI classification pipeline, interactive filtering, and incident response.
 */

let allHotspots = [];
let filteredHotspots = [];
let allFacilities = [];
let allFireStations = [];
let selectedHotspot = null;

// Filter State
const activeCategories = new Set([
  'ROUTINE_INDUSTRIAL_FLARE',
  'ACCIDENTAL_INDUSTRIAL_FIRE',
  'MINING_SMELTING_ACTIVITY',
  'AGRICULTURAL_BURNING',
  'WILDFIRE_FOREST_FIRE'
]);
let minFRPFilter = 0;
let timelineHourFilter = 24; // 24 = all hours

document.addEventListener('DOMContentLoaded', async () => {
  // 1. Initialize Telemetry Charts
  if (window.AnalyticsEngine) {
    window.AnalyticsEngine.initCharts();
  }

  // 2. Initialize GIS Map (Centered over India)
  if (window.GISMap) {
    window.GISMap.initMap([22.5, 78.9], 5, handleHotspotSelection);
  }

  // 3. Load OSM Industrial Facilities
  await loadIndustrialFacilities();

  // 3b. Load Fire Stations
  await loadFireStations();

  // 4. Bind UI Event Listeners
  bindEventListeners();

  // 5. Load Default Live Real-Time Satellite Feed for India
  await loadPresetOrLive('live_india');
});

/**
 * Load OSM Industrial Facilities from server
 */
async function loadIndustrialFacilities() {
  try {
    const res = await fetch('/api/osm/facilities');
    const data = await res.json();
    allFacilities = data.facilities || [];
    if (window.GISMap) {
      window.GISMap.renderFacilities(allFacilities);
    }
  } catch (err) {
    console.warn('Failed to load industrial facilities:', err);
  }
}

/**
 * Load Fire Stations from server and render on map
 */
async function loadFireStations() {
  try {
    const res = await fetch('/api/firestations');
    const data = await res.json();
    allFireStations = data.fireStations || [];
    if (window.GISMap) {
      window.GISMap.renderFireStations(allFireStations);
    }
    console.log(`🚒 Loaded ${allFireStations.length} fire stations onto map.`);
  } catch (err) {
    console.warn('Failed to load fire stations:', err);
  }
}

/**
 * Load Satellite Data: Preset Corridor or Live NASA FIRMS Feed
 */
async function loadPresetOrLive(selectionKey) {
  showLoadingStatus(true, 'Acquiring satellite telemetry...');

  try {
    let url = '';
    let center = [29.72, -95.15];
    let zoom = 11;
    let label = 'VIIRS 375m & MODIS';

    if (selectionKey.startsWith('live_')) {
      const region = selectionKey.replace('live_', '');
      url = `/api/firms/live?region=${region}&limit=350`;
      label = `NASA FIRMS LIVE NRT · ${region.toUpperCase()}`;
    } else {
      url = `/api/presets/${selectionKey}`;
    }

    const res = await fetch(url);
    const data = await res.json();

    allHotspots = data.hotspots || [];

    // Extract center & zoom if preset
    if (data.preset) {
      center = data.preset.center;
      zoom = data.preset.zoom;
      label = `${data.preset.name} · Spaceborne Telemetry`;
    } else if (allHotspots.length > 0) {
      // Auto-center on first hotspot
      center = [allHotspots[0].lat, allHotspots[0].lon];
      zoom = 9;
    }

    // Update status badge
    document.getElementById('telemetry-source-label').innerText = label;

    // Center map
    if (window.GISMap) {
      window.GISMap.flyToLocation(center[0], center[1], zoom);
    }

    // Apply active filters and render
    applyFilters();

    // Fit camera to view all active hotspots across the region
    if (window.GISMap && allHotspots.length > 1) {
      window.GISMap.fitBoundsToHotspots(allHotspots);
    } else if (window.GISMap) {
      window.GISMap.flyToLocation(center[0], center[1], zoom);
    }

    // Select first or most severe hotspot for telemetry inspection without forcibly overriding camera
    const severeIncident = allHotspots.find(h => h.category === 'ACCIDENTAL_INDUSTRIAL_FIRE');
    const targetHotspot = severeIncident || allHotspots[0];
    if (targetHotspot) {
      handleHotspotSelection(targetHotspot, false); // false = do not re-zoom map camera
    }
  } catch (err) {
    console.error('Error loading satellite feed:', err);
    alert('Failed to load satellite data: ' + err.message);
  } finally {
    showLoadingStatus(false);
  }
}

/**
 * Filter hotspots according to active categories, FRP slider, and timeline
 */
function applyFilters() {
  filteredHotspots = allHotspots.filter(h => {
    // 1. Category check
    if (!activeCategories.has(h.category)) return false;

    // 2. Minimum FRP check
    const frp = h.radiometry ? h.radiometry.frp : (h.frp || 0);
    if (frp < minFRPFilter) return false;

    // 3. Timeline check (hour filter 0-23, or 24 for all)
    if (timelineHourFilter < 24 && h.acqTime) {
      const hour = parseInt(h.acqTime.substring(0, 2), 10);
      if (!isNaN(hour) && hour > timelineHourFilter) return false;
    }

    return true;
  });

  // Render on Map
  if (window.GISMap) {
    window.GISMap.renderHotspots(filteredHotspots);
  }

  // Update Telemetry Charts & Ribbon
  updateKPIs(allHotspots, filteredHotspots);
  if (window.AnalyticsEngine) {
    window.AnalyticsEngine.updateAnalytics(filteredHotspots);
  }
}

/**
 * Update Top KPI Ribbon Counters
 */
function updateKPIs(totalList, currentFiltered) {
  let flares = 0;
  let accidents = 0;
  let mining = 0;
  let agri = 0;
  let wildfire = 0;
  let totalPowerMW = 0;

  totalList.forEach(h => {
    const cat = h.category;
    const frp = h.radiometry ? h.radiometry.frp : (h.frp || 0);
    totalPowerMW += frp;

    if (cat === 'ROUTINE_INDUSTRIAL_FLARE') flares++;
    else if (cat === 'ACCIDENTAL_INDUSTRIAL_FIRE') accidents++;
    else if (cat === 'MINING_SMELTING_ACTIVITY') mining++;
    else if (cat === 'AGRICULTURAL_BURNING') agri++;
    else if (cat === 'WILDFIRE_FOREST_FIRE') wildfire++;
  });

  document.getElementById('kpi-total-hotspots').innerText = totalList.length;
  document.getElementById('kpi-flare-count').innerText = flares;
  document.getElementById('kpi-accident-count').innerText = accidents;
  document.getElementById('kpi-mining-count').innerText = mining;
  document.getElementById('kpi-agri-count').innerText = agri;
  document.getElementById('kpi-wildfire-count').innerText = wildfire;

  const totalPowerGW = (totalPowerMW / 1000).toFixed(2);
  document.getElementById('kpi-total-power').innerText = `${totalPowerGW} GW`;

  // Filter count badge
  document.getElementById('filtered-count-badge').innerText = `${currentFiltered.length} / ${totalList.length}`;

  // Update chip count badges
  document.getElementById('badge-count-flare').innerText = flares;
  document.getElementById('badge-count-accident').innerText = accidents;
  document.getElementById('badge-count-mining').innerText = mining;
  document.getElementById('badge-count-agri').innerText = agri;
  document.getElementById('badge-count-wildfire').innerText = wildfire;

  // Highlight active KPI items in the top ribbon
  document.querySelectorAll('.kpi-item[data-category]').forEach(item => {
    const cat = item.getAttribute('data-category');
    if (cat === 'ALL') {
      item.classList.toggle('active-filter', activeCategories.size === 5);
    } else {
      item.classList.toggle('active-filter', activeCategories.size === 1 && activeCategories.has(cat));
    }
  });
}

/**
 * Hotspot Selection Handler: Populate Inspector Drawer
 */
function handleHotspotSelection(hotspot, shouldZoom = true) {
  selectedHotspot = hotspot;

  // Zoom map towards hotspot gently if requested
  if (window.GISMap) {
    if (shouldZoom) {
      window.GISMap.flyToLocation(hotspot.lat, hotspot.lon, 13);
    }
    window.GISMap.renderIncidentHazardZone(hotspot);
  }

  const inspectorBody = document.getElementById('inspector-body');
  document.getElementById('inspector-sat-badge').innerText = hotspot.satellite || 'VIIRS-NPP';

  const isAccident = hotspot.category === 'ACCIDENTAL_INDUSTRIAL_FIRE';
  const confidence = hotspot.confidence || 85;
  const frp = hotspot.radiometry ? hotspot.radiometry.frp.toFixed(1) : (hotspot.frp || 0);
  const t4 = hotspot.radiometry ? hotspot.radiometry.t4.toFixed(1) : 340;
  const t5 = hotspot.radiometry ? hotspot.radiometry.t5.toFixed(1) : 300;
  const deltaT = hotspot.radiometry ? hotspot.radiometry.deltaT.toFixed(1) : (t4 - t5).toFixed(1);
  const daynight = hotspot.radiometry ? (hotspot.radiometry.isNight ? 'NIGHT (01:30 LT)' : 'DAY (13:30 LT)') : 'DAY';

  // Spatial facility
  const facilityName = hotspot.spatial ? hotspot.spatial.facilityName : 'Non-industrial terrain';
  const facilityType = hotspot.spatial ? hotspot.spatial.facilityType : 'Open Land';
  const operator = hotspot.spatial ? hotspot.spatial.facilityOperator : 'N/A';
  const dist = hotspot.spatial ? hotspot.spatial.distToIndustrial : 0;
  const isInside = hotspot.spatial ? hotspot.spatial.isInsideFacility : false;

  // Temporal persistence
  const tpi = hotspot.temporal ? (hotspot.temporal.tpi * 100).toFixed(0) : 15;
  const isPersistent = hotspot.temporal ? hotspot.temporal.isPersistent : false;

  // Explainability items
  const xaiItems = hotspot.explainability || [
    { feature: 'Radiometric Signature', impact: '+40% Thermal Energy', detail: 'Consistent with observed MWIR emission' }
  ];

  const xaiHtml = xaiItems.map(item => `
    <div class="xai-item" style="border-left-color: ${hotspot.categoryColor};">
      <div class="xai-item-head">
        <span>${item.feature}</span>
        <span class="xai-impact" style="color: ${hotspot.categoryColor};">${item.impact}</span>
      </div>
      <div class="xai-detail">${item.detail}</div>
    </div>
  `).join('');

  inspectorBody.innerHTML = `
    <!-- Top Hero Card -->
    <div class="hotspot-hero-card" style="border-color: ${hotspot.categoryColor}40;">
      <div class="category-badge-lg ${hotspot.badgeClass}">
        <i class="fa-solid ${isAccident ? 'fa-triangle-exclamation' : 'fa-fire'}"></i>
        ${hotspot.categoryName}
      </div>

      <div class="confidence-meter-box">
        <div class="confidence-header">
          <span>AI Classification Confidence:</span>
          <span class="pct" style="color: ${hotspot.categoryColor};">${confidence}%</span>
        </div>
        <div class="confidence-bar-bg">
          <div class="confidence-bar-fill" style="width: ${confidence}%; background: ${hotspot.categoryColor};"></div>
        </div>
      </div>

      <div style="font-size: 0.72rem; color: var(--text-muted); display: flex; justify-content: space-between;">
        <span>Coords: <b>${hotspot.lat.toFixed(4)}°, ${hotspot.lon.toFixed(4)}°</b></span>
        <span>Acquired: <b>${hotspot.acqDate || '2026-09-22'} ${hotspot.acqTime || '02:35'} UTC</b></span>
      </div>
    </div>

    <!-- Emergency Action Advisory (Only for Accidental Industrial Fires) -->
    ${isAccident ? `
      <div class="emergency-banner">
        <div class="emergency-header">
          <i class="fa-solid fa-bell"></i>
          <span>CRITICAL INDUSTRIAL EMERGENCY ADVISORY</span>
        </div>
        <div class="emergency-text">
          <b>Thermal surge exceeds facility baseline by ${hotspot.anomaly.zScore || 3.8}σ.</b>
          Estimated blast / severe thermal radiation radius: <b>${hotspot.anomaly.blastRadiusMeters || 850}m</b>.
          Downwind toxic vapor plume vector projected at <b>55° NE (15 km/h)</b>.
        </div>
        <button class="btn-emergency-action" id="btn-view-incident-protocol">
          <i class="fa-solid fa-shield-halved"></i> Launch Emergency Incident Protocol
        </button>
      </div>
    ` : ''}

    <!-- Radiometric Telemetry Matrix -->
    <div>
      <div class="facility-title" style="margin-bottom: 8px;">
        <i class="fa-solid fa-satellite"></i> Spaceborne Radiometric Telemetry
      </div>
      <div class="telemetry-grid">
        <div class="telemetry-card">
          <span class="telemetry-label">Fire Radiative Power</span>
          <span class="telemetry-value" style="color: #fbbf24;">${frp}<span class="telemetry-unit">MW</span></span>
        </div>
        <div class="telemetry-card">
          <span class="telemetry-label">MWIR Band (T4)</span>
          <span class="telemetry-value" style="color: var(--color-cyan);">${t4}<span class="telemetry-unit">K</span></span>
        </div>
        <div class="telemetry-card">
          <span class="telemetry-label">LWIR Band (T5)</span>
          <span class="telemetry-value">${t5}<span class="telemetry-unit">K</span></span>
        </div>
        <div class="telemetry-card">
          <span class="telemetry-label">Sub-Pixel Emitter (ΔT)</span>
          <span class="telemetry-value" style="color: #38bdf8;">+${deltaT}<span class="telemetry-unit">K</span></span>
        </div>
      </div>
    </div>

    <!-- Spatial & OpenStreetMap Context -->
    <div class="spatial-facility-card">
      <div class="facility-title">
        <i class="fa-solid fa-map-location-dot"></i> OSM Spatial Topology & Land-Use
      </div>
      <div class="facility-name">${facilityName}</div>
      <div class="facility-meta-row">
        <span>Operator:</span>
        <span style="color: var(--text-main); font-weight: 500;">${operator}</span>
      </div>
      <div class="facility-meta-row">
        <span>Facility Type:</span>
        <span style="color: var(--text-main);">${facilityType}</span>
      </div>
      <div class="facility-meta-row">
        <span>Spatial Position:</span>
        <span style="color: ${isInside ? 'var(--color-agri)' : 'var(--text-muted)'}; font-weight: 600;">
          ${isInside ? '● Co-located Inside Facility Perimeter' : `${dist}m from perimeter`}
        </span>
      </div>
    </div>

    <!-- Temporal Persistence Profiling -->
    <div class="spatial-facility-card">
      <div class="facility-title">
        <i class="fa-solid fa-clock-rotate-left"></i> Multi-Temporal Persistence Profiler
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 4px;">
        <span style="font-size: 0.78rem;">Recurrence Frequency (TPI):</span>
        <span style="font-family: var(--font-mono); font-size: 1rem; font-weight: 700; color: ${isPersistent ? 'var(--color-flare)' : 'var(--text-muted)'};">
          ${tpi}%
        </span>
      </div>
      <div style="font-size: 0.72rem; color: var(--text-dim); margin-top: 4px;">
        ${isPersistent 
          ? 'Stationary emitter recurring continuously across orbital revisits. Characteristic of routine industrial flaring or smelting kilns.' 
          : 'Transient event with low recurrence history. Characteristic of wildfire propagation, seasonal stubble, or sudden industrial explosions.'}
      </div>
    </div>

    <!-- Explainable AI (XAI) Attribution Breakdown -->
    <div class="xai-section">
      <div class="xai-title">
        <i class="fa-solid fa-brain"></i> Explainable AI (XAI) Feature Attribution
      </div>
      <div class="xai-list">
        ${xaiHtml}
      </div>
    </div>
  `;

  // Bind emergency button if available
  const emergencyBtn = document.getElementById('btn-view-incident-protocol');
  if (emergencyBtn) {
    emergencyBtn.addEventListener('click', () => openIncidentDossier(hotspot));
  }
}

/**
 * Open Emergency Incident Intelligence Dossier Modal
 */
async function openIncidentDossier(hotspot) {
  try {
    const res = await fetch('/api/analyze/incident', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hotspot })
    });
    const incidentData = await res.json();

    const reportContent = document.getElementById('incident-report-content');
    const hazard = incidentData.hazardModel;
    const checklist = incidentData.emergencyChecklist;
    const nearestStations = incidentData.nearestFireStations || [];
    const responsePackage = incidentData.responsePackage || {};

    // Build fire station cards with dispatch buttons
    const stationCardsHtml = nearestStations.map((st, idx) => `
      <div class="station-card">
        <div class="station-name"><i class="fa-solid fa-shield-halved"></i> ${st.name}</div>
        <div class="station-type">${st.type}</div>
        <div class="station-meta">
          <span>Distance:</span> <span class="meta-val">${st.distanceKm} km</span>
          <span>ETA:</span> <span class="meta-val">${st.etaMinutes} min</span>
          <span>Hotline:</span> <span class="meta-val">${st.hotline}</span>
          <span>Crew:</span> <span class="meta-val">${st.crewCapacity} personnel</span>
          <span>Radio:</span> <span class="meta-val">${st.radioFreq}</span>
          <span>Status:</span> <span class="meta-val" style="color: #34d399;">● ${st.status}</span>
        </div>
        <button class="btn-dispatch-alert" id="btn-dispatch-${idx}" data-station-id="${st.id}" data-station-name="${st.name}">
          <i class="fa-solid fa-tower-broadcast"></i> Dispatch Emergency Alert to ${st.name.split(' ').slice(0, 3).join(' ')}
        </button>
        <div id="dispatch-result-${idx}" style="display: none;"></div>
      </div>
    `).join('');

    reportContent.innerHTML = `
      <div style="background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.4); padding: 12px; border-radius: 8px; margin-bottom: 12px;">
        <div style="font-size: 0.75rem; color: #ff6b6b; font-weight: 700; text-transform: uppercase;">Incident Identifier: ${incidentData.incidentId}</div>
        <div style="font-size: 1.1rem; font-weight: 700; color: #fff; margin-top: 4px;">${hotspot.spatial.facilityName}</div>
        <div style="font-size: 0.75rem; color: var(--text-muted);">Operator: ${hotspot.spatial.facilityOperator} · Coordinates: ${hotspot.lat.toFixed(4)}°, ${hotspot.lon.toFixed(4)}°</div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px;">
        <div class="telemetry-card">
          <span class="telemetry-label">Blast Radius</span>
          <span class="telemetry-value" style="color: #ef4444;">${hazard.blastRadiusMeters}<span class="telemetry-unit">m</span></span>
        </div>
        <div class="telemetry-card">
          <span class="telemetry-label">Isolation Perimeter</span>
          <span class="telemetry-value" style="color: #f59e0b;">${hazard.immediateIsolationZoneMeters}<span class="telemetry-unit">m</span></span>
        </div>
        <div class="telemetry-card">
          <span class="telemetry-label">Downwind Toxic Zone</span>
          <span class="telemetry-value" style="color: #ff6b6b;">${hazard.downwindProtectiveActionZoneMeters}<span class="telemetry-unit">m</span></span>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px;">
        <div class="telemetry-card">
          <span class="telemetry-label">Foam Tenders</span>
          <span class="telemetry-value" style="color: #3b82f6;">${responsePackage.foamTendersRequired || 2}<span class="telemetry-unit">units</span></span>
        </div>
        <div class="telemetry-card">
          <span class="telemetry-label">Hazmat Units</span>
          <span class="telemetry-value" style="color: #f59e0b;">${responsePackage.hazmatUnitsRequired || 1}<span class="telemetry-unit">units</span></span>
        </div>
        <div class="telemetry-card">
          <span class="telemetry-label">Water Supply</span>
          <span class="telemetry-value" style="color: #06b6d4;">${responsePackage.waterSlurrySupplyLPM || 5000}<span class="telemetry-unit">LPM</span></span>
        </div>
      </div>

      <div style="margin-bottom: 12px;">
        <div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px;">
          Atmospheric Dispersion & Wind Vector
        </div>
        <div style="background: rgba(0,0,0,0.3); padding: 8px 12px; border-radius: 6px; font-size: 0.78rem; font-family: var(--font-mono); color: var(--color-cyan);">
          Wind Vector: ${hazard.windVector.speedKmh} km/h towards ${hazard.windVector.directionDeg}° (${hazard.windVector.directionCardinal}) · Toxic plume buffer active
        </div>
      </div>

      <!-- Nearest Fire Stations & Dispatch -->
      <div style="margin-bottom: 12px;">
        <div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: #93c5fd; margin-bottom: 8px;">
          <i class="fa-solid fa-fire-extinguisher"></i> Nearest Emergency Fire Stations (${nearestStations.length})
        </div>
        ${stationCardsHtml || '<div style="font-size: 0.78rem; color: var(--text-dim);">No fire stations in proximity database.</div>'}
      </div>

      <div>
        <div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px;">
          Mandatory Emergency Response Protocols (ICS-Compliant)
        </div>
        <ul style="padding-left: 20px; font-size: 0.78rem; color: #f1f5f9; display: flex; flex-direction: column; gap: 6px;">
          ${checklist.map(item => `<li>${item}</li>`).join('')}
        </ul>
      </div>
    `;

    // Bind dispatch buttons
    nearestStations.forEach((st, idx) => {
      const btn = document.getElementById(`btn-dispatch-${idx}`);
      if (btn) {
        btn.addEventListener('click', async () => {
          if (btn.classList.contains('dispatched')) return;
          btn.disabled = true;
          btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Transmitting Alert...';

          try {
            const dispatchRes = await fetch('/api/dispatch/alert', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                incidentId: incidentData.incidentId,
                stationId: st.id,
                stationName: st.name,
                facilityName: hotspot.spatial.facilityName,
                coordinates: { lat: hotspot.lat, lon: hotspot.lon },
                blastRadius: hazard.blastRadiusMeters,
                dispatchChannels: ['VHF Radio', 'CAP-Alert', 'SMS']
              })
            });
            const dispatchData = await dispatchRes.json();

            btn.classList.add('dispatched');
            btn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Alert Transmitted Successfully';

            const resultDiv = document.getElementById(`dispatch-result-${idx}`);
            resultDiv.style.display = 'block';

            const smsDelivered = dispatchData.smsDelivered;
            const statusColor = smsDelivered ? '#34d399' : '#f59e0b';
            const statusIcon = smsDelivered ? 'fa-circle-check' : 'fa-triangle-exclamation';
            const statusLabel = smsDelivered ? 'SMS DELIVERED' : 'SMS QUEUED / QUOTA EXCEEDED';

            resultDiv.innerHTML = `
              <div class="dispatch-success-banner">
                <div><i class="fa-solid fa-tower-broadcast"></i> <b>Emergency SMS Dispatch Confirmed</b></div>
                <div style="margin-top: 4px;">Dispatch ID: <span class="dispatch-id">${dispatchData.dispatchId}</span></div>
                <div style="display:flex;align-items:center;gap:6px;margin-top:6px;">
                  <i class="fa-solid ${statusIcon}" style="color:${statusColor};"></i>
                  <span style="color:${statusColor};font-weight:700;font-size:0.8rem;">${statusLabel}</span>
                </div>
                <div style="margin-top:4px;">Target: <b>${dispatchData.targetPhone}</b></div>
                <div style="margin-top:4px;">Acknowledged by: <b>${dispatchData.acknowledgedBy}</b></div>
                <div style="margin-top:8px;padding:8px;background:rgba(0,0,0,0.3);border-radius:6px;font-family:monospace;font-size:0.72rem;color:#94a3b8;white-space:pre-wrap;">${dispatchData.alertText}</div>
                <div style="font-size:0.7rem;color:#94a3b8;margin-top:6px;">${dispatchData.message}</div>
              </div>
            `;

            // SMS was sent server-side — no client popup needed

          } catch (err) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Dispatch Failed — Retry';
            console.error('Dispatch error:', err);
          }
        });
      }
    });

    document.getElementById('modal-incident').classList.add('active');
  } catch (err) {
    console.error('Error generating incident dossier:', err);
  }
}

/**
 * Bind all UI Button and Filter Interactions
 */
function bindEventListeners() {
  // Preset / Corridor Selector
  const presetSelect = document.getElementById('preset-select');
  presetSelect.addEventListener('change', (e) => {
    loadPresetOrLive(e.target.value);
  });

  // Refresh Feed Button
  document.getElementById('btn-refresh-feed').addEventListener('click', () => {
    loadPresetOrLive(presetSelect.value);
  });

  // Category Filter Chips
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const cat = chip.getAttribute('data-category');
      if (activeCategories.has(cat)) {
        activeCategories.delete(cat);
        chip.classList.remove('active');
      } else {
        activeCategories.add(cat);
        chip.classList.add('active');
      }
      applyFilters();
    });
  });

  // Top KPI Ribbon Items: Click to filter category directly
  document.querySelectorAll('.kpi-item[data-category]').forEach(item => {
    item.addEventListener('click', () => {
      const cat = item.getAttribute('data-category');
      const allChips = document.querySelectorAll('.filter-chip');

      if (cat === 'ALL') {
        // Reset: show all 5 categories
        activeCategories.clear();
        ['ROUTINE_INDUSTRIAL_FLARE', 'ACCIDENTAL_INDUSTRIAL_FIRE', 'MINING_SMELTING_ACTIVITY', 'AGRICULTURAL_BURNING', 'WILDFIRE_FOREST_FIRE'].forEach(c => activeCategories.add(c));
        allChips.forEach(chip => chip.classList.add('active'));
      } else {
        // If clicking an already isolated category, toggle back to all
        if (activeCategories.size === 1 && activeCategories.has(cat)) {
          ['ROUTINE_INDUSTRIAL_FLARE', 'ACCIDENTAL_INDUSTRIAL_FIRE', 'MINING_SMELTING_ACTIVITY', 'AGRICULTURAL_BURNING', 'WILDFIRE_FOREST_FIRE'].forEach(c => activeCategories.add(c));
          allChips.forEach(chip => chip.classList.add('active'));
        } else {
          // Isolate this single category
          activeCategories.clear();
          activeCategories.add(cat);
          allChips.forEach(chip => {
            const c = chip.getAttribute('data-category');
            chip.classList.toggle('active', c === cat);
          });
        }
      }
      applyFilters();
    });
  });

  // FRP Range Slider
  const frpSlider = document.getElementById('filter-frp-slider');
  frpSlider.addEventListener('input', (e) => {
    minFRPFilter = parseFloat(e.target.value);
    document.getElementById('val-frp-slider').innerText = `${minFRPFilter} MW`;
    applyFilters();
  });

  // Timeline Slider
  const timelineSlider = document.getElementById('timeline-slider');
  timelineSlider.addEventListener('input', (e) => {
    timelineHourFilter = parseInt(e.target.value, 10);
    const label = timelineHourFilter === 24 
      ? 'All 24h Cycles' 
      : `Overpasses <= ${String(timelineHourFilter).padStart(2, '0')}:00 UTC`;
    document.getElementById('timeline-current-time').innerText = label;
    applyFilters();
  });

  // Timeline Play / Pause Loop
  const btnTimelinePlay = document.getElementById('btn-timeline-play');
  let timelinePlayInterval = null;
  if (btnTimelinePlay) {
    btnTimelinePlay.addEventListener('click', () => {
      if (timelinePlayInterval) {
        clearInterval(timelinePlayInterval);
        timelinePlayInterval = null;
        btnTimelinePlay.innerHTML = '<i class="fa-solid fa-play"></i>';
      } else {
        btnTimelinePlay.innerHTML = '<i class="fa-solid fa-pause"></i>';
        if (parseInt(timelineSlider.value, 10) >= 24) {
          timelineSlider.value = 0;
        }
        timelinePlayInterval = setInterval(() => {
          let curr = parseInt(timelineSlider.value, 10) + 1;
          if (curr > 24) {
            curr = 0;
          }
          timelineSlider.value = curr;
          timelineHourFilter = curr;
          const label = curr === 24 
            ? 'All 24h Cycles' 
            : `Overpasses <= ${String(curr).padStart(2, '0')}:00 UTC`;
          document.getElementById('timeline-current-time').innerText = label;
          applyFilters();
        }, 1200);
      }
    });
  }

  // Basemap Switcher Buttons
  document.querySelectorAll('.layer-btn[data-basemap]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.layer-btn[data-basemap]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const basemapKey = btn.getAttribute('data-basemap');
      if (window.GISMap) {
        window.GISMap.switchBasemap(basemapKey);
      }
    });
  });

  // Heatmap Toggle
  const btnHeatmap = document.getElementById('btn-toggle-heatmap');
  let heatmapOn = true;
  btnHeatmap.addEventListener('click', () => {
    heatmapOn = !heatmapOn;
    btnHeatmap.classList.toggle('active', heatmapOn);
    if (window.GISMap) {
      window.GISMap.toggleHeatmap(heatmapOn);
    }
  });

  // Facilities Layer Toggle
  const btnFacilities = document.getElementById('btn-toggle-facilities');
  let facilitiesOn = true;
  btnFacilities.addEventListener('click', () => {
    facilitiesOn = !facilitiesOn;
    btnFacilities.classList.toggle('active', facilitiesOn);
    if (window.GISMap) {
      window.GISMap.toggleFacilities(facilitiesOn);
    }
  });

  // Fire Stations Layer Toggle
  const btnFireStations = document.getElementById('btn-toggle-firestations');
  let fireStationsOn = true;
  btnFireStations.addEventListener('click', () => {
    fireStationsOn = !fireStationsOn;
    btnFireStations.classList.toggle('active', fireStationsOn);
    if (window.GISMap) {
      window.GISMap.toggleFireStations(fireStationsOn);
    }
  });

  // Analytics Drawer Expand/Collapse Toggle
  const analyticsToggle = document.getElementById('analytics-toggle-header');
  const analyticsDrawer = document.getElementById('analytics-drawer');
  const analyticsIcon = document.getElementById('analytics-toggle-icon');
  const timelineBar = document.getElementById('timeline-bar');
  analyticsToggle.addEventListener('click', () => {
    const isCollapsed = analyticsDrawer.classList.toggle('collapsed');
    analyticsIcon.className = isCollapsed ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down';
    if (timelineBar) {
      timelineBar.style.bottom = isCollapsed ? '52px' : '304px';
    }
    setTimeout(() => {
      if (window.AnalyticsEngine && window.AnalyticsEngine.resizeCharts) {
        window.AnalyticsEngine.resizeCharts();
      }
    }, 360);
  });

  // Modal: Custom Ingest
  const modalIngest = document.getElementById('modal-ingestion');
  document.getElementById('btn-open-ingest-modal').addEventListener('click', () => {
    modalIngest.classList.add('active');
  });
  document.getElementById('btn-close-modal').addEventListener('click', () => {
    modalIngest.classList.remove('active');
  });
  document.getElementById('btn-cancel-modal').addEventListener('click', () => {
    modalIngest.classList.remove('active');
  });

  // Submit Custom Hotspots
  document.getElementById('btn-submit-custom').addEventListener('click', async () => {
    const rawInput = document.getElementById('input-custom-data').value.trim();
    if (!rawInput) {
      alert('Please enter hotspot data in JSON format.');
      return;
    }

    try {
      const parsed = JSON.parse(rawInput);
      const res = await fetch('/api/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hotspots: Array.isArray(parsed) ? parsed : [parsed] })
      });
      const data = await res.json();
      allHotspots = data.hotspots;
      modalIngest.classList.remove('active');
      applyFilters();
      if (allHotspots.length > 0) {
        handleHotspotSelection(allHotspots[0]);
      }
    } catch (e) {
      alert('Failed to parse and process custom data: ' + e.message);
    }
  });

  // Modal: Incident Report Close
  const modalIncident = document.getElementById('modal-incident');
  document.getElementById('btn-close-incident-modal').addEventListener('click', () => {
    modalIncident.classList.remove('active');
  });
  document.getElementById('btn-dismiss-incident').addEventListener('click', () => {
    modalIncident.classList.remove('active');
  });
  document.getElementById('btn-print-incident').addEventListener('click', () => {
    window.print();
  });

  // Export Intelligence Dossier
  document.getElementById('btn-export-dossier').addEventListener('click', exportGeoJSON);
}

/**
 * Export Classified Hotspots as GeoJSON file
 */
function exportGeoJSON() {
  const geojson = {
    type: 'FeatureCollection',
    metadata: {
      generator: 'FireCast AI',
      generatedAt: new Date().toISOString(),
      hotspotCount: filteredHotspots.length
    },
    features: filteredHotspots.map(h => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [h.lon, h.lat]
      },
      properties: {
        id: h.id,
        category: h.category,
        categoryName: h.categoryName,
        confidence: h.confidence,
        frp_mw: h.radiometry ? h.radiometry.frp : h.frp,
        brightness_t4_k: h.radiometry ? h.radiometry.t4 : h.bright_ti4,
        delta_t_k: h.radiometry ? h.radiometry.deltaT : 0,
        daynight: h.radiometry ? h.radiometry.daynight : h.daynight,
        facilityName: h.spatial ? h.spatial.facilityName : null,
        facilityOperator: h.spatial ? h.spatial.facilityOperator : null,
        isInsideFacility: h.spatial ? h.spatial.isInsideFacility : false,
        persistenceIndex: h.temporal ? h.temporal.tpi : 0,
        hazardLevel: h.hazardLevel
      }
    }))
  };

  const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/geo+json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `firecast_intel_${new Date().toISOString().split('T')[0]}.geojson`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function showLoadingStatus(isLoading, message = 'Loading...') {
  const pill = document.getElementById('satellite-status-pill');
  if (isLoading) {
    pill.style.opacity = '0.7';
  } else {
    pill.style.opacity = '1';
  }
}
