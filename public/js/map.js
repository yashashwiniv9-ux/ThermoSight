/**
 * FireCast AI - Interactive GIS Map Engine (Leaflet)
 * Handles satellite basemaps, custom radar markers, thermal heatmaps,
 * OSM industrial boundaries, and emergency hazard zones.
 */

let map = null;
let currentBasemap = null;
let basemaps = {};

let hotspotLayerGroup = null;
let heatmapLayer = null;
let facilityLayerGroup = null;
let hazardLayerGroup = null;
let fireStationLayerGroup = null;

let isHeatmapActive = true;
let isFacilitiesActive = true;
let isFireStationsActive = true;

/**
 * Initialize Leaflet Map
 */
function initMap(center = [29.72, -95.15], zoom = 11, onHotspotSelectCallback) {
  map = L.map('map-viewport', {
    center: center,
    zoom: zoom,
    zoomControl: false,
    attributionControl: false
  });

  // Re-position zoom control to top-right
  L.control.zoom({ position: 'topright' }).addTo(map);

  // Basemap 1: Esri World Imagery (High-Res Satellite)
  basemaps.satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, attribution: 'Esri World Imagery' }
  );

  // Basemap 2: Esri Dark Gray Canvas (Clean GIS Dark Basemap, No Watermark)
  basemaps.dark = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 16, attribution: 'Esri Dark Gray Canvas' }
  );

  // Basemap 3: NASA GIBS Day/Night Band (Night Lights / Combustion Glow)
  // Date parameter can use current or yesterday's date
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  basemaps.nightlights = L.tileLayer(
    `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_DayNightBand_ENCC/default/${dateStr}/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png`,
    { maxZoom: 8, attribution: 'NASA EOSDIS GIBS VIIRS Night Lights' }
  );

  // Set default basemap
  currentBasemap = basemaps.satellite;
  currentBasemap.addTo(map);

  // Initialize Layer Groups
  facilityLayerGroup = L.layerGroup().addTo(map);
  fireStationLayerGroup = L.layerGroup().addTo(map);
  hotspotLayerGroup = L.layerGroup().addTo(map);
  hazardLayerGroup = L.layerGroup().addTo(map);

  // Store selection callback
  window._onHotspotSelect = onHotspotSelectCallback;

  return map;
}

/**
 * Switch Active Basemap
 */
function switchBasemap(name) {
  if (!basemaps[name]) return;
  if (currentBasemap) map.removeLayer(currentBasemap);
  currentBasemap = basemaps[name];
  currentBasemap.addTo(map);
}

/**
 * Create custom animated pulsing radar marker for a thermal anomaly
 */
function createRadarMarker(hotspot) {
  const color = hotspot.categoryColor || '#f59e0b';
  const isAccident = hotspot.category === 'ACCIDENTAL_INDUSTRIAL_FIRE';

  const markerHtml = `
    <div class="radar-marker" title="${hotspot.categoryName} (${hotspot.radiometry.frp} MW)">
      <div class="radar-ping" style="background: ${color}; ${isAccident ? 'animation-duration: 1.0s;' : ''}"></div>
      <div class="radar-core" style="background: ${color};"></div>
    </div>
  `;

  const customIcon = L.divIcon({
    html: markerHtml,
    className: 'custom-radar-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  });

  const marker = L.marker([hotspot.lat, hotspot.lon], { icon: customIcon });

  // Tooltip
  const tooltipContent = `
    <div style="font-family: var(--font-body); font-size: 11px; color: #fff; background: rgba(10,15,29,0.95); padding: 6px 10px; border-radius: 6px; border: 1px solid ${color};">
      <div style="font-weight: 700; color: ${color};">${hotspot.categoryName}</div>
      <div>FRP: <b>${hotspot.radiometry.frp} MW</b> · Confidence: <b>${hotspot.confidence}%</b></div>
      <div style="font-size: 10px; color: #94a3b8;">${hotspot.spatial.facilityName}</div>
    </div>
  `;
  marker.bindTooltip(tooltipContent, { offset: [0, -12], direction: 'top' });

  marker.on('click', () => {
    if (window._onHotspotSelect) {
      window._onHotspotSelect(hotspot);
    }
  });

  return marker;
}

/**
 * Render Classified Hotspots and update Heatmap
 */
function renderHotspots(hotspots) {
  hotspotLayerGroup.clearLayers();
  if (hazardLayerGroup) hazardLayerGroup.clearLayers();

  if (!hotspots || hotspots.length === 0) {
    if (heatmapLayer) map.removeLayer(heatmapLayer);
    return;
  }

  const heatPoints = [];

  hotspots.forEach(h => {
    // Add Marker
    const marker = createRadarMarker(h);
    hotspotLayerGroup.addLayer(marker);

    // Heat point: [lat, lon, intensity (normalized FRP 0 to 1)]
    const intensity = Math.min(1.0, Math.max(0.2, (h.radiometry ? h.radiometry.frp : h.frp) / 80));
    heatPoints.push([h.lat, h.lon, intensity]);
  });

  // Rebuild Heatmap
  if (heatmapLayer) map.removeLayer(heatmapLayer);
  if (isHeatmapActive && heatPoints.length > 0 && typeof L.heatLayer === 'function') {
    heatmapLayer = L.heatLayer(heatPoints, {
      radius: 28,
      blur: 22,
      maxZoom: 14,
      gradient: {
        0.2: '#06b6d4',
        0.4: '#10b981',
        0.6: '#f59e0b',
        0.8: '#ef4444',
        1.0: '#ffffff'
      }
    }).addTo(map);
  }
}

/**
 * Render OSM Industrial Facilities & Polygons
 */
function renderFacilities(facilities) {
  facilityLayerGroup.clearLayers();
  if (!facilities || !isFacilitiesActive) return;

  facilities.forEach(fac => {
    if (fac.polygon && fac.polygon.length >= 3) {
      const poly = L.polygon(fac.polygon, {
        color: '#06b6d4',
        weight: 1.5,
        dashArray: '4, 4',
        fillColor: '#06b6d4',
        fillOpacity: 0.12
      });

      poly.bindTooltip(`
        <div style="font-family: var(--font-body); font-size: 11px; background: rgba(10,15,29,0.95); padding: 6px 10px; border-radius: 6px; border: 1px solid #06b6d4;">
          <div style="font-weight: 700; color: #06b6d4;"><i class="fa-solid fa-industry"></i> ${fac.name}</div>
          <div style="font-size: 10px; color: #cbd5e1;">Operator: ${fac.operator}</div>
          <div style="font-size: 10px; color: #94a3b8;">Type: ${fac.type}</div>
        </div>
      `, { sticky: true });

      facilityLayerGroup.addLayer(poly);
    } else if (fac.radius) {
      // Circle representation if polygon not explicitly supplied
      const circle = L.circle([fac.lat, fac.lon], {
        radius: fac.radius,
        color: '#06b6d4',
        weight: 1.2,
        dashArray: '3, 4',
        fillColor: '#06b6d4',
        fillOpacity: 0.08
      });
      circle.bindTooltip(`<b>${fac.name}</b><br><small>${fac.type}</small>`);
      facilityLayerGroup.addLayer(circle);
    }
  });
}

/**
 * Render Emergency Hazard Buffer & Plume Vector for Accidental Fire
 */
function renderIncidentHazardZone(hotspot) {
  hazardLayerGroup.clearLayers();
  if (!hotspot || hotspot.category !== 'ACCIDENTAL_INDUSTRIAL_FIRE') return;

  const lat = hotspot.lat;
  const lon = hotspot.lon;
  const blastRadius = hotspot.anomaly.blastRadiusMeters || 600;
  const isolationRadius = blastRadius * 2;

  // 1. Immediate Blast / Severe Thermal Damage Zone (Crimson)
  const blastCircle = L.circle([lat, lon], {
    radius: blastRadius,
    color: '#ef4444',
    weight: 2,
    fillColor: '#ef4444',
    fillOpacity: 0.35
  }).bindTooltip(`<b>Immediate Thermal Blast Zone: ${blastRadius}m</b>`, { permanent: false });
  hazardLayerGroup.addLayer(blastCircle);

  // 2. Isolation Perimeter (Amber Dashed)
  const isolationCircle = L.circle([lat, lon], {
    radius: isolationRadius,
    color: '#f59e0b',
    weight: 1.5,
    dashArray: '5, 5',
    fillColor: '#f59e0b',
    fillOpacity: 0.12
  }).bindTooltip(`<b>Perimeter Isolation Zone: ${isolationRadius}m</b>`, { permanent: false });
  hazardLayerGroup.addLayer(isolationCircle);

  // 3. Downwind Toxic Plume Dispersion Cone (Angle: 55° NE)
  const plumeLengthKm = (blastRadius * 4.5) / 1000;
  const angleDeg = 55;
  const spreadDeg = 25;

  const latOffset = (plumeLengthKm / 111.0);
  const lonOffset = (plumeLengthKm / (111.0 * Math.cos(lat * Math.PI / 180)));

  const tip1Lat = lat + latOffset * Math.cos((angleDeg - spreadDeg) * Math.PI / 180);
  const tip1Lon = lon + lonOffset * Math.sin((angleDeg - spreadDeg) * Math.PI / 180);
  const tip2Lat = lat + latOffset * Math.cos((angleDeg + spreadDeg) * Math.PI / 180);
  const tip2Lon = lon + lonOffset * Math.sin((angleDeg + spreadDeg) * Math.PI / 180);

  const plumePolygon = L.polygon([
    [lat, lon],
    [tip1Lat, tip1Lon],
    [tip2Lat, tip2Lon]
  ], {
    color: '#dc2626',
    weight: 1,
    dashArray: '3, 3',
    fillColor: '#ef4444',
    fillOpacity: 0.2
  }).bindTooltip('<b>Projected Toxic Vapor & Smoke Dispersion Vector (NE 15 km/h)</b>', { permanent: false });

  hazardLayerGroup.addLayer(plumePolygon);
}

/**
 * Create custom fire station marker (blue shield)
 */
function createFireStationMarker(station) {
  const markerHtml = `
    <div class="firestation-marker" title="${station.name}">
      <div class="firestation-ping"></div>
      <div class="firestation-core"><i class="fa-solid fa-fire-extinguisher" style="font-size: 10px;"></i></div>
    </div>
  `;

  const customIcon = L.divIcon({
    html: markerHtml,
    className: 'custom-firestation-icon',
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  });

  const marker = L.marker([station.lat, station.lon], { icon: customIcon });

  const equipmentList = (station.equipment || []).slice(0, 3).map(e => `<li>${e}</li>`).join('');
  const tooltipContent = `
    <div style="font-family: var(--font-body); font-size: 11px; color: #fff; background: rgba(10,15,29,0.96); padding: 8px 12px; border-radius: 8px; border: 1px solid rgba(59,130,246,0.5); max-width: 280px;">
      <div style="font-weight: 700; color: #93c5fd; margin-bottom: 2px;"><i class="fa-solid fa-shield-halved"></i> ${station.name}</div>
      <div style="font-size: 10px; color: #94a3b8; margin-bottom: 4px;">${station.type}</div>
      <div style="font-size: 10px; color: #cbd5e1;">Jurisdiction: ${station.jurisdiction || station.city}</div>
      <div style="font-size: 10px; color: #06b6d4; margin-top: 2px;">Hotline: <b>${station.hotline}</b></div>
      <div style="font-size: 10px; color: #94a3b8; margin-top: 2px;">Crew: <b>${station.crewCapacity}</b> · Radio: <b>${station.radioFreq}</b></div>
      ${equipmentList ? `<ul style="padding-left: 14px; font-size: 9px; color: #64748b; margin-top: 3px;">${equipmentList}</ul>` : ''}
    </div>
  `;
  marker.bindTooltip(tooltipContent, { offset: [0, -14], direction: 'top' });

  return marker;
}

/**
 * Render Fire Station markers on the map
 */
function renderFireStations(stations) {
  if (!fireStationLayerGroup) return;
  fireStationLayerGroup.clearLayers();
  if (!stations || !isFireStationsActive) return;

  stations.forEach(station => {
    const marker = createFireStationMarker(station);
    fireStationLayerGroup.addLayer(marker);
  });
}

/**
 * Toggle Heatmap
 */
function toggleHeatmap(active) {
  isHeatmapActive = active;
  if (!isHeatmapActive && heatmapLayer) {
    map.removeLayer(heatmapLayer);
  } else if (isHeatmapActive && heatmapLayer) {
    heatmapLayer.addTo(map);
  }
}

/**
 * Toggle Facilities Layer
 */
function toggleFacilities(active) {
  isFacilitiesActive = active;
  if (!isFacilitiesActive && facilityLayerGroup) {
    map.removeLayer(facilityLayerGroup);
  } else if (isFacilitiesActive && facilityLayerGroup) {
    facilityLayerGroup.addTo(map);
  }
}

/**
 * Toggle Fire Stations Layer
 */
function toggleFireStations(active) {
  isFireStationsActive = active;
  if (!isFireStationsActive && fireStationLayerGroup) {
    map.removeLayer(fireStationLayerGroup);
  } else if (isFireStationsActive && fireStationLayerGroup) {
    fireStationLayerGroup.addTo(map);
  }
}

/**
 * Fly map smoothly to coordinate
 */
function flyToLocation(lat, lon, zoom = 12) {
  if (map) {
    map.flyTo([lat, lon], zoom, { duration: 1.2 });
  }
}

/**
 * Automatically adjust map camera bounds to encompass all active hotspots
 */
function fitBoundsToHotspots(hotspots) {
  if (!map || !hotspots || hotspots.length === 0) return;
  const latLngs = hotspots.map(h => [h.lat, h.lon]);
  const bounds = L.latLngBounds(latLngs);
  map.fitBounds(bounds, { padding: [60, 60], maxZoom: 12 });
}

window.GISMap = {
  initMap,
  switchBasemap,
  renderHotspots,
  renderFacilities,
  renderFireStations,
  renderIncidentHazardZone,
  toggleHeatmap,
  toggleFacilities,
  toggleFireStations,
  flyToLocation,
  fitBoundsToHotspots
};
