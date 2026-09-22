/**
 * Verification Test Suite: NASA FIRMS Client & Presets
 */

const assert = require('assert');
const { getAllPresets, getPresetRegion, getLiveFIRMSData } = require('../server/firmsClient');

console.log('🧪 Starting NASA FIRMS Client Verification Tests...\n');

// Test 1: Presets Catalog
const presets = getAllPresets();
assert.ok(presets.length >= 5, `Should have at least 5 presets, got ${presets.length}`);
console.log(`✅ Test 1 Passed: Found ${presets.length} curated presets.`);

// Test 2: Houston Preset Data
const houston = getPresetRegion('houston');
assert.strictEqual(houston.id, 'houston');
assert.ok(houston.hotspots.length > 0, 'Houston preset must have hotspots');
console.log(`✅ Test 2 Passed: Houston preset contains ${houston.hotspots.length} verified satellite detections.`);

// Test 3: Live FIRMS Ingestion (or graceful fallback)
(async () => {
  try {
    console.log('📡 Testing live NASA FIRMS feed connection...');
    const result = await getLiveFIRMSData('south_asia', 50);
    assert.ok(result.data.length > 0, 'FIRMS feed should return active hotspots');
    console.log(`✅ Test 3 Passed: Live NASA FIRMS feed returned ${result.data.length} hotspots (Source: ${result.source}).`);
    console.log('\n🎉 ALL FIRMS TESTS PASSED SUCCESSFULLY!\n');
  } catch (err) {
    console.error('❌ FIRMS Test Failed:', err);
    process.exit(1);
  }
})();
