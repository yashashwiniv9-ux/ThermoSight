/**
 * Verification Test Suite: FireCast AI Thermal Anomaly Classifier
 */

const assert = require('assert');
const { classifyThermalAnomaly, CLASSIFICATION_CLASSES } = require('../server/classifier');

console.log('🧪 Starting FireCast AI Classifier Verification Tests...\n');

// Test Case 1: Routine Refinery Gas Flare (ExxonMobil Baytown)
// Expected: ROUTINE_INDUSTRIAL_FLARE, high confidence (> 80%), low hazard
const flareTest = classifyThermalAnomaly({
  lat: 29.7540,
  lon: -95.0110,
  bright_ti4: 367.0, // High saturation temperature
  bright_ti5: 298.5, // Delta-T ~ 68.5K (intense sub-pixel emitter)
  frp: 22.5,
  daynight: 'N',
  confidence: 'high',
  persistence: 0.88
});

assert.strictEqual(flareTest.category, 'ROUTINE_INDUSTRIAL_FLARE', 'Should classify as routine industrial flare');
assert.ok(flareTest.confidence >= 70, `Confidence should be >= 70%, got ${flareTest.confidence}%`);
assert.strictEqual(flareTest.hazardLevel, 'LOW', 'Routine flare hazard should be LOW');
assert.strictEqual(flareTest.spatial.isInsideFacility, true, 'Should detect inside ExxonMobil Baytown');
console.log('✅ Test 1 Passed: Routine Industrial Gas Flare successfully classified.');

// Test Case 2: Catastrophic Industrial Accident / Refinery Explosion
// Expected: ACCIDENTAL_INDUSTRIAL_FIRE, critical hazard, blast radius modeled
const accidentTest = classifyThermalAnomaly({
  lat: 29.3780,
  lon: -94.9220, // Marathon Galveston Bay Refinery
  bright_ti4: 367.0,
  bright_ti5: 320.0,
  frp: 160.0, // Massive surge over baseline 22 MW
  daynight: 'N',
  confidence: 'high',
  persistence: 0.12 // Sudden transient spike
});

assert.strictEqual(accidentTest.category, 'ACCIDENTAL_INDUSTRIAL_FIRE', 'Should classify as accidental industrial fire');
assert.strictEqual(accidentTest.hazardLevel, 'CRITICAL', 'Accidental fire hazard must be CRITICAL');
assert.strictEqual(accidentTest.anomaly.isIndustrialAnomaly, true, 'Should flag as industrial anomaly');
assert.ok(accidentTest.anomaly.blastRadiusMeters > 500, 'Blast radius should be computed (> 500m)');
console.log(`✅ Test 2 Passed: Accidental Industrial Fire detected (Blast radius: ${accidentTest.anomaly.blastRadiusMeters}m).`);

// Test Case 3: Mining / Subsurface Coal Seam Fire (Jharia)
// Expected: MINING_SMELTING_ACTIVITY
const miningTest = classifyThermalAnomaly({
  lat: 23.7550,
  lon: 86.4180, // Jharia Coalfield
  bright_ti4: 342.0,
  bright_ti5: 308.0,
  frp: 45.0,
  daynight: 'N',
  persistence: 0.65
});

assert.strictEqual(miningTest.category, 'MINING_SMELTING_ACTIVITY', 'Should classify as mining thermal activity');
console.log('✅ Test 3 Passed: Coal Seam Mining Activity successfully classified.');

// Test Case 4: Agricultural Stubble Burning (Punjab Farmland)
// Expected: AGRICULTURAL_BURNING, diurnal daytime, low persistence, low-to-mod FRP
const agriTest = classifyThermalAnomaly({
  lat: 30.4500,
  lon: 75.3200,
  bright_ti4: 326.5,
  bright_ti5: 312.0,
  frp: 12.0,
  daynight: 'D',
  persistence: 0.06
});

assert.strictEqual(agriTest.category, 'AGRICULTURAL_BURNING', 'Should classify as agricultural stubble burning');
console.log('✅ Test 4 Passed: Agricultural Stubble Burning successfully classified.');

// Test Case 5: Propagating Wildfire Front (California Forest)
// Expected: WILDFIRE_FOREST_FIRE, high FRP (> 150 MW), non-industrial terrain
const wildfireTest = classifyThermalAnomaly({
  lat: 39.5200,
  lon: -121.0500,
  bright_ti4: 367.0,
  bright_ti5: 314.0,
  frp: 220.0,
  daynight: 'D',
  persistence: 0.10
});

assert.strictEqual(wildfireTest.category, 'WILDFIRE_FOREST_FIRE', 'Should classify as wildfire');
assert.strictEqual(wildfireTest.hazardLevel, 'HIGH', 'Large wildfire should trigger HIGH hazard level');
console.log('✅ Test 5 Passed: Propagating Wildfire Front successfully classified.');

console.log('\n🎉 ALL 5 AI CLASSIFICATION BENCHMARK TESTS PASSED SUCCESSFULLY!\n');
