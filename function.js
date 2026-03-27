/* ═══════════════════════════════════════════
   Weather Update · function.js
═══════════════════════════════════════════ */

/* ── HELPERS ── */
function pad(n){ return String(n).padStart(2,'0'); }

const DAYS   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/* ── LIVE CLOCK ── */
function tickClock(){
  const now = new Date();
  document.getElementById('dateMain').textContent =
    DAYS[now.getDay()] + ', ' + MONTHS[now.getMonth()] + ' ' + now.getDate();
  document.getElementById('timeTick').textContent =
    pad(now.getHours())+':'+pad(now.getMinutes())+':'+pad(now.getSeconds());
}
tickClock(); setInterval(tickClock, 1000);

/* ── STATE ── */
const POLL_INTERVAL = 15;
let countdown = POLL_INTERVAL;
let tempHistory = [], humHistory = [], labels = [];
let humMin = Infinity, humMax = -Infinity;

/* ── HEAT INDEX (Rothfusz) ── */
function heatIndex(T, RH){
  const c = [0,-42.379,2.04901523,10.14333127,-0.22475541,-6.83783e-3,-5.481717e-2,1.22874e-3,8.5282e-4,-1.99e-6];
  return +(c[1]+c[2]*T+c[3]*RH+c[4]*T*RH+c[5]*T*T+c[6]*RH*RH+c[7]*T*T*RH+c[8]*T*RH*RH+c[9]*T*T*RH*RH).toFixed(1);
}
function celsiusToF(c){ return c*9/5+32; }

function comfortLabel(t){
  if(t > 35) return 'Dangerously Hot';
  if(t > 30) return 'Hot & Humid';
  if(t > 26) return 'Warm & Muggy';
  if(t > 20) return 'Comfortable';
  if(t > 15) return 'Cool';
  return 'Cold';
}
function humTag(h){
  if(h < 30) return 'Dry';
  if(h < 50) return 'Comfortable';
  if(h < 70) return 'Moderate';
  return 'Very Humid';
}
function removeShimmer(id){
  const el = document.getElementById(id);
  if(el) el.classList.remove('shimmer');
}

/* ── CHART DEFAULTS ── */
const chartDefaults = {
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: '#fff',
      titleColor: '#3b0a20',
      bodyColor: '#7b2d4a',
      borderColor: 'rgba(173,20,87,0.2)',
      borderWidth: 1.5,
      padding: 10,
      titleFont: { family: "'DM Sans', sans-serif", weight: '600', size: 12 },
      bodyFont:  { family: "'DM Mono', monospace",  size: 11 }
    }
  },
  scales: {
    x: {
      ticks: { color: '#b06080', font: { family: "'DM Mono', monospace", size: 10 } },
      grid:  { color: 'rgba(173,20,87,0.07)' }
    },
    y: {
      ticks: { color: '#b06080', font: { family: "'DM Mono', monospace", size: 10 } },
      grid:  { color: 'rgba(173,20,87,0.07)' },
      position: 'left'
    },
    y2: {
      ticks: { color: '#1565c0', font: { family: "'DM Mono', monospace", size: 10 } },
      grid:  { display: false },
      position: 'right'
    }
  }
};

function makeDatasets(tempArr, humArr){
  return [
    {
      label: 'Temp °C',
      data: tempArr,
      borderColor: '#e91e63',
      backgroundColor: 'rgba(233,30,99,0.06)',
      borderWidth: 2,
      pointRadius: 0,
      tension: .4,
      fill: true,
      yAxisID: 'y'
    },
    {
      label: 'Humidity %',
      data: humArr,
      borderColor: '#1565c0',
      backgroundColor: 'rgba(21,101,192,0.04)',
      borderWidth: 1.5,
      borderDash: [4,4],
      pointRadius: 0,
      tension: .4,
      fill: false,
      yAxisID: 'y2'
    }
  ];
}

const liveChart = new Chart(document.getElementById('liveChart'), {
  type: 'line',
  data: { labels: [], datasets: makeDatasets([],[]) },
  options: JSON.parse(JSON.stringify(chartDefaults))
});

const histChart = new Chart(document.getElementById('histChart'), {
  type: 'line',
  data: { labels: [], datasets: makeDatasets([],[]) },
  options: JSON.parse(JSON.stringify(chartDefaults))
});

/* ── TOGGLE BUTTONS ── */
function handleToggle(e){
  const btn = e.target.closest('.tog');
  if(!btn) return;
  const group = btn.closest('.tog-group');
  group.querySelectorAll('.tog').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const show  = btn.dataset.show;
  const chart = btn.dataset.chart === 'live' ? liveChart : histChart;
  chart.data.datasets[0].hidden = (show === 'hum');
  chart.data.datasets[1].hidden = (show === 'temp');
  chart.update();
}
document.getElementById('liveToggle').addEventListener('click', handleToggle);
document.getElementById('histToggle').addEventListener('click', handleToggle);

/* ── EXPORT CSV ── */
document.getElementById('exportBtn').addEventListener('click', () => {
  const rows = [['Time','Temp (°C)','Humidity (%)']];
  histChart.data.labels.forEach((lbl, i) => {
    rows.push([lbl, histChart.data.datasets[0].data[i], histChart.data.datasets[1].data[i]]);
  });
  const csv = rows.map(r => r.join(',')).join('\n');
  const a   = document.createElement('a');
  a.href     = 'data:text/csv,' + encodeURIComponent(csv);
  a.download = 'weather_history.csv';
  a.click();
});

/* ── SIMULATED DATA (replace with Firebase) ── */
function fakeRead(){
  return {
    temp: +(24 + Math.random() * 8).toFixed(1),
    hum:  +(55 + Math.random() * 30).toFixed(1)
  };
}

/* ── UPDATE UI ── */
function updateUI(data){
  const { temp, hum } = data;
  const hi = heatIndex(celsiusToF(temp), hum);
  const hiC = +((hi - 32) * 5/9).toFixed(1);
  const now = new Date();
  const timeStr = pad(now.getHours())+':'+pad(now.getMinutes())+':'+pad(now.getSeconds());

  /* Sidebar big temp */
  removeShimmer('sbTempVal');
  document.getElementById('sbTempVal').textContent = temp.toFixed(1);
  document.getElementById('sbComfort').textContent = comfortLabel(temp);

  /* Humidity & feels like */
  removeShimmer('sbHumVal');
  document.getElementById('sbHumVal').textContent  = hum.toFixed(0);
  removeShimmer('sbHeatVal');
  document.getElementById('sbHeatVal').textContent = hiC.toFixed(1);

  /* Gauge */
  const circumference = 188.5;
  document.getElementById('gaugeFill').style.strokeDashoffset = circumference * (1 - hum / 100);
  removeShimmer('sbHumPct');
  document.getElementById('sbHumPct').textContent = hum.toFixed(0);
  document.getElementById('sbHumTag').textContent = humTag(hum);

  /* Range track */
  if(tempHistory.length > 0){
    const lo  = Math.min(...tempHistory);
    const hi2 = Math.max(...tempHistory);
    document.getElementById('sbTempMin').textContent = lo.toFixed(1);
    document.getElementById('sbTempMax').textContent = hi2.toFixed(1);
    const pct = (temp - lo) / (hi2 - lo + 0.001) * 100;
    document.getElementById('sbTempTrack').style.width = pct + '%';
    document.getElementById('sbTempThumb').style.left  = pct + '%';
  }

  /* Condition pill */
  document.getElementById('condPillText').textContent = comfortLabel(temp);
  document.getElementById('condPillIcon').textContent =
    temp > 35 ? '🔥' : temp > 28 ? '☀️' : temp > 22 ? '⛅' : '❄️';

  /* Ribbon */
  if(hum < humMin) humMin = hum;
  if(hum > humMax) humMax = hum;
  document.getElementById('rbHumMin').innerHTML  = humMin.toFixed(0) + '<small>%</small>';
  document.getElementById('rbHumMax').innerHTML  = humMax.toFixed(0) + '<small>%</small>';
  document.getElementById('rbHeatVal').innerHTML = hiC.toFixed(1) + '<small>°C</small>';
  const diff = (hiC - temp).toFixed(1);
  document.getElementById('rbHeatDiff').textContent = (diff >= 0 ? '+' : '') + diff + '°';
  document.getElementById('rbLastSync').textContent = timeStr;

  /* Alert */
  const strip = document.getElementById('alertStrip');
  if(temp > 35){
    strip.classList.add('show','danger');
    document.getElementById('alertStripIcon').textContent = '🔥';
    document.getElementById('alertStripText').textContent = 'Extreme heat detected — temperature exceeds 35 °C.';
  } else if(hum > 85){
    strip.classList.add('show');
    strip.classList.remove('danger');
    document.getElementById('alertStripIcon').textContent = '💧';
    document.getElementById('alertStripText').textContent = 'Very high humidity — poor ventilation conditions.';
  } else {
    strip.classList.remove('show','danger');
  }

  /* Charts */
  const MAX_LIVE = 20, MAX_HIST = 100;
  tempHistory.push(temp); humHistory.push(hum); labels.push(timeStr);
  if(tempHistory.length > MAX_HIST){ tempHistory.shift(); humHistory.shift(); labels.shift(); }

  liveChart.data.labels           = labels.slice(-MAX_LIVE);
  liveChart.data.datasets[0].data = tempHistory.slice(-MAX_LIVE);
  liveChart.data.datasets[1].data = humHistory.slice(-MAX_LIVE);
  liveChart.update();

  histChart.data.labels           = labels;
  histChart.data.datasets[0].data = tempHistory;
  histChart.data.datasets[1].data = humHistory;
  histChart.update();

  document.getElementById('footerPoll').textContent = 'Last poll: ' + timeStr;
}

/* ── CONNECTION STATUS ── */
function setConnected(ok){
  document.getElementById('connDot').className   = 'conn-dot' + (ok ? ' live' : ' error');
  document.getElementById('connLabel').textContent = ok ? 'Live · ESP32' : 'Connection error';
}

/* ── POLL ── */
function poll(){
  try {
    /* ┌─────────────────────────────────────────────────┐
       │  Replace fakeRead() with your Firebase call:    │
       │  const snap = await get(ref(db, 'sensor'));     │
       │  return snap.val();                             │
       └─────────────────────────────────────────────────┘ */
    const data = fakeRead();
    updateUI(data);
    setConnected(true);
  } catch(e) {
    setConnected(false);
    console.error(e);
  }
}

/* ── COUNTDOWN BAR ── */
function tickCountdown(){
  countdown--;
  if(countdown <= 0){ countdown = POLL_INTERVAL; poll(); }
  const pct = (countdown / POLL_INTERVAL) * 100;
  document.getElementById('countdownBar').style.width = pct + '%';
  document.getElementById('nextFetch').textContent    = 'Next poll in ' + countdown + 's';
}

poll();
setInterval(tickCountdown, 1000);