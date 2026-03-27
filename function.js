import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getDatabase, ref, get } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

// ── Firebase Config ──────────────────────────────────────────────────────────
const firebaseConfig = {
  apiKey:      "AIzaSyDF_tISnfuQNXGSPeWlS0JHU5c512dgbA8",
  databaseURL: "https://weather-app-e49ce-default-rtdb.asia-southeast1.firebasedatabase.app/"
};
const app = initializeApp(firebaseConfig);
const db  = getDatabase(app);

// ── Poll interval (ms) — 15 seconds to reduce Firebase reads ────────────────
const POLL_MS   = 15_000;
const MAX_LIVE  = 20;
const MAX_HIST  = 100;
const STORE_KEY = "weathersense_v2";

// ── Lookup tables ────────────────────────────────────────────────────────────
const DAYS   = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ── State ────────────────────────────────────────────────────────────────────
let temp = null, hum = null;
let tempMin =  Infinity, tempMax = -Infinity;
let humMin  =  Infinity, humMax  = -Infinity;
let liveLabels = [], liveTemp = [], liveHum = [];
let history = JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
let countdownSec = POLL_MS / 1000;

// ── DOM helpers ──────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const ui = {
  // sidebar
  sbTempVal:   $("sbTempVal"),
  sbHumVal:    $("sbHumVal"),
  sbHeatVal:   $("sbHeatVal"),
  sbComfort:   $("sbComfort"),
  sbTempMin:   $("sbTempMin"),
  sbTempMax:   $("sbTempMax"),
  sbTempTrack: $("sbTempTrack"),
  sbTempThumb: $("sbTempThumb"),
  sbHumPct:    $("sbHumPct"),
  sbHumTag:    $("sbHumTag"),
  gaugeFill:   $("gaugeFill"),
  connDot:     $("connDot"),
  connLabel:   $("connLabel"),
  countdownBar:$("countdownBar"),
  nextFetch:   $("nextFetch"),

  // main panel
  condPillIcon:  $("condPillIcon"),
  condPillText:  $("condPillText"),
  dateMain:      $("dateMain"),
  timeTick:      $("timeTick"),
  alertStrip:    $("alertStrip"),
  alertStripIcon:$("alertStripIcon"),
  alertStripText:$("alertStripText"),

  rbHumMin:  $("rbHumMin"),
  rbHumMax:  $("rbHumMax"),
  rbHeatVal: $("rbHeatVal"),
  rbHeatDiff:$("rbHeatDiff"),
  rbLastSync:$("rbLastSync"),
  footerPoll:$("footerPoll"),

  exportBtn: $("exportBtn"),
};

// ── Date / clock ─────────────────────────────────────────────────────────────
(function initDate() {
  const d = new Date();
  ui.dateMain.textContent = DAYS[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate();
})();

function tickClock() {
  const d = new Date();
  const h = d.getHours(), m = d.getMinutes().toString().padStart(2,"0"), s = d.getSeconds().toString().padStart(2,"0");
  ui.timeTick.textContent = `${(h%12)||12}:${m}:${s} ${h>=12?"PM":"AM"}`;
}
setInterval(tickClock, 1000);
tickClock();

function shortTime() {
  const d = new Date();
  const h = d.getHours(), m = d.getMinutes().toString().padStart(2,"0"), s = d.getSeconds().toString().padStart(2,"0");
  return `${(h%12)||12}:${m}:${s} ${h>=12?"PM":"AM"}`;
}
function fullTime() {
  const d = new Date();
  const h = d.getHours(), m = d.getMinutes().toString().padStart(2,"0"), s = d.getSeconds().toString().padStart(2,"0");
  const day = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()];
  return `${day}, ${MONTHS[d.getMonth()]} ${d.getDate()} ${d.getFullYear()} ${(h%12)||12}:${m}:${s} ${h>=12?"PM":"AM"}`;
}

// ── Heat Index (Rothfusz equation) ───────────────────────────────────────────
function calcHeatIndex(T, RH) {
  if (T < 27) return T;
  const HI =
    -8.78469475556 +
     1.61139411   * T       +
     2.33854883889 * RH     +
    -0.14611605   * T * RH  +
    -0.012308094  * T * T   +
    -0.016424828  * RH * RH +
     0.002211732  * T * T * RH      +
     0.00072546   * T * RH * RH     +
    -0.000003582  * T * T * RH * RH;
  return Math.round(HI * 10) / 10;
}

// ── Condition label ───────────────────────────────────────────────────────────
function getCondition(t, h) {
  if (t >= 38)             return { icon: "🔥", text: "Extreme Heat" };
  if (t >= 35)             return { icon: "☀️",  text: "Very Hot" };
  if (t >= 30 && h >= 70) return { icon: "🌫️", text: "Hot & Humid" };
  if (t >= 30)             return { icon: "🌤️", text: "Hot" };
  if (t >= 25 && h >= 80) return { icon: "💧", text: "Warm & Muggy" };
  if (t >= 25)             return { icon: "⛅", text: "Warm" };
  if (t >= 18)             return { icon: "🌿", text: "Comfortable" };
  if (t >= 10)             return { icon: "🍃", text: "Cool" };
  return                          { icon: "❄️",  text: "Cold" };
}

// ── Alerts ────────────────────────────────────────────────────────────────────
function checkAlerts(t, h, hi) {
  if (t >= 38) {
    ui.alertStrip.className = "alert-strip show danger";
    ui.alertStripIcon.textContent = "🚨";
    ui.alertStripText.innerHTML = `<strong>Extreme Heat Warning!</strong> ${t.toFixed(1)}°C — dangerous conditions.`;
  } else if (t >= 35 || hi >= 40) {
    ui.alertStrip.className = "alert-strip show";
    ui.alertStripIcon.textContent = "⚠️";
    ui.alertStripText.innerHTML = `<strong>High Heat Alert</strong> — ${t.toFixed(1)}°C, feels like ${hi}°C. Stay hydrated.`;
  } else if (h >= 85) {
    ui.alertStrip.className = "alert-strip show";
    ui.alertStripIcon.textContent = "💧";
    ui.alertStripText.innerHTML = `<strong>High Humidity</strong> — ${h.toFixed(1)}%. Feels very muggy.`;
  } else {
    ui.alertStrip.className = "alert-strip";
  }
}

// ── Status helper ─────────────────────────────────────────────────────────────
function setStatus(state, msg) {
  ui.connDot.className   = "conn-dot " + state;
  ui.connLabel.textContent = msg;
}

// ── Chart config ──────────────────────────────────────────────────────────────
const CHART_OPTS = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: "index", intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: "rgba(10,14,26,0.96)",
      borderColor: "rgba(255,255,255,0.1)",
      borderWidth: 1,
      titleColor: "rgba(180,195,255,0.5)",
      bodyColor: "#e8eeff",
      padding: 10,
      titleFont: { family: "'JetBrains Mono'", size: 9 },
      bodyFont:  { family: "'JetBrains Mono'", size: 11 },
    }
  },
  scales: {
    x: {
      grid: { color: "rgba(255,255,255,0.04)" },
      ticks: {
        color: "rgba(180,195,255,0.25)",
        font: { family: "'JetBrains Mono'", size: 8 },
        maxTicksLimit: 6,
        maxRotation: 0,
      }
    },
    yTemp: {
      type: "linear", position: "left",
      grid: { color: "rgba(255,255,255,0.04)" },
      ticks: { color: "rgba(255,107,53,0.6)", font: { family: "'JetBrains Mono'", size: 8 }, callback: v => v + "°" }
    },
    yHum: {
      type: "linear", position: "right",
      grid: { drawOnChartArea: false },
      ticks: { color: "rgba(59,158,255,0.5)", font: { family: "'JetBrains Mono'", size: 8 }, callback: v => v + "%" }
    }
  }
};

function mkDs(label, data, color, yAxisID, dashed) {
  return {
    label, data, yAxisID,
    borderColor: color,
    backgroundColor: "transparent",
    borderWidth: 1.8,
    borderDash: dashed ? [5,4] : [],
    pointRadius: 2.5,
    pointHoverRadius: 6,
    pointBackgroundColor: color,
    pointBorderColor: "transparent",
    tension: 0.38,
    fill: false,
  };
}

const liveChart = new Chart($("liveChart"), {
  type: "line",
  data: {
    labels: liveLabels,
    datasets: [
      mkDs("Temperature °C", liveTemp, "#ff6b35", "yTemp", false),
      mkDs("Humidity %",     liveHum,  "#3b9eff", "yHum",  true),
    ]
  },
  options: JSON.parse(JSON.stringify(CHART_OPTS))
});

const histChart = new Chart($("histChart"), {
  type: "line",
  data: {
    labels: history.map(r => r.t),
    datasets: [
      mkDs("Temperature °C", history.map(r => r.temp), "#ff6b35", "yTemp", false),
      mkDs("Humidity %",     history.map(r => r.hum),  "#3b9eff", "yHum",  true),
    ]
  },
  options: JSON.parse(JSON.stringify(CHART_OPTS))
});

// ── Toggle buttons ────────────────────────────────────────────────────────────
function applyToggle(chartObj, show) {
  chartObj.data.datasets[0].hidden = show === "hum";
  chartObj.data.datasets[1].hidden = show === "temp";
  chartObj.update();
}
document.querySelectorAll(".tog").forEach(btn => {
  btn.addEventListener("click", () => {
    const group = btn.closest(".tog-group");
    group.querySelectorAll(".tog").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    applyToggle(btn.dataset.chart === "live" ? liveChart : histChart, btn.dataset.show);
  });
});

// ── Export CSV ────────────────────────────────────────────────────────────────
ui.exportBtn.addEventListener("click", () => {
  if (!history.length) { alert("No history yet — wait for the first poll."); return; }
  const rows = ["Time,Temperature (°C),Humidity (%)"];
  history.forEach(r => rows.push(`"${r.csv}",${r.temp},${r.hum}`));
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const url  = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), {
    href: url,
    download: `weathersense_${new Date().toISOString().slice(0,10)}.csv`
  }).click();
  URL.revokeObjectURL(url);
});

// ── Remove shimmer from an element ───────────────────────────────────────────
function unshimmer(...els) { els.forEach(el => el.classList.remove("shimmer")); }

// ── Main render ───────────────────────────────────────────────────────────────
function renderUpdate(t, h) {
  const label = shortTime();
  const hi    = calcHeatIndex(t, h);

  // ── Sidebar: big numbers ──
  unshimmer(ui.sbTempVal, ui.sbHumVal, ui.sbHeatVal, ui.sbHumPct);
  ui.sbTempVal.textContent = t.toFixed(1);
  ui.sbHumVal.textContent  = h.toFixed(1);
  ui.sbHeatVal.textContent = hi;
  ui.sbHumPct.textContent  = h.toFixed(0);

  // Comfort labels
  const comfort = t >= 35 ? "Dangerously Hot" : t >= 30 ? "Hot" : t >= 25 ? "Warm" : t >= 18 ? "Comfortable" : "Cool";
  const humTxt  = h >= 80 ? "Very Humid"      : h >= 60 ? "Humid" : h >= 40 ? "Comfortable" : "Dry";
  ui.sbComfort.textContent = comfort;
  ui.sbHumTag.textContent  = humTxt;

  // Min/Max
  if (t < tempMin) tempMin = t;
  if (t > tempMax) tempMax = t;
  if (h < humMin)  humMin  = h;
  if (h > humMax)  humMax  = h;
  ui.sbTempMin.textContent = tempMin.toFixed(1);
  ui.sbTempMax.textContent = tempMax.toFixed(1);

  // ── Track bar (temp relative 10–50°C range) ──
  const trackPct = Math.min(100, Math.max(0, ((t - 10) / 40) * 100));
  ui.sbTempTrack.style.width = trackPct + "%";
  ui.sbTempThumb.style.left  = trackPct + "%";

  // ── Gauge ring (circumference = 2π × 30 ≈ 188.5) ──
  const offset = 188.5 - (h / 100) * 188.5;
  ui.gaugeFill.style.strokeDashoffset = offset;

  // ── Condition pill ──
  const cond = getCondition(t, h);
  ui.condPillIcon.textContent = cond.icon;
  ui.condPillText.textContent = cond.text;

  // ── Ribbon stats ──
  ui.rbHumMin.innerHTML  = `${humMin.toFixed(1)}<small>%</small>`;
  ui.rbHumMax.innerHTML  = `${humMax.toFixed(1)}<small>%</small>`;
  ui.rbHeatVal.innerHTML = `${hi}<small>°C</small>`;
  const hiDiff = (hi - t).toFixed(1);
  ui.rbHeatDiff.textContent = hi > t ? `+${hiDiff}°` : "≈ Same";
  ui.rbLastSync.textContent = label;

  // ── Alerts ──
  checkAlerts(t, h, hi);

  // ── Live chart ──
  liveLabels.push(label); liveTemp.push(+t.toFixed(2)); liveHum.push(+h.toFixed(2));
  if (liveLabels.length > MAX_LIVE) { liveLabels.shift(); liveTemp.shift(); liveHum.shift(); }
  liveChart.update("active");

  // ── History + localStorage ──
  history.push({ t: label, csv: fullTime(), temp: +t.toFixed(2), hum: +h.toFixed(2) });
  if (history.length > MAX_HIST) history.shift();
  localStorage.setItem(STORE_KEY, JSON.stringify(history));
  histChart.data.labels           = history.map(r => r.t);
  histChart.data.datasets[0].data = history.map(r => r.temp);
  histChart.data.datasets[1].data = history.map(r => r.hum);
  histChart.update("active");

  // ── Status + footer ──
  setStatus("live", "Live · " + label);
  ui.footerPoll.textContent = "Last poll: " + label;
}

// ── Fetch from Firebase (one-time GET, not a live listener) ──────────────────
async function fetchData() {
  try {
    setStatus("", "Polling…");
    const [tSnap, hSnap] = await Promise.all([
      get(ref(db, "weather/temperature")),
      get(ref(db, "weather/humidity")),
    ]);

    const t = tSnap.val();
    const h = hSnap.val();

    if (t === null || h === null) {
      setStatus("error", "No data in DB");
      return;
    }

    temp = t; hum = h;
    renderUpdate(t, h);
  } catch (err) {
    setStatus("error", "Error: " + err.message);
    console.error("[WeatherSense] fetch error:", err);
  }
}

// ── Countdown ticker (updates every second) ───────────────────────────────────
function startCountdown() {
  countdownSec = POLL_MS / 1000;

  const tick = setInterval(() => {
    countdownSec--;

    // Update bar width
    const pct = (countdownSec / (POLL_MS / 1000)) * 100;
    ui.countdownBar.style.width = Math.max(0, pct) + "%";
    ui.nextFetch.textContent    = `Next poll in ${countdownSec}s`;

    if (countdownSec <= 0) {
      clearInterval(tick);
    }
  }, 1000);
}

// ── Poll loop ─────────────────────────────────────────────────────────────────
async function pollLoop() {
  await fetchData();
  startCountdown();

  setInterval(async () => {
    await fetchData();
    startCountdown();
  }, POLL_MS);
}

pollLoop();