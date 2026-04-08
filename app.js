const VISUAL_CROSSING_BASE =
  "https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline";

const VISUAL_CROSSING_KEY = "YOUR_VISUAL_CROSSING_KEY";

function okOrThrow(response) {
  if (response.ok) return response;
  throw new Error(`HTTP ${response.status} ${response.statusText}`);
}

function assertKeyConfigured() {
  if (!VISUAL_CROSSING_KEY || VISUAL_CROSSING_KEY === "YOUR_VISUAL_CROSSING_KEY") {
    throw new Error(
      "Missing Visual Crossing API key. Set VISUAL_CROSSING_KEY in app.js before fetching weather.",
    );
  }
}

function formatObservedTime(isoLike) {
  if (!isoLike) return "—";
  return isoLike.replace("T", " ");
}

function unitLabel(unitGroup) {
  return unitGroup === "us" ? "°F" : "°C";
}

function speedLabel(unitGroup) {
  return unitGroup === "us" ? "mph" : "km/h";
}

function themeFromIcon(icon) {
  const v = (icon || "").toLowerCase();
  if (v.includes("thunder") || v.includes("storm")) return "storm";
  if (v.includes("snow") || v.includes("sleet") || v.includes("ice")) return "snow";
  if (v.includes("rain") || v.includes("showers")) return "rain";
  if (v.includes("cloud")) return "cloudy";
  return "clear";
}

function emojiFromIcon(icon) {
  const v = (icon || "").toLowerCase();
  if (v.includes("thunder") || v.includes("storm")) return "⛈";
  if (v.includes("snow") || v.includes("sleet") || v.includes("ice")) return "❄";
  if (v.includes("rain") || v.includes("showers")) return "🌧";
  if (v.includes("fog")) return "🌫";
  if (v.includes("wind")) return "💨";
  if (v.includes("cloud")) return "☁";
  return "☀";
}
export async function fetchWeather(location, unitGroup) {
  assertKeyConfigured();

  const url = new URL(`${VISUAL_CROSSING_BASE}/${encodeURIComponent(location)}`);
  url.searchParams.set("unitGroup", unitGroup); 
  url.searchParams.set("key", VISUAL_CROSSING_KEY);
  url.searchParams.set("contentType", "json");

  const res = await fetch(url).then(okOrThrow);
  const json = await res.json();

  console.log("Visual Crossing JSON:", json);

  return json;
}

export function pickWeatherData(vcJson, unitGroup) {
  const current = vcJson?.currentConditions ?? {};
  const today = vcJson?.days?.[0] ?? {};

  const resolvedAddress = vcJson?.resolvedAddress ?? null;
  const place = resolvedAddress || vcJson?.address || "—";

  return {
    place,
    timezone: vcJson?.timezone ?? "—",
    observedAt: formatObservedTime(current?.datetimeEpoch ? new Date(current.datetimeEpoch * 1000).toISOString() : current?.datetime),

    unitGroup,
    temp: current?.temp ?? null,
    feelsLike: current?.feelslike ?? null,
    humidity: current?.humidity ?? null,
    windSpeed: current?.windspeed ?? null,
    windDir: current?.winddir ?? null,

    conditionText: current?.conditions ?? today?.conditions ?? "—",
    description: vcJson?.description ?? null,
    icon: current?.icon ?? today?.icon ?? null,

    todayHigh: today?.tempmax ?? null,
    todayLow: today?.tempmin ?? null,
  };
}

function formatNumber(value, suffix = "") {
  if (value == null || Number.isNaN(value)) return "—";
  return `${Math.round(value)}${suffix}`;
}

function windDirFromDeg(deg) {
  if (deg == null || Number.isNaN(deg)) return "—";
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(((deg % 360) / 45)) % 8;
  return dirs[idx];
}

// --- UI ---

const els = {
  form: document.getElementById("location-form"),
  input: document.getElementById("location-input"),
  status: document.getElementById("status"),
  loading: document.getElementById("loading"),
  card: document.getElementById("weather-card"),

  place: document.getElementById("place"),
  time: document.getElementById("time"),
  icon: document.getElementById("icon"),
  temp: document.getElementById("temp"),
  tempSub: document.getElementById("temp-sub"),
  condition: document.getElementById("condition"),
  wind: document.getElementById("wind"),
  humidity: document.getElementById("humidity"),
  feelsLike: document.getElementById("feels-like"),
};

function setLoading(isLoading) {
  els.loading.hidden = !isLoading;
  els.form.querySelector("button").disabled = isLoading;
  els.input.disabled = isLoading;
}

function setStatus(message) {
  if (!message) {
    els.status.hidden = true;
    els.status.textContent = "";
    return;
  }
  els.status.hidden = false;
  els.status.textContent = message;
}

function renderWeather(data) {
  els.place.textContent = data.place;
  els.time.textContent = `Timezone: ${data.timezone}`;

  const tUnit = unitLabel(data.unitGroup);
  els.icon.textContent = emojiFromIcon(data.icon);

  els.temp.textContent = `${formatNumber(data.temp, tUnit)}`;
  els.tempSub.textContent =
    data.todayHigh == null || data.todayLow == null
      ? "—"
      : `H: ${formatNumber(data.todayHigh, tUnit)} · L: ${formatNumber(data.todayLow, tUnit)}`;

  els.condition.textContent = data.description ? `${data.conditionText} — ${data.description}` : data.conditionText;
  els.wind.textContent =
    data.windSpeed == null
      ? "—"
      : `${formatNumber(data.windSpeed, ` ${speedLabel(data.unitGroup)}`)} ${windDirFromDeg(
          data.windDir,
        )}`;
  els.humidity.textContent =
    data.humidity == null ? "—" : `${formatNumber(data.humidity, "%")}`;
  els.feelsLike.textContent = `${formatNumber(data.feelsLike, tUnit)}`;

  document.body.dataset.theme = themeFromIcon(data.icon);
  els.card.hidden = false;
}

function getSelectedUnitGroup() {
  const el = els.form.querySelector('input[name="unit"]:checked');
  return el?.value === "us" ? "us" : "metric";
}

async function onSubmit(event) {
  event.preventDefault();
  setStatus("");
  setLoading(true);

  try {
    const location = els.input.value.trim();
    if (!location) throw new Error("Please enter a location.");

    const unitGroup = getSelectedUnitGroup();
    const raw = await fetchWeather(location, unitGroup);
    const picked = pickWeatherData(raw, unitGroup);

    console.log("Picked weather data:", picked);

    renderWeather(picked);
  } catch (err) {
    els.card.hidden = true;
    setStatus(err instanceof Error ? err.message : String(err));
  } finally {
    setLoading(false);
  }
}

els.form.addEventListener("submit", onSubmit);

els.input.value = "London";
els.form.addEventListener("change", (e) => {
  const target = e.target;
  if (!(target instanceof HTMLInputElement)) return;
  if (target.name !== "unit") return;
  if (els.card.hidden) return;
  els.form.requestSubmit();
});

