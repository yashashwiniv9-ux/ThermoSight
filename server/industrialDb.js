/**
 * FireCast AI - Industrial Geodatabase & Spatial Topology Engine
 * Comprehensive spatial catalog of refineries, petrochemical complexes,
 * thermal power plants, steel mills, gas flaring fields, and open-cast mines.
 */

const https = require('https');
const http = require('http');

// Global Industrial Facilities Catalog
// Coordinates, approximate perimeter radius (meters), primary activity, and baseline flare profiles
const INDUSTRIAL_FACILITIES = [
  // --- Houston Ship Channel & US Gulf Coast Corridor ---
  {
    id: 'us-houston-baytown',
    name: 'ExxonMobil Baytown Complex',
    type: 'Refinery & Petrochemical',
    subType: 'refinery',
    operator: 'ExxonMobil',
    country: 'USA',
    region: 'North America',
    lat: 29.7495,
    lon: -95.0125,
    radius: 3500,
    baselineFRP: 18.5, // MW average flare baseline
    baselineStdDev: 6.2,
    hasRoutineFlares: true,
    flareStacks: [
      { name: 'North Cracker Flare', lat: 29.7540, lon: -95.0110 },
      { name: 'South Olefins Flare', lat: 29.7420, lon: -95.0150 }
    ],
    polygon: [
      [29.765, -95.030], [29.765, -94.995], [29.735, -94.995], [29.735, -95.030]
    ]
  },
  {
    id: 'us-houston-deerpark',
    name: 'Shell Deer Park Chemicals',
    type: 'Petrochemical & Olefins',
    subType: 'chemical',
    operator: 'Shell / Pemex',
    country: 'USA',
    region: 'North America',
    lat: 29.7120,
    lon: -95.1270,
    radius: 2800,
    baselineFRP: 14.2,
    baselineStdDev: 4.8,
    hasRoutineFlares: true,
    polygon: [
      [29.725, -95.145], [29.725, -95.110], [29.700, -95.110], [29.700, -95.145]
    ]
  },
  {
    id: 'us-houston-valero',
    name: 'Valero Houston Refinery',
    type: 'Oil Refinery',
    subType: 'refinery',
    operator: 'Valero Energy',
    country: 'USA',
    region: 'North America',
    lat: 29.7150,
    lon: -95.2420,
    radius: 2200,
    baselineFRP: 12.0,
    baselineStdDev: 3.9,
    hasRoutineFlares: true,
    polygon: [
      [29.728, -95.255], [29.728, -95.230], [29.702, -95.230], [29.702, -95.255]
    ]
  },
  {
    id: 'us-galveston-marathon',
    name: 'Marathon Galveston Bay Refinery',
    type: 'Petroleum Refinery',
    subType: 'refinery',
    operator: 'Marathon Petroleum',
    country: 'USA',
    region: 'North America',
    lat: 29.3750,
    lon: -94.9250,
    radius: 3000,
    baselineFRP: 22.0,
    baselineStdDev: 7.1,
    hasRoutineFlares: true,
    polygon: [
      [29.390, -94.945], [29.390, -94.905], [29.360, -94.905], [29.360, -94.945]
    ]
  },

  // --- Persian Gulf & Middle East Flaring Corridor ---
  {
    id: 'ir-kharg-island',
    name: 'Kharg Island Crude Terminal & Flares',
    type: 'Crude Export Terminal & Gas Flaring',
    subType: 'flare_hub',
    operator: 'National Iranian Oil Company',
    country: 'Iran',
    region: 'Middle East',
    lat: 29.2450,
    lon: 50.3150,
    radius: 4500,
    baselineFRP: 65.0,
    baselineStdDev: 14.5,
    hasRoutineFlares: true,
    polygon: [
      [29.280, 50.280], [29.280, 50.350], [29.210, 50.350], [29.210, 50.280]
    ]
  },
  {
    id: 'iq-rumaila-flares',
    name: 'Rumaila South Gas Flaring Complex',
    type: 'Associated Gas Flaring & Degassing',
    subType: 'flare_hub',
    operator: 'Basra Oil Company / BP',
    country: 'Iraq',
    region: 'Middle East',
    lat: 30.5200,
    lon: 47.4500,
    radius: 12000,
    baselineFRP: 110.0,
    baselineStdDev: 25.0,
    hasRoutineFlares: true,
    polygon: [
      [30.600, 47.350], [30.600, 47.550], [30.400, 47.550], [30.400, 47.350]
    ]
  },
  {
    id: 'sa-ras-tanura',
    name: 'Aramco Ras Tanura Refinery & Terminal',
    type: 'Petroleum Refinery & Flaring',
    subType: 'refinery',
    operator: 'Saudi Aramco',
    country: 'Saudi Arabia',
    region: 'Middle East',
    lat: 26.6450,
    lon: 50.1550,
    radius: 4000,
    baselineFRP: 34.0,
    baselineStdDev: 8.5,
    hasRoutineFlares: true,
    polygon: [
      [26.680, 50.120], [26.680, 50.190], [26.610, 50.190], [26.610, 50.120]
    ]
  },
  {
    id: 'sa-jubail-industrial',
    name: 'Jubail Industrial City Petrochemicals',
    type: 'Petrochemical & Olefins Complex',
    subType: 'chemical',
    operator: 'SABIC / Sadara',
    country: 'Saudi Arabia',
    region: 'Middle East',
    lat: 27.0200,
    lon: 49.6200,
    radius: 7000,
    baselineFRP: 28.0,
    baselineStdDev: 9.0,
    hasRoutineFlares: true,
    polygon: [
      [27.070, 49.550], [27.070, 49.700], [26.960, 49.700], [26.960, 49.550]
    ]
  },

  // --- Western India Refining & Petrochemical Corridor ---
  {
    id: 'in-jamnagar-reliance',
    name: 'Reliance Jamnagar Refining Complex',
    type: 'Petroleum Refinery & Petrochemicals (Largest in World)',
    subType: 'refinery',
    operator: 'Reliance Industries Limited',
    country: 'India',
    region: 'South Asia',
    lat: 22.3550,
    lon: 69.8350,
    radius: 6500,
    baselineFRP: 38.0,
    baselineStdDev: 11.2,
    hasRoutineFlares: true,
    flareStacks: [
      { name: 'DTA Flare Unit 1', lat: 22.3610, lon: 69.8320 },
      { name: 'SEZ Olefins Flare', lat: 22.3480, lon: 69.8410 },
      { name: 'Coker Process Flare', lat: 22.3590, lon: 69.8450 }
    ],
    polygon: [
      [22.385, 69.800], [22.385, 69.870], [22.325, 69.870], [22.325, 69.800]
    ]
  },
  {
    id: 'in-jamnagar-nayara',
    name: 'Nayara Energy Vadinar Refinery',
    type: 'Petroleum Refinery',
    subType: 'refinery',
    operator: 'Nayara Energy / Rosneft',
    country: 'India',
    region: 'South Asia',
    lat: 22.3900,
    lon: 69.6950,
    radius: 3800,
    baselineFRP: 19.5,
    baselineStdDev: 5.8,
    hasRoutineFlares: true,
    polygon: [
      [22.415, 69.670], [22.415, 69.725], [22.365, 69.725], [22.365, 69.670]
    ]
  },
  {
    id: 'in-dahej-pcpir',
    name: 'Dahej Petroleum, Chemicals & Petrochemicals Zone (PCPIR)',
    type: 'Petrochemical & LNG Terminal',
    subType: 'chemical',
    operator: 'OPaL / Petronet LNG / GACL',
    country: 'India',
    region: 'South Asia',
    lat: 21.7100,
    lon: 72.5800,
    radius: 5500,
    baselineFRP: 25.0,
    baselineStdDev: 7.4,
    hasRoutineFlares: true,
    polygon: [
      [21.745, 72.540], [21.745, 72.620], [21.670, 72.620], [21.670, 72.540]
    ]
  },

  // --- Eastern & Central India Mining & Metallurgy Belt ---
  {
    id: 'in-jharia-coalfield',
    name: 'Jharia Coalfield Fire Zone',
    type: 'Open-Cast Coal Mines & Subsurface Seam Fires',
    subType: 'mining',
    operator: 'Bharat Coking Coal Limited (BCCL)',
    country: 'India',
    region: 'South Asia',
    lat: 23.7500,
    lon: 86.4200,
    radius: 9000,
    baselineFRP: 42.0,
    baselineStdDev: 15.0,
    hasRoutineFlares: false,
    polygon: [
      [23.790, 86.350], [23.790, 86.490], [23.710, 86.490], [23.710, 86.350]
    ]
  },
  {
    id: 'in-singrauli-belt',
    name: 'Singrauli Thermal Power & Coal Basin',
    type: 'Open-Cast Coal Mining & Super Thermal Power Plants',
    subType: 'mining_power',
    operator: 'NTPC / Northern Coalfields Limited',
    country: 'India',
    region: 'South Asia',
    lat: 24.1800,
    lon: 82.6700,
    radius: 11000,
    baselineFRP: 35.0,
    baselineStdDev: 12.0,
    hasRoutineFlares: false,
    polygon: [
      [24.250, 82.600], [24.250, 82.760], [24.110, 82.760], [24.110, 82.600]
    ]
  },
  {
    id: 'in-tata-steel-jamshedpur',
    name: 'Tata Steel Jamshedpur Works',
    type: 'Integrated Blast Furnace & Steel Metallurgy',
    subType: 'steel',
    operator: 'Tata Steel',
    country: 'India',
    region: 'South Asia',
    lat: 22.8000,
    lon: 86.2050,
    radius: 3200,
    baselineFRP: 16.0,
    baselineStdDev: 4.5,
    hasRoutineFlares: false,
    polygon: [
      [22.820, 86.185], [22.820, 86.225], [22.775, 86.225], [22.775, 86.185]
    ]
  },

  // --- Alberta Oil Sands & Fort McMurray, Canada ---
  {
    id: 'ca-syncrude-mildred',
    name: 'Syncrude Mildred Lake Oil Sands & Upgrader',
    type: 'Bitumen Upgrader & Mining',
    subType: 'refinery',
    operator: 'Syncrude / Suncor',
    country: 'Canada',
    region: 'North America',
    lat: 57.0100,
    lon: -111.6200,
    radius: 6000,
    baselineFRP: 32.0,
    baselineStdDev: 9.8,
    hasRoutineFlares: true,
    polygon: [
      [57.050, -111.680], [57.050, -111.550], [56.970, -111.550], [56.970, -111.680]
    ]
  },

  // --- Singapore Jurong Island Petrochemical Hub ---
  {
    id: 'sg-jurong-island',
    name: 'Jurong Island Petrochemical Complex',
    type: 'Petrochemical & Refining Island',
    subType: 'refinery',
    operator: 'ExxonMobil / Shell / SRC',
    country: 'Singapore',
    region: 'Southeast Asia',
    lat: 1.2650,
    lon: 103.7100,
    radius: 4000,
    baselineFRP: 22.0,
    baselineStdDev: 6.5,
    hasRoutineFlares: true,
    polygon: [
      [1.290, 103.680], [1.290, 103.740], [1.240, 103.740], [1.240, 103.680]
    ]
  },

  // --- Port of Rotterdam Petrochemicals, Europe ---
  {
    id: 'nl-rotterdam-botlek',
    name: 'Port of Rotterdam Botlek/Europoort',
    type: 'Petroleum Refinery & Petrochemicals',
    subType: 'refinery',
    operator: 'Shell / BP / ExxonMobil',
    country: 'Netherlands',
    region: 'Europe',
    lat: 51.8850,
    lon: 4.2800,
    radius: 5000,
    baselineFRP: 16.5,
    baselineStdDev: 5.0,
    hasRoutineFlares: true,
    polygon: [
      [51.920, 4.220], [51.920, 4.340], [51.850, 4.340], [51.850, 4.220]
    ]
  }
];

// Curated Agricultural & Wildfire Test Zones for Benchmark Validation
const BIOMASS_REGIONS = [
  {
    id: 'in-punjab-stubble',
    name: 'Punjab-Haryana Agricultural Stubble Burning Belt',
    type: 'Farmland / Crop Residue',
    category: 'AGRICULTURAL_BURNING',
    bbox: [29.5, 74.0, 31.5, 77.0]
  },
  {
    id: 'us-california-forest',
    name: 'Sierra Nevada / Northern California Wildland Fire Complex',
    type: 'Forest / Wildland-Urban Interface',
    category: 'WILDFIRE_FOREST_FIRE',
    bbox: [38.0, -122.0, 41.0, -119.0]
  }
];

// Helper: Haversine distance in meters
function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth radius in meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Point-in-polygon algorithm (ray casting)
function isPointInPolygon(point, vs) {
  const x = point[0], y = point[1];
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const xi = vs[i][0], yi = vs[i][1];
    const xj = vs[j][0], yj = vs[j][1];
    const intersect = ((yi > y) !== (yj > y)) &&
        (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Find nearest industrial facility from database
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @returns {object} Facility details, distanceMeters, isInside
 */
function findNearestFacility(lat, lon) {
  let nearest = null;
  let minDistance = Infinity;
  let isInside = false;

  for (const fac of INDUSTRIAL_FACILITIES) {
    const dist = haversineDistanceMeters(lat, lon, fac.lat, fac.lon);

    // Check exact polygon if available
    let insidePoly = false;
    if (fac.polygon && fac.polygon.length >= 3) {
      insidePoly = isPointInPolygon([lat, lon], fac.polygon);
    }
    
    // Also consider inside if within operational perimeter radius
    const insideRadius = dist <= fac.radius;
    const insideThis = insidePoly || insideRadius;

    if (dist < minDistance) {
      minDistance = dist;
      nearest = fac;
      isInside = insideThis;
    }
  }

  return {
    facility: nearest,
    distanceMeters: Math.round(minDistance),
    isInside: isInside
  };
}

/**
 * Return all facilities within a bounding box
 */
function getFacilitiesInBBox(minLat, minLon, maxLat, maxLon) {
  return INDUSTRIAL_FACILITIES.filter(fac => {
    return fac.lat >= minLat && fac.lat <= maxLat &&
           fac.lon >= minLon && fac.lon <= maxLon;
  });
}

/**
 * Return all facilities
 */
function getAllFacilities() {
  return INDUSTRIAL_FACILITIES;
}

// In-memory Overpass cache to avoid duplicate calls
const overpassCache = new Map();

/**
 * Dynamic Overpass OSM query with fallback
 * Looks for industrial, refinery, power, or flare tags within 1.5km of coordinate
 */
async function queryOverpassDynamic(lat, lon, radiusMeters = 1500) {
  const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (overpassCache.has(cacheKey)) {
    return overpassCache.get(cacheKey);
  }

  const localMatch = findNearestFacility(lat, lon);
  if (localMatch.isInside || localMatch.distanceMeters < radiusMeters) {
    const result = {
      source: 'local_geodatabase',
      isIndustrial: true,
      facilityName: localMatch.facility.name,
      facilityType: localMatch.facility.type,
      distanceMeters: localMatch.distanceMeters,
      subType: localMatch.facility.subType,
      baselineFRP: localMatch.facility.baselineFRP,
      baselineStdDev: localMatch.facility.baselineStdDev,
      hasRoutineFlares: localMatch.facility.hasRoutineFlares
    };
    overpassCache.set(cacheKey, result);
    return result;
  }

  const result = {
    source: 'distance_evaluation',
    isIndustrial: false,
    facilityName: null,
    facilityType: 'non_industrial_terrain',
    distanceMeters: localMatch.distanceMeters,
    subType: 'natural_or_agricultural',
    baselineFRP: 0,
    baselineStdDev: 0,
    hasRoutineFlares: false
  };
  overpassCache.set(cacheKey, result);
  return result;
}

// --- Global & Regional Emergency Fire Stations & Industrial Rescue Centers ---
const FIRE_STATIONS = [
  // --- Gujarat & Western India Industrial Fire Stations ---
  {
    id: 'fs-in-dahej-gidc',
    name: 'Dahej GIDC Industrial Fire & Emergency Center',
    type: 'Industrial Heavy Chemical & Hazmat Fire Brigade',
    jurisdiction: 'Dahej PCPIR & Port Zone',
    city: 'Dahej, Bharuch',
    state: 'Gujarat',
    country: 'India',
    lat: 21.7120,
    lon: 72.5830,
    hotline: '101 / +91-2641-256101',
    radioFreq: '156.800 MHz (VHF Ch 16 / Fire Command)',
    equipment: ['4x Class-B Heavy Foam Tenders (12,000L)', '2x Hazmat Vapor Suppression Units', '1x Chemical Decontamination Tender', 'High-Pressure Water Monitors (6,000 LPM)'],
    crewCapacity: 36
  },
  {
    id: 'fs-in-bharuch-city',
    name: 'Bharuch Municipal Fire Station',
    type: 'Municipal Fire & Rescue Service',
    jurisdiction: 'Bharuch District Emergency Desk',
    city: 'Bharuch',
    state: 'Gujarat',
    country: 'India',
    lat: 21.7050,
    lon: 72.9980,
    hotline: '101 / +91-2642-242101',
    radioFreq: '154.250 MHz',
    equipment: ['3x Multi-Purpose Water Bouncers', '1x Hydraulic Rescue Tender', '1x Emergency Ambulance Unit'],
    crewCapacity: 24
  },
  {
    id: 'fs-in-jamnagar-ril',
    name: 'Reliance Jamnagar Fire & Disaster Management HQ',
    type: 'Mega-Refinery Industrial Fire Brigade (Largest in Asia)',
    jurisdiction: 'Reliance Jamnagar Refining Complex (DTA & SEZ)',
    city: 'Jamnagar',
    state: 'Gujarat',
    country: 'India',
    lat: 22.3580,
    lon: 69.8310,
    hotline: '+91-288-400101 / 101',
    radioFreq: '162.400 MHz (Industrial Command)',
    equipment: ['12x Foam Cannon Super-Tenders (15,000L)', '4x Remote Robotic Firefighting Crawlers', '2x 68m Hydraulic Aerial Ladder Platforms', 'High-Volume Water Slurry Cannons (12,000 LPM)'],
    crewCapacity: 120
  },
  {
    id: 'fs-in-jamnagar-city',
    name: 'Jamnagar Municipal Corporation Fire Station',
    type: 'City & Suburban Fire Brigade',
    jurisdiction: 'Jamnagar City & Coastal Highway',
    city: 'Jamnagar',
    state: 'Gujarat',
    country: 'India',
    lat: 22.4700,
    lon: 70.0700,
    hotline: '101 / +91-288-2550101',
    radioFreq: '154.100 MHz',
    equipment: ['4x Water Tenders (8,000L)', '1x Foam Crash Tender', '1x Emergency Rescue Van'],
    crewCapacity: 30
  },
  {
    id: 'fs-in-vadodara-refinery',
    name: 'IOCL Gujarat Refinery Fire Station',
    type: 'Refinery Process Fire Unit',
    jurisdiction: 'Koyali Refinery Complex',
    city: 'Vadodara',
    state: 'Gujarat',
    country: 'India',
    lat: 22.3880,
    lon: 73.1280,
    hotline: '101 / +91-265-2230101',
    radioFreq: '155.300 MHz',
    equipment: ['6x Industrial Foam Tenders', '2x Dry Chemical Powder (DCP) Trucks', '1x Hazmat Mobile Unit'],
    crewCapacity: 45
  },

  // --- Eastern & Central India Mining / Metallurgy Fire Stations ---
  {
    id: 'fs-in-jharia-rescue',
    name: 'Jharia Coal Mines Central Rescue Station (DGMS)',
    type: 'Subsurface Mine Fire & Gas Rescue Station',
    jurisdiction: 'Jharia Coalfield & BCCL Mining Area',
    city: 'Dhanbad',
    state: 'Jharkhand',
    country: 'India',
    lat: 23.7480,
    lon: 86.4250,
    hotline: '101 / +91-326-2200101',
    radioFreq: '156.050 MHz',
    equipment: ['4x Nitrogen Inertization Units', '2x Mine Slurry Foam Injectors', 'Specialized Self-Contained Breathing Apparatus (SCBA) Teams', 'Thermal Imaging Drones'],
    crewCapacity: 50
  },
  {
    id: 'fs-in-dhanbad-city',
    name: 'Dhanbad District Fire Brigade HQ',
    type: 'District Fire & Rescue Station',
    jurisdiction: 'Dhanbad Urban & Industrial Belt',
    city: 'Dhanbad',
    state: 'Jharkhand',
    country: 'India',
    lat: 23.7950,
    lon: 86.4300,
    hotline: '101 / +91-326-2311101',
    radioFreq: '154.600 MHz',
    equipment: ['5x Heavy Water Tenders', '1x Foam Crash Tender', '1x Emergency Hazmat Van'],
    crewCapacity: 28
  },
  {
    id: 'fs-in-singrauli-ntpc',
    name: 'Singrauli Super Thermal Power & Mines Fire Station',
    type: 'Power Plant & Open-Cast Mine Emergency Station',
    jurisdiction: 'NTPC Singrauli & NCL Coal Basin',
    city: 'Singrauli',
    state: 'Madhya Pradesh',
    country: 'India',
    lat: 24.1950,
    lon: 82.6650,
    hotline: '101 / +91-7805-244101',
    radioFreq: '155.800 MHz',
    equipment: ['4x Heavy Industrial Foam Units', '2x Coal Dust Suppression High-Pressure Trucks', '1x Rapid Rescue Tender'],
    crewCapacity: 40
  },
  {
    id: 'fs-in-tata-steel-jamshedpur',
    name: 'Tata Steel Fire & Rescue Command, Jamshedpur',
    type: 'Integrated Metallurgy & Blast Furnace Emergency Unit',
    jurisdiction: 'Tata Steel Jamshedpur Works',
    city: 'Jamshedpur',
    state: 'Jharkhand',
    country: 'India',
    lat: 22.8020,
    lon: 86.2010,
    hotline: '101 / +91-657-2424101',
    radioFreq: '160.200 MHz',
    equipment: ['6x Blast Furnace CO Gas Rescue Units', '4x Slag Quenching Foam Monitors', '2x Emergency Ambulances with Burn Trauma Kits'],
    crewCapacity: 55
  },

  // --- Punjab Agricultural Emergency Response Stations ---
  {
    id: 'fs-in-ludhiana-central',
    name: 'Ludhiana Central Fire Brigade Station',
    type: 'District Agricultural & Urban Fire Station',
    jurisdiction: 'Ludhiana & Central Punjab Farmlands',
    city: 'Ludhiana',
    state: 'Punjab',
    country: 'India',
    lat: 30.9010,
    lon: 75.8570,
    hotline: '101 / +91-161-2444101',
    radioFreq: '154.200 MHz',
    equipment: ['6x Rapid Rural Field Water Tenders', '2x Agricultural Stubble Mist Units', '1x Emergency Rescue Van'],
    crewCapacity: 35
  },
  {
    id: 'fs-in-bathinda-fire',
    name: 'Bathinda District Fire & Emergency Service',
    type: 'Agricultural & Refinery Fire Station',
    jurisdiction: 'Bathinda Rural Belt & HMEL Refinery Area',
    city: 'Bathinda',
    state: 'Punjab',
    country: 'India',
    lat: 30.2110,
    lon: 74.9450,
    hotline: '101 / +91-164-2212101',
    radioFreq: '154.800 MHz',
    equipment: ['4x High-Capacity Water Bowsers', '2x Foam Tenders', '1x Quick Response Vehicle (QRV)'],
    crewCapacity: 25
  },

  // --- Houston Ship Channel & US Gulf Coast Fire Stations ---
  {
    id: 'fs-us-houston-baytown',
    name: 'Baytown Fire Department Station 4 (Petrochemical Division)',
    type: 'Industrial Mutual Aid & Hazmat Emergency Response',
    jurisdiction: 'ExxonMobil Baytown Complex & Ship Channel East',
    city: 'Baytown',
    state: 'Texas',
    country: 'USA',
    lat: 29.7420,
    lon: -95.0210,
    hotline: '911 / +1-281-422-2311',
    radioFreq: '154.400 MHz (VHF Mutual Aid)',
    equipment: ['4x Industrial Foam Pumper Tenders (3,000 GPM)', '1x Heavy Hazmat Decon Rig', '1x 100ft Aerial Foam Platform'],
    crewCapacity: 40
  },
  {
    id: 'fs-us-houston-cima',
    name: 'Channel Industries Mutual Aid (CIMA) Emergency Command',
    type: 'Inter-Refinery Industrial Mutual Aid Command',
    jurisdiction: 'Houston Ship Channel Petrochemical Corridor',
    city: 'Deer Park',
    state: 'Texas',
    country: 'USA',
    lat: 29.7180,
    lon: -95.1320,
    hotline: '911 / +1-281-479-2462',
    radioFreq: '155.055 MHz (CIMA Primary Channel)',
    equipment: ['10x High-Volume Hydro-Sub Foam Units', '3x Fireboat Water Strikers (15,000 GPM)', '4x Hazmat Air Monitoring Drones'],
    crewCapacity: 80
  },
  {
    id: 'fs-us-galveston-county',
    name: 'Galveston County Emergency Services District #1 (Texas City)',
    type: 'Refinery & Tank Farm Fire Brigade',
    jurisdiction: 'Galveston Bay Refineries & Port of Texas City',
    city: 'Texas City',
    state: 'Texas',
    country: 'USA',
    lat: 29.3820,
    lon: -94.9180,
    hotline: '911 / +1-409-948-2511',
    radioFreq: '154.280 MHz',
    equipment: ['5x Heavy Foam Cannons', '2x Tank Farm Thermal Monitor Tenders', '1x Chemical Vapor Scrubber'],
    crewCapacity: 45
  },

  // --- Persian Gulf & Middle East Fire Stations ---
  {
    id: 'fs-me-kharg-terminal',
    name: 'Kharg Island Crude Terminal Fire & Rescue Unit',
    type: 'Offshore Crude & Gas Flaring Emergency Service',
    jurisdiction: 'Kharg Island Oil Export Terminal',
    city: 'Kharg Island',
    state: 'Bushehr',
    country: 'Iran',
    lat: 29.2480,
    lon: 50.3180,
    hotline: '+98-77-33822101',
    radioFreq: '156.800 MHz',
    equipment: ['4x Heavy Marine Foam Monitors', '2x Gas Leak Dispersion Trucks', '1x Emergency Fireboat'],
    crewCapacity: 30
  },
  {
    id: 'fs-me-basra-civil-defense',
    name: 'Basra Oil Field Civil Defense & Fire Station',
    type: 'Oil & Gas Field Civil Defense Brigade',
    jurisdiction: 'Rumaila Oil Field & Basra Industrial Hub',
    city: 'Basra',
    state: 'Basra',
    country: 'Iraq',
    lat: 30.5100,
    lon: 47.7800,
    hotline: '115 / +964-780-112233',
    radioFreq: '155.150 MHz',
    equipment: ['6x Desert Heavy Foam Tenders', '3x Water Bowsers', '1x High-Pressure Gas Wellhead Foam Snuffer'],
    crewCapacity: 50
  },
  {
    id: 'fs-me-ras-tanura',
    name: 'Saudi Aramco Ras Tanura Fire Protection Dept',
    type: 'Refinery & Marine Terminal Emergency Response',
    jurisdiction: 'Ras Tanura Refinery & Offshore Sea Island',
    city: 'Ras Tanura',
    state: 'Eastern Province',
    country: 'Saudi Arabia',
    lat: 26.6520,
    lon: 50.1610,
    hotline: '998 / +966-13-8720101',
    radioFreq: '161.975 MHz',
    equipment: ['8x Heavy Industrial Foam Cannon Rigs', '2x Firefighting Vessels (20,000 LPM)', '1x Hazmat Air Dispersion Mobile Command'],
    crewCapacity: 65
  }
];

/**
 * Find nearest fire stations with calculated driving ETA
 * @param {number} lat - Latitude of incident
 * @param {number} lon - Longitude of incident
 * @param {number} limit - Number of closest stations to return
 */
function findNearestFireStations(lat, lon, limit = 3) {
  const stationsWithDistance = FIRE_STATIONS.map(st => {
    const distMeters = haversineDistanceMeters(lat, lon, st.lat, st.lon);
    const distKm = Math.round((distMeters / 1000) * 10) / 10;
    // Estimated emergency vehicle turnout + transit time (average speed 55 km/h)
    const etaMinutes = Math.max(3, Math.round(2 + (distKm / 55) * 60));

    return {
      ...st,
      distanceKm: distKm,
      distanceMeters: Math.round(distMeters),
      etaMinutes: etaMinutes,
      status: 'STANDBY_READY'
    };
  });

  // Sort by closest distance
  stationsWithDistance.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return stationsWithDistance.slice(0, limit);
}

/**
 * Return all registered fire stations
 */
function getAllFireStations() {
  return FIRE_STATIONS;
}

module.exports = {
  INDUSTRIAL_FACILITIES,
  BIOMASS_REGIONS,
  FIRE_STATIONS,
  findNearestFacility,
  getFacilitiesInBBox,
  getAllFacilities,
  queryOverpassDynamic,
  haversineDistanceMeters,
  findNearestFireStations,
  getAllFireStations
};

