/**
 * FireCast AI - Interactive Chart.js Telemetry Analytics
 */

let categoryChart = null;
let frpChart = null;
let diurnalChart = null;

function initCharts() {
  const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false
      },
      tooltip: {
        backgroundColor: 'rgba(10, 15, 29, 0.9)',
        titleFont: { family: 'Outfit', size: 12 },
        bodyFont: { family: 'JetBrains Mono', size: 11 },
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        padding: 8
      }
    }
  };

  // 1. Category Breakdown Donut Chart
  const ctxCategory = document.getElementById('chart-category-donut');
  if (ctxCategory) {
    categoryChart = new Chart(ctxCategory, {
      type: 'doughnut',
      data: {
        labels: ['Routine Flare', 'Industrial Accident', 'Mining & Smelting', 'Crop Stubble', 'Wildfire'],
        datasets: [{
          data: [0, 0, 0, 0, 0],
          backgroundColor: [
            '#f59e0b',
            '#ef4444',
            '#eab308',
            '#10b981',
            '#8b5cf6'
          ],
          borderColor: '#0a0f1d',
          borderWidth: 2,
          hoverOffset: 4
        }]
      },
      options: {
        ...commonOptions,
        cutout: '68%'
      }
    });
  }

  // 2. FRP Spectrum Bar Chart
  const ctxFRP = document.getElementById('chart-frp-spectrum');
  if (ctxFRP) {
    frpChart = new Chart(ctxFRP, {
      type: 'bar',
      data: {
        labels: ['<10 MW', '10-30', '30-75', '75-150', '>150 MW'],
        datasets: [{
          label: 'Hotspots',
          data: [0, 0, 0, 0, 0],
          backgroundColor: [
            'rgba(16, 185, 129, 0.7)',
            'rgba(6, 182, 212, 0.7)',
            'rgba(245, 158, 11, 0.7)',
            'rgba(239, 68, 68, 0.7)',
            'rgba(220, 38, 38, 0.9)'
          ],
          borderColor: 'transparent',
          borderRadius: 4
        }]
      },
      options: {
        ...commonOptions,
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 9 } }
          },
          y: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 9 }, stepSize: 1 }
          }
        }
      }
    });
  }

  // 3. Diurnal Day/Night Cycle Chart
  const ctxDiurnal = document.getElementById('chart-diurnal-donut');
  if (ctxDiurnal) {
    diurnalChart = new Chart(ctxDiurnal, {
      type: 'doughnut',
      data: {
        labels: ['Daytime (Solar)', 'Nighttime (Thermal Pure)'],
        datasets: [{
          data: [0, 0],
          backgroundColor: ['#38bdf8', '#6366f1'],
          borderColor: '#0a0f1d',
          borderWidth: 2
        }]
      },
      options: {
        ...commonOptions,
        cutout: '72%'
      }
    });
  }
}

/**
 * Update chart data based on active hotspots
 */
function updateAnalytics(hotspots) {
  if (!hotspots || hotspots.length === 0) return;

  const counts = {
    ROUTINE_INDUSTRIAL_FLARE: 0,
    ACCIDENTAL_INDUSTRIAL_FIRE: 0,
    MINING_SMELTING_ACTIVITY: 0,
    AGRICULTURAL_BURNING: 0,
    WILDFIRE_FOREST_FIRE: 0
  };

  const frpBuckets = [0, 0, 0, 0, 0];
  let dayCount = 0;
  let nightCount = 0;

  hotspots.forEach(h => {
    // Categories
    if (counts[h.category] !== undefined) {
      counts[h.category]++;
    }

    // FRP
    const frp = h.radiometry ? h.radiometry.frp : (h.frp || 0);
    if (frp < 10) frpBuckets[0]++;
    else if (frp < 30) frpBuckets[1]++;
    else if (frp < 75) frpBuckets[2]++;
    else if (frp < 150) frpBuckets[3]++;
    else frpBuckets[4]++;

    // Diurnal
    const isNight = h.radiometry ? h.radiometry.isNight : (h.daynight === 'N');
    if (isNight) nightCount++;
    else dayCount++;
  });

  // Update Category Donut
  if (categoryChart) {
    categoryChart.data.datasets[0].data = [
      counts.ROUTINE_INDUSTRIAL_FLARE,
      counts.ACCIDENTAL_INDUSTRIAL_FIRE,
      counts.MINING_SMELTING_ACTIVITY,
      counts.AGRICULTURAL_BURNING,
      counts.WILDFIRE_FOREST_FIRE
    ];
    categoryChart.update('active');
  }

  // Update FRP Spectrum
  if (frpChart) {
    frpChart.data.datasets[0].data = frpBuckets;
    frpChart.update('active');
  }

  // Update Diurnal Chart
  if (diurnalChart) {
    diurnalChart.data.datasets[0].data = [dayCount, nightCount];
    diurnalChart.update('active');
  }
}

function resizeCharts() {
  if (categoryChart) categoryChart.resize();
  if (frpChart) frpChart.resize();
  if (diurnalChart) diurnalChart.resize();
}

window.AnalyticsEngine = {
  initCharts,
  updateAnalytics,
  resizeCharts
};
