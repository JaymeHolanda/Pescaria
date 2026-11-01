import { conditionsSummary, hourlyDay } from './conditions.js?v=e2046439115a';
import { marinePoints, findTideEvents, fishingWindow, isNearCabedelo, officialTideDay } from './tides.js?v=b51d6bc911fb';
import { renderMarinePanel, clearMarinePanel, windowMarineSummary } from './marine-b.js?v=f155a29720da';
import { clearPreview, renderPreview, forecastDays, PRESET_SPOTS, solunarPeriods, checkSolunarSync, checkWindowThunderstorm, calculateSargassumIndex, buildHarborTideDay, fetchBrazilianHarborTides, findNearestBrazilianHarbor, setSpeciesLocation, applyAdaptiveSeo, resolveSeoLocationBySlug, resolveLocationByQuery, slugifyLocation } from './preview-b.js?v=1b35368f0d92';

const DEFAULT_LOCATION = { name: "João Pessoa", admin1: "Paraíba", country_code: "BR", latitude: -7.115, longitude: -34.8631 };
const state = { location: loadLocation(), favorites: loadFavorites(), weather: null, marine: null, brazilTides: null, selectedDay: 0, aborter: null };

const $ = (selector) => document.querySelector(selector);
const els = {
  locationButton: $("#locationButton"), locationPanel: $("#locationPanel"), locationName: $("#locationName"),
  searchForm: $("#searchForm"), locationSearch: $("#locationSearch"), searchResults: $("#searchResults"), useGps: $("#useGps"),
  spotQuickBar: $("#spotQuickBar"), favLocationBtn: $("#favLocationBtn"), livePill: $(".live-pill"),
  dayStrip: $("#dayStrip"), dashboard: $("#dashboard"), selectedDate: $("#selectedDate"), tideChart: $("#tideChart"),
  tideEvents: $("#tideEvents"), fishingWindows: $("#fishingWindows"), windowSubnote: $("#windowSubnote"),
  windowDayContext: $("#windowDayContext"), windowCompletedBanner: $("#windowCompletedBanner"),
  moonName: $("#moonName"), moonPercent: $("#moonPercent"),
  moonVisual: $("#moonVisual"), windSpeed: $("#windSpeed"), windDirection: $("#windDirection"), windArrow: $("#windArrow"),
  uvStrip: $(".uv-strip"), uvContext: $("#uvContext"), uvIndex: $("#uvIndex"), uvLevel: $("#uvLevel"), dayTemperature: $("#dayTemperature"),
  summaryTitle: $("#summaryTitle"), summaryDate: $("#summaryDate"), summaryCards: $("#summaryCards"),
  tideSource: $("#tideSource"),
  dataStatus: $("#dataStatus"), todayLabel: $("#todayLabel"), errorBox: $("#errorBox"), errorMessage: $("#errorMessage"), retryButton: $("#retryButton"),
  locationLoader: $("#locationLoader"), locationLoaderName: $("#locationLoaderName")
};

const LOADER_MIN_MS = 1100;
let loaderShownAt = 0;
let loaderHideTimer;

function showLocationLoader(location) {
  if (!els.locationLoader) return;
  clearTimeout(loaderHideTimer);
  const region = location?.admin1 || location?.country_code || "";
  if (els.locationLoaderName) els.locationLoaderName.textContent = [location?.name, region].filter(Boolean).join(", ");
  els.locationLoader.hidden = false;
  els.locationLoader.classList.remove("is-leaving");
  // Reinicia as animações dos passos a cada nova busca
  els.locationLoader.classList.remove("is-active");
  void els.locationLoader.offsetWidth;
  els.locationLoader.classList.add("is-active");
  els.locationButton.classList.add("is-loading");
  loaderShownAt = performance.now();
}

function hideLocationLoader() {
  if (!els.locationLoader || els.locationLoader.hidden) return;
  const wait = Math.max(0, LOADER_MIN_MS - (performance.now() - loaderShownAt));
  clearTimeout(loaderHideTimer);
  loaderHideTimer = setTimeout(() => {
    els.locationLoader.classList.add("is-leaving");
    els.locationButton.classList.remove("is-loading");
    loaderHideTimer = setTimeout(() => { els.locationLoader.hidden = true; els.locationLoader.classList.remove("is-leaving", "is-active"); }, 320);
  }, wait);
}

function loadLocation() {
  try {
    if (typeof window !== "undefined" && window.location?.search) {
      const params = new URLSearchParams(window.location.search);
      const localSlug = params.get("local") || params.get("cidade") || params.get("praia");
      if (localSlug) {
        const matched = resolveSeoLocationBySlug(localSlug) || resolveLocationByQuery(localSlug);
        if (matched) return matched;
      }
    }
    const savedCustomLoc = localStorage.getItem("mare-certa-location");
    if (!savedCustomLoc) {
      try {
        const profiles = JSON.parse(localStorage.getItem('mare-certa-fisher-profiles-v1') || '{}');
        const lastUid = localStorage.getItem('mare-certa-last-active-uid');
        const p = lastUid ? profiles[lastUid] : Object.values(profiles)[0];
        if (p?.preferredLocation && Number.isFinite(Number(p.preferredLocation.latitude))) {
          return p.preferredLocation;
        }
        if (p?.location) {
          const resolved = resolveLocationByQuery(p.location);
          if (resolved) return resolved;
        }
      } catch {}
    }
    return JSON.parse(savedCustomLoc) || DEFAULT_LOCATION;
  }
  catch { return DEFAULT_LOCATION; }
}

function loadFavorites() {
  try { return JSON.parse(localStorage.getItem("mare-certa-favorites")) || []; }
  catch { return []; }
}

function isSameSpot(a, b) {
  if (!a || !b) return false;
  return Math.abs(Number(a.latitude) - Number(b.latitude)) < 0.015 && Math.abs(Number(a.longitude) - Number(b.longitude)) < 0.015;
}

function toggleFavoriteCurrentLocation() {
  const current = state.location;
  const exists = state.favorites.some(f => isSameSpot(f, current));
  if (exists) {
    state.favorites = state.favorites.filter(f => !isSameSpot(f, current));
  } else {
    state.favorites = [{ name: current.name, admin1: current.admin1 || "", country_code: current.country_code || "BR", latitude: current.latitude, longitude: current.longitude }, ...state.favorites].slice(0, 6);
  }
  try { localStorage.setItem("mare-certa-favorites", JSON.stringify(state.favorites)); } catch {}
  renderSpotQuickBar();
}

function renderSpotQuickBar() {
  if (!els.spotQuickBar) return;
  const combined = [...state.favorites.map(f => ({ ...f, isFav: true }))];
  for (const preset of PRESET_SPOTS) {
    if (!combined.some(item => isSameSpot(item, preset))) {
      combined.push(preset);
    }
  }
  const isCurrentFav = state.favorites.some(f => isSameSpot(f, state.location));
  if (els.favLocationBtn) {
    els.favLocationBtn.setAttribute("aria-pressed", String(isCurrentFav));
    els.favLocationBtn.textContent = isCurrentFav ? "★ Favorito salvo" : "☆ Favoritar praia";
  }

  els.spotQuickBar.innerHTML = combined.map((spot, idx) => {
    const active = isSameSpot(spot, state.location);
    return `<button type="button" class="spot-pill ${active ? "active" : ""}" data-spot-index="${idx}" aria-pressed="${active}">
      ${spot.isFav ? '<span class="spot-star" aria-hidden="true">★</span>' : '<span class="spot-pin" aria-hidden="true">⚓</span>'}
      <span>${spot.name}</span>
    </button>`;
  }).join("");

  els.spotQuickBar.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => {
      const chosen = combined[Number(btn.dataset.spotIndex)];
      if (chosen) selectLocation(chosen);
    });
  });
}

function saveLocation(location) {
  state.location = location;
  try { localStorage.setItem("mare-certa-location", JSON.stringify(location)); } catch {}
  updateLocationLabel();
  renderSpotQuickBar();
  setSpeciesLocation(location);
  try {
    if (typeof window !== "undefined" && window.history?.replaceState) {
      const slug = slugifyLocation(location.name, location.admin1);
      if (slug) window.history.replaceState(null, "", `?local=${encodeURIComponent(slug)}`);
    }
  } catch {}
  applyAdaptiveSeo({ location });
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent('mare-certa:location-changed', { detail: location }));
    }
  } catch {}
}

function updateLocationLabel() {
  const l = state.location;
  const region = l.admin1 || l.country_code || "";
  els.locationName.textContent = [l.name, region].filter(Boolean).join(", ");
}

function formatDate(dateString, options = {}) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", ...options }).format(new Date(`${dateString}T12:00:00Z`));
}

function degreesToCompass(deg) {
  const names = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
  return names[Math.round((Number(deg) || 0) / 45) % 8];
}

function fallbackMoonPhase(dateString) {
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14);
  const days = (new Date(`${dateString}T12:00:00Z`).getTime() - knownNewMoon) / 86400000;
  return ((days % 29.53058867) + 29.53058867) % 29.53058867 / 29.53058867;
}

function moonInfo(dateString, apiPhase) {
  const phase = Number.isFinite(apiPhase) ? apiPhase : fallbackMoonPhase(dateString);
  const illumination = Math.round((1 - Math.cos(2 * Math.PI * phase)) / 2 * 100);
  let name = "Lua nova";
  if (phase < .0625 || phase >= .9375) name = "Lua nova";
  else if (phase < .1875) name = "Crescente côncava";
  else if (phase < .3125) name = "Quarto crescente";
  else if (phase < .4375) name = "Crescente gibosa";
  else if (phase < .5625) name = "Lua cheia";
  else if (phase < .6875) name = "Minguante gibosa";
  else if (phase < .8125) name = "Quarto minguante";
  else if (phase < .9375) name = "Minguante côncava";
  return { phase, illumination, name };
}

async function fetchJson(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Serviço indisponível (${response.status})`);
  return response.json();
}

function cacheKey(loc) {
  return `mare-certa-cache:${Number(loc.latitude).toFixed(2)},${Number(loc.longitude).toFixed(2)}`;
}

function saveForecastCache(loc, weather, marine, brazilTides = null) {
  try {
    localStorage.setItem(cacheKey(loc), JSON.stringify({ weather, marine, brazilTides, timestamp: Date.now() }));
  } catch {}
}

function loadForecastCache(loc) {
  try {
    const raw = localStorage.getItem(cacheKey(loc));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

async function loadForecast() {
  if (state.aborter) state.aborter.abort();
  state.aborter = new AbortController();
  const currentAborter = state.aborter;
  const { latitude, longitude } = state.location;
  const common = `latitude=${latitude}&longitude=${longitude}&timezone=auto&forecast_days=7`;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?${common}&past_days=1&wind_speed_unit=kmh&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,precipitation_probability,precipitation,weather_code&current=wind_speed_10m,wind_direction_10m&daily=weather_code,moon_phase,wind_speed_10m_max,wind_direction_10m_dominant,precipitation_probability_max,uv_index_max,temperature_2m_min,temperature_2m_max`;
  const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${latitude}&longitude=${longitude}&timezone=auto&past_days=1&forecast_days=8&hourly=sea_level_height_msl,wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,sea_surface_temperature&cell_selection=sea`;

  setLoading(true);
  try {
    let [weather, marine] = await Promise.all([
      fetchJson(weatherUrl, state.aborter.signal),
      fetchJson(marineUrl, state.aborter.signal)
    ]);

    // If the selected location has no sea-grid coverage in Open-Meteo (e.g. inland cities like São Paulo at -23.54, -46.63),
    // but there is a coastal harbor nearby (e.g. Porto de Santos at -23.96, -46.30), query marine conditions at that coastal reference
    const validWaveCount = (marine?.hourly?.wave_height || []).filter(v => Number.isFinite(v)).length;
    const harbor = findNearestBrazilianHarbor(state.location, 300);
    if (validWaveCount < 18 && harbor) {
      try {
        const harborMarineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${harbor.lat}&longitude=${harbor.lng}&timezone=auto&past_days=1&forecast_days=8&hourly=sea_level_height_msl,wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,sea_surface_temperature&cell_selection=sea`;
        const coastalMarine = await fetchJson(harborMarineUrl, state.aborter.signal);
        const coastalValidCount = (coastalMarine?.hourly?.wave_height || []).filter(v => Number.isFinite(v)).length;
        if (coastalValidCount > validWaveCount) {
          marine = coastalMarine;
        }
      } catch (mErr) {
        if (mErr?.name === 'AbortError') throw mErr;
      }
    }

    state.weather = forecastDays(weather);
    state.marine = marine;
    state.brazilTides = null;
    // Keep João Pessoa / Cabedelo strictly on the local embedded table; for other locations (RJ, SP, PE, etc.) query API Tábua de Marés
    if (!isNearCabedelo(state.location)) {
      try {
        state.brazilTides = await fetchBrazilianHarborTides(state.location, state.weather.daily.time, state.aborter.signal);
      } catch (tideErr) {
        if (tideErr?.name === "AbortError") throw tideErr;
        state.brazilTides = null;
      }
    }
    saveForecastCache(state.location, weather, marine, state.brazilTides);
    state.selectedDay = 0;
    els.dataStatus.textContent = `Atualizada às ${new Intl.DateTimeFormat('pt-BR', { timeZone: weather.timezone || 'America/Fortaleza', hour: '2-digit', minute: '2-digit' }).format(new Date())}`;
    if (els.livePill) {
      els.livePill.innerHTML = `<span></span> Previsão atualizada`;
      els.livePill.dataset.offline = "false";
    }
    els.errorBox.hidden = true;
    renderAll();
  } catch (error) {
    if (error.name === "AbortError") return;
    const cached = loadForecastCache(state.location);
    if (cached?.weather && cached?.marine) {
      state.weather = forecastDays(cached.weather);
      state.marine = cached.marine;
      state.brazilTides = cached.brazilTides || null;
      state.selectedDay = 0;
      const savedTime = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(cached.timestamp));
      els.dataStatus.textContent = `Modo Offline · Dados salvos em ${savedTime}`;
      if (els.livePill) {
        els.livePill.innerHTML = `<span></span> Modo Offline (Cache)`;
        els.livePill.dataset.offline = "true";
      }
      els.errorBox.hidden = true;
      renderAll();
      return;
    }
    state.weather = null; state.marine = null; state.brazilTides = null;
    els.errorMessage.textContent = error.message || "Confira sua conexão e tente novamente.";
    els.errorBox.hidden = false;
    els.dataStatus.textContent = "Atualização pendente";
    renderUnavailable();
  } finally {
    // Uma busca mais nova pode ter cancelado esta: só a requisição atual encerra o carregamento
    if (state.aborter === currentAborter) { setLoading(false); hideLocationLoader(); }
  }
}

function setLoading(loading) {
  els.dashboard.setAttribute("aria-busy", String(loading));
  els.locationButton.disabled = loading;
  els.dayStrip.querySelectorAll("button").forEach(button => { button.disabled = loading; });
  if (loading) {
    clearPreview(true);
    clearMarinePanel(true);
    els.summaryTitle.textContent = 'Atualizando o resumo…';
    els.summaryCards.replaceChildren();
    els.summaryDate.textContent = '';
  }
}

function dayData(index) {
  const date = state.weather.daily.time[index];
  const official = officialTideDay(state.location, date);
  if (official) return official;
  if (state.brazilTides) {
    const harborDay = buildHarborTideDay(state.brazilTides, date);
    if (harborDay) return harborDay;
  }
  const allPoints = marinePoints(state.marine.hourly);
  const points = allPoints.filter(p => p.time.startsWith(`${date}T`) && Number.isFinite(p.level));
  const events = findTideEvents(allPoints).filter(p => p.time.startsWith(`${date}T`));
  return { date, points, events };
}

function renderAll() {
  updateLocationLabel();
  renderSpotQuickBar();
  const now = new Date();
  els.todayLabel.textContent = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: state.weather.timezone || "America/Fortaleza" }).format(now);
  renderDays();
  renderSelectedDay();
}

function renderDays() {
  els.dayStrip.innerHTML = state.weather.daily.time.map((date, index) => {
    const moon = moonInfo(date, state.weather.daily.moon_phase?.[index]);
    const tMax = state.weather.daily.temperature_2m_max?.[index];
    const tempBadge = Number.isFinite(tMax) ? ` · ${Math.round(tMax)}°` : '';
    const wCode = state.weather.daily.weather_code?.[index];
    const isThunder = [95, 96, 99].includes(wCode);
    const metaHtml = isThunder
      ? `<small class="day-thunder-chip" title="Alerta de trovoada e raios">⚡ Trovoada</small>`
      : `<small>🌙 ${moon.illumination}% lua</small>`;
    return `<button class="day-card ${index === state.selectedDay ? "active" : ""}${isThunder ? " has-thunder-day" : ""}" data-day="${index}" type="button" aria-pressed="${index === state.selectedDay}">
      <span>${index === 0 ? "Hoje" : formatDate(date, { weekday: "short" }).replace(".", "")}</span>
      <b>${formatDate(date, { day: "2-digit", month: "short" }).replace(" de ", " ")}${tempBadge}</b>
      ${metaHtml}
    </button>`;
  }).join("");
  els.dayStrip.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    state.selectedDay = Number(button.dataset.day); renderDays(); renderSelectedDay();
  }));
}

function renderSelectedDay() {
  const index = state.selectedDay;
  const { date, points, events, official, brazilApi, available, harborName, institution } = dayData(index);
  const wind = state.weather.daily.wind_speed_10m_max?.[index];
  const windSpeed = Number.isFinite(wind) ? Math.round(wind) : '—';
  const windDeg = state.weather.daily.wind_direction_10m_dominant?.[index];
  const uvIndex = state.weather.daily.uv_index_max?.[index];
  const temperatureMin = state.weather.daily.temperature_2m_min?.[index];
  const temperatureMax = state.weather.daily.temperature_2m_max?.[index];
  const moon = moonInfo(date, state.weather.daily.moon_phase?.[index]);
  els.tideSource.textContent = official
    ? available ? 'Horários e alturas: Marinha do Brasil / CHM, Porto de Cabedelo, tábua 2026. Fuso UTC−03. Alturas na referência local da tábua, não profundidade da água. A curva entre os extremos é interpolada e apenas ilustrativa.' : 'Tábua oficial de Cabedelo indisponível para esta data. A cobertura atual é de janeiro a dezembro de 2026; não substituímos por alturas de outra referência.'
    : brazilApi
      ? `Horários e alturas: API Tábua de Marés (tabuamare.api.br) · ${institution || 'CHM / Marinha do Brasil'} — ${harborName}. Alturas na referência local do porto. A curva entre os extremos é interpolada e ilustrativa.`
      : `Curva estimada: Open-Meteo / modelo oceânico. Amostras horárias; picos aproximados. Fuso: ${state.marine.timezone || 'local da previsão'}. Alturas relativas ao nível médio global do mar, não ao zero da tábua oficial.`;

  const shortHarbor = state.brazilTides?.matchedHarbor?.name || harborName || "porto oficial";
  els.selectedDate.textContent = index === 0
    ? official
      ? "Hoje · referência Cabedelo"
      : brazilApi
        ? `Hoje · ${shortHarbor}`
        : "Hoje, no seu ponto"
    : formatDate(date, { weekday: "long", day: "numeric", month: "long" });

  const sargassum = calculateSargassumIndex({
    date,
    location: state.location,
    windSpeed: wind,
    windDirection: windDeg
  });

  renderChart(points, events);
  renderEvents(events);
  renderWindows(events, moon, date, sargassum);
  renderMarinePanel({ date, events, weather: state.weather, marine: state.marine });
  els.windSpeed.textContent = windSpeed;
  els.windDirection.textContent = Number.isFinite(windDeg) ? `Vento de ${degreesToCompass(windDeg)} · ${Math.round(windDeg)}°` : 'Direção indisponível';
  els.windArrow.style.transform = `rotate(${Number.isFinite(windDeg) ? windDeg : 0}deg)`;
  els.uvIndex.textContent = Number.isFinite(uvIndex) ? uvIndex.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—';
  els.uvContext.textContent = formatDate(date, { day: '2-digit', month: '2-digit' }) + ' · ' + els.locationName.textContent;
  els.uvLevel.textContent = !Number.isFinite(uvIndex) ? 'Indisponível' : uvIndex < 3 ? 'Baixo' : uvIndex < 6 ? 'Moderado' : uvIndex < 8 ? 'Alto' : uvIndex < 11 ? 'Muito alto' : 'Extremo';
  if (els.uvStrip) {
    els.uvStrip.dataset.tone = !Number.isFinite(uvIndex) ? 'unknown' : uvIndex < 3 ? 'low' : uvIndex < 6 ? 'moderate' : uvIndex < 8 ? 'high' : uvIndex < 11 ? 'very-high' : 'extreme';
  }
  els.dayTemperature.textContent = Number.isFinite(temperatureMin) && Number.isFinite(temperatureMax)
    ? `Mín. ${Math.round(temperatureMin)} °C · Máx. ${Math.round(temperatureMax)} °C`
    : 'Indisponível';
  els.moonName.textContent = moon.name;
  els.moonPercent.textContent = `${moon.illumination}%`;
  els.moonVisual.querySelector("span").style.opacity = Math.max(.28, moon.illumination / 100);
  renderSummary(sargassum, date);
  renderPreview({
    date,
    points,
    events,
    weather: state.weather,
    marine: state.marine,
    location: state.location,
    selectedDay: index,
    allDays: state.weather.daily.time.map((_, i) => dayData(i)),
    selectDate: targetDate => {
      const nextIndex = state.weather.daily.time.indexOf(targetDate);
      if (nextIndex >= 0) {
        state.selectedDay = nextIndex;
        renderDays();
        renderSelectedDay();
      }
    }
  });
}

function renderChart(points, events) {
  if (!points.length) { els.tideChart.innerHTML = `<text x="380" y="120" text-anchor="middle" class="axis-label">Sem dados marítimos para este local</text>`; return; }
  const width = 760, height = 250, left = 42, right = 16, top = 25, bottom = 34;
  const values = points.map(p => p.level), min = Math.min(...values), max = Math.max(...values), range = max - min || 1;
  const minutes = time => Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16));
  const xTime = time => left + minutes(time) / 1440 * (width - left - right);
  const x = i => xTime(points[i].time);
  const y = v => top + (max - v) / range * (height - top - bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.level).toFixed(1)}`).join(" ");
  const area = `${path} L${x(points.length - 1)},${height - bottom} L${x(0)},${height - bottom} Z`;
  const grid = [0, 1, 2, 3].map(i => {
    const yy = top + i * (height - top - bottom) / 3;
    const val = max - i * range / 3;
    return `<line x1="${left}" y1="${yy}" x2="${width-right}" y2="${yy}" class="grid-line"/><text x="4" y="${yy+4}" class="axis-label">${val.toFixed(2)}m</text>`;
  }).join("");
  const hours = [0, 4, 8, 12, 16, 20].map(hour => {
    return `<text x="${left + hour / 24 * (width - left - right)}" y="${height-8}" text-anchor="middle" class="axis-label">${String(hour).padStart(2, '0')}:00</text>`;
  }).join("");
  const markers = events.map(event => {
    const xx = xTime(event.time), yy = y(event.level);
    return `<circle cx="${xx}" cy="${yy}" r="5.5" class="event-point ${event.type}"/><text x="${xx}" y="${event.type === "high" ? yy-12 : yy+20}" text-anchor="middle" class="event-label">${event.hour} (${event.level.toFixed(1)}m)</text>`;
  }).join("");
  els.tideChart.innerHTML = `<defs><linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4de1c1" stop-opacity=".32"/><stop offset="1" stop-color="#4de1c1" stop-opacity="0"/></linearGradient></defs>${grid}<path d="${area}" class="tide-area"/><path d="${path}" class="tide-line"/>${markers}${hours}`;
}

function renderEvents(events) {
  if (!events.length) { els.tideEvents.innerHTML = `<p class="chart-note">Os extremos de maré não foram identificados nesta previsão.</p>`; return; }
  els.tideEvents.innerHTML = events.slice(0, 4).map(event => `<div class="tide-event ${event.type}"><span>${event.type === "high" ? "▲ MARÉ ALTA" : "▼ MARÉ BAIXA"}</span><strong>${event.hour}</strong><small>${event.level.toFixed(2)} m</small></div>`).join("");
}

function renderWindows(events, moon, date, daySargassum = null) {
  const currentSargassum = daySargassum || calculateSargassumIndex({
    date,
    location: state.location,
    windSpeed: state.weather?.daily?.wind_speed_10m_max?.[state.selectedDay],
    windDirection: state.weather?.daily?.wind_direction_10m_dominant?.[state.selectedDay]
  });
  const springTide = moon.name === 'Lua nova' || moon.name === 'Lua cheia';
  const neapTide = moon.name === 'Quarto crescente' || moon.name === 'Quarto minguante';
  const tideBadge = springTide
    ? '<span class="spring-tide-badge">' + moon.name + ' · Marés de sizígia</span><p class="spring-tide-note">Período associado a maior amplitude entre maré alta e baixa.</p>'
    : neapTide
      ? '<span class="spring-tide-badge neap-tide-badge">' + moon.name + ' · Marés de quadratura</span><p class="spring-tide-note">Período associado a menor amplitude entre maré alta e baixa.</p>'
      : '<span class="spring-tide-badge normal-tide-badge">' + moon.name + ' · Ciclo Lunar</span><p class="spring-tide-note">Amplitude de maré intermediária para pesca costeira.</p>';
  const highs = events.filter(e => e.type === "high").slice(0, 2);

  if (els.windowDayContext) {
    const isToday = state.selectedDay === 0;
    const formattedDate = formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' });
    els.windowDayContext.textContent = isToday ? '📅 Exibindo janelas de Hoje' : `📅 Exibindo: ${formattedDate}`;
  }

  if (els.windowCompletedBanner) {
    els.windowCompletedBanner.hidden = true;
    els.windowCompletedBanner.innerHTML = '';
  }

  if (!highs.length) {
    els.fishingWindows.innerHTML = `<div class="window-card"><span class="window-label">SEM JANELA CALCULADA</span><strong>Dados insuficientes</strong><small>Tente outro dia ou um ponto mais próximo da costa.</small></div>`;
    return;
  }

  const offset = state.weather?.utc_offset_seconds || 0;
  const now = Date.now();
  const solunar = solunarPeriods(date, moon.phase, state.location?.longitude ?? -34.8631);

  let allWindowsEnded = true;

  const windowsHtml = highs.map((event, i) => {
    const window = fishingWindow(event);
    const summary = windowMarineSummary(window, state.weather.hourly, state.marine.hourly);
    const wind = summary.values.wind_speed_10m;
    const windMean = Number.isFinite(wind) ? wind.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km/h' : 'Indisponível';
    const sync = checkSolunarSync(window, solunar);
    const hasThunder = checkWindowThunderstorm(window, state.weather);

    const startEpoch = Date.parse(`${window.startDate}T${window.startHour}:00Z`) - offset * 1000;
    const endEpoch = Date.parse(`${window.endDate}T${window.endHour}:00Z`) - offset * 1000;
    const isEnded = endEpoch <= now;
    const isLive = startEpoch <= now && endEpoch > now;

    if (!isEnded) {
      allWindowsEnded = false;
    }

    const statusPill = isEnded
      ? `<span class="window-status-pill is-ended">⏳ Janela encerrada hoje (${window.endHour})</span>`
      : isLive
        ? '<span class="window-status-pill is-live">🟢 Janela em andamento agora</span>'
        : '';

    const syncHtml = hasThunder
      ? '<span class="window-solunar-chip is-danger">⚡ Risco de Raios</span>'
      : (sync ? `<span class="window-solunar-chip">⚡ ${sync.badge}</span>` : '<span class="window-solunar-chip is-neutral">🕒 Janela Sugerida</span>');

    const peakNote = Number.isFinite(event.level) ? `<small class="window-peak-note">Preamar prevista: ${event.level.toFixed(2).replace('.', ',')} m às ${event.hour}</small>` : '';

    const labelHtml = hasThunder
      ? '<span class="window-label window-danger-pill">⚡ ALERTA DE PERIGO · TROVOADA PREVISTA</span>'
      : `<span class="window-label">${i === 0 ? "PRIMEIRA JANELA" : "SEGUNDA JANELA"} SUGERIDA</span>`;

    const dangerAlert = hasThunder ? `
      <div class="window-danger-alert-box" role="alert">
        <strong class="danger-alert-title"><span class="danger-icon" aria-hidden="true">⚡</span> AVISO DE PERIGO: NUNCA USE VARAS DE CARBONO</strong>
        <p class="danger-alert-desc">Previsão de tempestade e descargas elétricas! <b>Varas de carbono ou grafite agem como para-raios</b> e atraem raios fatais na praia. Não permaneça na areia empunhando a vara; recolha o equipamento e procure abrigo seguro imediatamente.</p>
      </div>` : '';

    const isPro = checkIsPro();
    const windHtml = hasThunder
      ? '<p class="window-wind window-wind-danger"><span aria-hidden="true">⚠️</span> Risco de tempestade · <b>Interrompa a pescaria</b></p>'
      : `<p class="window-wind"><span aria-hidden="true">↗</span> Vento médio <b>${windMean}</b></p>`;

    const sargassumHtml = isPro
      ? `<p class="window-sargassum"><span aria-hidden="true">🌿</span> Índice de sargaço no dia <b class="sargassum-window-pill is-${currentSargassum.tone}">${currentSargassum.level}</b></p>`
      : `<p class="window-sargassum is-locked"><span aria-hidden="true">🌿</span> Índice de sargaço no dia <button type="button" class="sargassum-window-pill is-pro-locked" data-pro-action="sargaco" title="Recurso exclusivo do Clube PRO">🔒 Ver no PRO</button></p>`;

    return `<div class="window-card ${hasThunder ? 'is-danger-thunderstorm' : ''} ${springTide ? 'spring-tide-window' : ''} ${isEnded ? 'is-window-ended' : ''}">${tideBadge}${statusPill}${syncHtml}${labelHtml}<strong>${window.startHour} — ${window.endHour}</strong>${peakNote}${dangerAlert}${windHtml}${sargassumHtml}<span class="wave-lines" aria-hidden="true">≈≈</span></div>`;
  }).join("");

  els.fishingWindows.innerHTML = windowsHtml;

  if (state.selectedDay === 0 && allWindowsEnded && highs.length > 0 && els.windowCompletedBanner) {
    const tomorrowIndex = 1;
    const tomorrowDate = state.weather?.daily?.time?.[tomorrowIndex];
    if (tomorrowDate) {
      const tomorrowWCode = state.weather.daily.weather_code?.[tomorrowIndex];
      const tomorrowHasThunder = [95, 96, 99].includes(tomorrowWCode);
      const tomorrowDayName = formatDate(tomorrowDate, { weekday: 'long', day: 'numeric', month: 'short' });

      els.windowCompletedBanner.className = `windows-completed-banner ${tomorrowHasThunder ? 'has-thunder-next' : ''}`;
      els.windowCompletedBanner.innerHTML = `
        <div class="windows-completed-left">
          <span class="completed-icon" aria-hidden="true">${tomorrowHasThunder ? '⚡' : '🌊'}</span>
          <div class="windows-completed-text">
            <strong>${tomorrowHasThunder ? 'Janelas de hoje encerradas · Atenção: Trovoada prevista para amanhã!' : 'Janelas de hoje encerradas · Próximas marés amanhã'}</strong>
            <p>${tomorrowHasThunder
              ? `As marés de hoje ocorreram pela manhã/tarde e já terminaram. <b>Atenção: amanhã (${tomorrowDayName}) há previsão de raios e trovoada</b>. Nunca use varas de carbono sob tempestade.`
              : `As janelas de pesca de hoje já se encerraram. Veja as preamares previstas para amanhã (${tomorrowDayName}) para programar sua pescaria.`
            }</p>
          </div>
        </div>
        <button type="button" class="windows-jump-btn ${tomorrowHasThunder ? 'is-danger-jump' : ''}" id="jumpTomorrowBtn">
          ${tomorrowHasThunder ? '⚡ Ver janela de amanhã com alerta' : 'Ver marés de amanhã ↗'}
        </button>
      `;
      els.windowCompletedBanner.hidden = false;
      const jumpBtn = document.getElementById('jumpTomorrowBtn');
      if (jumpBtn) {
        jumpBtn.onclick = () => {
          state.selectedDay = 1;
          renderDays();
          renderSelectedDay();
          const winSec = document.getElementById('windowsB');
          if (winSec) winSec.scrollIntoView({ behavior: 'smooth' });
        };
      }
    }
  }

  if (els.windowSubnote) {
    if (state.selectedDay === 0 && allWindowsEnded && highs.length > 0) {
      els.windowSubnote.textContent = 'As janelas de pesca de hoje já se encerraram. Acompanhe os horários registrados abaixo ou veja as próximas marés dos próximos dias no seletor acima.';
    } else {
      els.windowSubnote.textContent = 'Cada janela começa três horas antes do pico da maré alta. A nota combina vento, ondas e rajadas para indicar a facilidade da pescaria da areia.';
    }
  }
}

export function checkIsPro() {
  if (typeof window !== 'undefined' && typeof window.isUserPro === 'function') {
    return window.isUserPro();
  }
  try {
    const raw = localStorage.getItem('mare-certa-pro-subscription-v1');
    if (raw) {
      const sub = JSON.parse(raw);
      if (sub && sub.active === true && (!sub.expiresAt || sub.expiresAt > Date.now())) return true;
    }
    const rawVip = localStorage.getItem('mare-certa-admin-vip-grants-v1');
    if (rawVip) {
      const grants = JSON.parse(rawVip);
      if (grants && Object.values(grants).some(g => g && g.active !== false && (!g.expiresAt || g.expiresAt > Date.now()))) return true;
    }
  } catch {}
  return false;
}

function renderSummary(sargassum, date) {
  const isPro = checkIsPro();
  els.summaryDate.textContent = formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' });
  const levelBadge = document.getElementById('sargassumLevelBadge');

  if (isPro) {
    els.summaryTitle.textContent = sargassum.headline;
    if (levelBadge) {
      levelBadge.textContent = `ÍNDICE: ${String(sargassum.level || 'MODERADO').toUpperCase()}`;
      levelBadge.dataset.tone = sargassum.tone || 'moderate';
    }
    els.summaryCards.replaceChildren();
    for (const item of sargassum.cards) {
      const card = document.createElement('article');
      card.className = `summary-item sargassum-card${item.warning ? ' summary-warning' : ''}`;
      if (item.step) {
        const stepEl = document.createElement('span');
        stepEl.className = 'sargassum-step-tag';
        stepEl.textContent = item.step;
        card.append(stepEl);
      }
      const title = document.createElement('h3');
      title.textContent = item.title;
      const text = document.createElement('p');
      text.textContent = item.text;
      card.append(title, text);
      els.summaryCards.append(card);
    }
  } else {
    els.summaryTitle.textContent = 'Previsão de Sargaço na Costa';
    if (levelBadge) {
      levelBadge.textContent = '🔒 EXCLUSIVO PRO';
      levelBadge.dataset.tone = 'pro';
    }
    els.summaryCards.replaceChildren();

    const paywallCard = document.createElement('article');
    paywallCard.className = 'summary-item sargassum-card sargassum-paywall-card';
    paywallCard.innerHTML = `
      <div class="sargassum-paywall-header">
        <span class="sargassum-pro-badge">👑 EXCLUSIVO CLUBE PESCADOR PRO</span>
        <h3>Desbloqueie o Índice de Sargaço em Tempo Real</h3>
      </div>
      <p class="sargassum-paywall-desc">Nossa tecnologia cruza a <b>sazonalidade biológica de floração</b>, a <b>orientação da praia</b> e o <b>vetor do vento (maral vs terral)</b> para prever se a praia estará limpa ou com acúmulo de algas.</p>
      <div class="sargassum-paywall-features">
        <span>✓ Previsão diária para todas as praias e pontos costeiros</span>
        <span>✓ Alerta de vento maral e efeito vassoura na areia</span>
        <span>✓ Recomendações práticas para chicotes e montagens</span>
      </div>
      <button type="button" class="primary-button sargassum-unlock-cta-btn" data-pro-action="sargaco">
        👑 Desbloquear no Clube PRO (a partir de R$ 8,33/mês)
      </button>
    `;
    els.summaryCards.append(paywallCard);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('mare-certa:pro-changed', () => {
    if (state.weather && state.weather.daily) {
      renderSelectedDay();
    }
  });
}

function renderUnavailable() {
  clearPreview();
  clearMarinePanel();
  els.tideSource.textContent = 'Sem previsão marítima carregada.';
  els.summaryTitle.textContent = 'Resumo indisponível'; els.summaryDate.textContent = ''; els.summaryCards.replaceChildren();
  els.windSpeed.textContent = '—'; els.windDirection.textContent = 'Direção indisponível'; els.moonName.textContent = '—'; els.moonPercent.textContent = '—';
  els.uvContext.textContent = els.locationName.textContent; els.uvIndex.textContent = '—'; els.uvLevel.textContent = 'Índice indisponível'; els.dayTemperature.textContent = 'Indisponível';
  els.dayStrip.innerHTML = `<div class="day-card"><span>SEM DADOS</span><b>Previsão indisponível</b><small>Tente novamente</small></div>`;
  els.tideChart.innerHTML = `<text x="380" y="120" text-anchor="middle" class="axis-label">Não foi possível carregar a curva de maré</text>`;
  els.tideEvents.innerHTML = ""; els.fishingWindows.innerHTML = "";
}

const COASTAL_ALIASES = [
  // SP
  { keys: ['sp', 'sao paulo', 'são paulo', 'santos', 'baixada santista'], spot: { name: 'Santos (Porto & Praias)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.9619, longitude: -46.3042 } },
  { keys: ['sp', 'sao paulo', 'são paulo', 'sao sebastiao', 'são sebastião', 'litoral norte'], spot: { name: 'São Sebastião (Litoral Norte)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.8111, longitude: -45.4014 } },
  { keys: ['sp', 'sao paulo', 'são paulo', 'guaruja', 'guarujá'], spot: { name: 'Guarujá (Praia da Enseada)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.9931, longitude: -46.2564 } },
  { keys: ['sp', 'sao paulo', 'são paulo', 'ubatuba'], spot: { name: 'Ubatuba (Itamambuca / Grande)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.4339, longitude: -45.0839 } },
  { keys: ['sp', 'sao paulo', 'são paulo', 'ilhabela'], spot: { name: 'Ilhabela (Litoral Norte)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.7781, longitude: -45.3581 } },
  // RJ
  { keys: ['rj', 'rio', 'rio de janeiro', 'copacabana', 'maracana', 'guanabara'], spot: { name: 'Rio de Janeiro (Copacabana / Ilha Fiscal)', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.9064, longitude: -43.1822 } },
  { keys: ['rj', 'rio', 'rio de janeiro', 'arraial', 'arraial do cabo', 'buzios', 'búzios', 'cabo frio', 'regiao dos lagos'], spot: { name: 'Arraial do Cabo / Búzios', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.9661, longitude: -42.0278 } },
  { keys: ['rj', 'rio', 'rio de janeiro', 'angra', 'angra dos reis', 'ilha grande', 'paraty'], spot: { name: 'Angra dos Reis / Ilha Grande', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -23.0111, longitude: -44.3186 } },
  { keys: ['rj', 'rio', 'rio de janeiro', 'niteroi', 'niterói', 'itaipu', 'icarai'], spot: { name: 'Niterói (Icaraí / Itaipu)', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.9035, longitude: -43.1111 } },
  { keys: ['rj', 'rio', 'rio de janeiro', 'macae', 'macaé', 'imbetiba'], spot: { name: 'Macaé (Terminal de Imbetiba)', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.3842, longitude: -41.7719 } },
  // PE
  { keys: ['pe', 'recife', 'pernambuco', 'boa viagem'], spot: { name: 'Recife (Boa Viagem / Porto)', admin1: 'Pernambuco, PE', country_code: 'BR', latitude: -8.0539, longitude: -34.8711 } },
  { keys: ['pe', 'suape', 'porto de galinhas', 'pernambuco'], spot: { name: 'Porto de Suape / Galinhas', admin1: 'Pernambuco, PE', country_code: 'BR', latitude: -8.3944, longitude: -34.9592 } },
  { keys: ['pe', 'noronha', 'fernando de noronha'], spot: { name: 'Fernando de Noronha', admin1: 'Pernambuco, PE', country_code: 'BR', latitude: -3.8372, longitude: -32.4033 } },
  // BA
  { keys: ['ba', 'salvador', 'bahia', 'barra', 'rio vermelho'], spot: { name: 'Salvador (Farol da Barra)', admin1: 'Bahia, BA', country_code: 'BR', latitude: -12.9714, longitude: -38.5014 } },
  { keys: ['ba', 'ilheus', 'ilhéus', 'bahia'], spot: { name: 'Ilhéus (Porto do Malhado)', admin1: 'Bahia, BA', country_code: 'BR', latitude: -14.7828, longitude: -39.0292 } },
  // SC
  { keys: ['sc', 'florianopolis', 'florianópolis', 'floripa', 'santa catarina'], spot: { name: 'Florianópolis (Joaquina / Campeche)', admin1: 'Santa Catarina, SC', country_code: 'BR', latitude: -27.5969, longitude: -48.5556 } },
  { keys: ['sc', 'itajai', 'itajaí', 'balneario camboriu', 'camboriu'], spot: { name: 'Porto de Itajaí / Balneário', admin1: 'Santa Catarina, SC', country_code: 'BR', latitude: -26.9111, longitude: -48.6583 } },
  // RN
  { keys: ['rn', 'natal', 'rio grande do norte', 'ponta negra'], spot: { name: 'Natal (Ponta Negra / Porto)', admin1: 'Rio Grande do Norte, RN', country_code: 'BR', latitude: -5.7792, longitude: -35.2047 } },
  { keys: ['rn', 'pipa', 'tibau do sul'], spot: { name: 'Pipa (Tibau do Sul)', admin1: 'Rio Grande do Norte, RN', country_code: 'BR', latitude: -6.2294, longitude: -35.0489 } },
  // CE
  { keys: ['ce', 'fortaleza', 'ceara', 'ceará', 'mucuripe', 'iracema'], spot: { name: 'Fortaleza (Porto de Mucuripe)', admin1: 'Ceará, CE', country_code: 'BR', latitude: -3.7150, longitude: -38.4767 } },
  // ES
  { keys: ['es', 'vitoria', 'vitória', 'espirito santo', 'espírito santo'], spot: { name: 'Vitória (Praia de Camburi)', admin1: 'Espírito Santo, ES', country_code: 'BR', latitude: -20.3222, longitude: -40.3375 } },
  { keys: ['es', 'guarapari'], spot: { name: 'Guarapari', admin1: 'Espírito Santo, ES', country_code: 'BR', latitude: -20.6711, longitude: -40.4981 } },
  // PB
  { keys: ['pb', 'joao pessoa', 'joão pessoa', 'paraiba', 'paraíba', 'bessa'], spot: { name: 'Praia do Bessa (João Pessoa)', admin1: 'Paraíba, PB', country_code: 'BR', latitude: -7.0633, longitude: -34.8428 } },
  { keys: ['pb', 'cabedelo', 'intermares', 'poco'], spot: { name: 'Intermares (Cabedelo)', admin1: 'Cabedelo, PB', country_code: 'BR', latitude: -7.0319, longitude: -34.8375 } }
];

function normalizeStr(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

async function searchLocations(term) {
  els.searchResults.innerHTML = `<p class="location-note search-loading"><span class="mini-spinner" aria-hidden="true"></span>Buscando locais…</p>`;
  const norm = normalizeStr(term);
  const aliasMatches = COASTAL_ALIASES
    .filter(item => item.keys.some(k => norm === k || (norm.length >= 2 && k.includes(norm)) || (k.length >= 3 && norm.includes(k))))
    .map(item => item.spot);

  try {
    const data = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(term)}&count=6&language=pt&format=json`);
    const rawResults = data.results || [];
    const brResults = rawResults.filter(r => r.country_code === 'BR');
    const otherResults = rawResults.filter(r => r.country_code !== 'BR');

    const combined = [...aliasMatches];
    for (const r of [...brResults, ...otherResults]) {
      if (!combined.some(c => Math.abs(c.latitude - r.latitude) < 0.05 && Math.abs(c.longitude - r.longitude) < 0.05)) {
        combined.push({
          name: r.name,
          admin1: [r.admin1, r.country].filter(Boolean).join(', '),
          country_code: r.country_code || 'BR',
          latitude: r.latitude,
          longitude: r.longitude
        });
      }
    }

    const finalResults = combined.slice(0, 8);
    els.searchResults.innerHTML = finalResults.length ? finalResults.map((item, index) => `<button type="button" class="result-button" data-result="${index}" role="option"><span><strong>${item.name}</strong><br><small>${[item.admin1, item.country_code].filter(Boolean).join(", ")}</small></span><span aria-hidden="true">＋</span></button>`).join("") : `<p class="location-note">Nenhum local encontrado. Tente uma cidade próxima.</p>`;
    els.searchResults.querySelectorAll("button").forEach(button => button.addEventListener("click", () => selectLocation(finalResults[Number(button.dataset.result)])));
  } catch {
    if (aliasMatches.length) {
      els.searchResults.innerHTML = aliasMatches.map((item, index) => `<button type="button" class="result-button" data-result="${index}" role="option"><span><strong>${item.name}</strong><br><small>${item.admin1}</small></span><span aria-hidden="true">＋</span></button>`).join("");
      els.searchResults.querySelectorAll("button").forEach(button => button.addEventListener("click", () => selectLocation(aliasMatches[Number(button.dataset.result)])));
    } else {
      els.searchResults.innerHTML = `<p class="location-note">A busca falhou. Tente novamente em instantes.</p>`;
    }
  }
}

function selectLocation(location) {
  showLocationLoader(location);
  saveLocation(location); closeLocationPanel(); els.searchResults.innerHTML = ""; els.locationSearch.value = ""; loadForecast();
}

function closeLocationPanel() { els.locationPanel.hidden = true; els.locationButton.setAttribute("aria-expanded", "false"); }

els.locationButton.addEventListener("click", () => {
  const willOpen = els.locationPanel.hidden; els.locationPanel.hidden = !willOpen; els.locationButton.setAttribute("aria-expanded", String(willOpen));
  if (willOpen) setTimeout(() => els.locationSearch.focus(), 0);
});
if (els.favLocationBtn) {
  els.favLocationBtn.addEventListener("click", toggleFavoriteCurrentLocation);
}
document.addEventListener("click", event => { if (!event.target.closest(".location-wrap")) closeLocationPanel(); });
els.searchForm.addEventListener("submit", event => { event.preventDefault(); const term = els.locationSearch.value.trim(); if (term.length >= 2) searchLocations(term); });
els.useGps.addEventListener("click", () => {
  if (!navigator.geolocation) return;
  els.useGps.textContent = "Localizando...";
  navigator.geolocation.getCurrentPosition(
    position => { els.useGps.textContent = "Usar minha localização atual"; selectLocation({ name: "Minha localização", admin1: "GPS", latitude: position.coords.latitude, longitude: position.coords.longitude, country_code: "BR" }); },
    () => { els.useGps.textContent = "Não foi possível acessar sua localização"; setTimeout(() => els.useGps.textContent = "Usar minha localização atual", 2500); },
    { enableHighAccuracy: true, timeout: 10000 }
  );
});
els.retryButton.addEventListener("click", loadForecast);

function registerWebMcp() {
  const context = document.modelContext;
  if (!context?.registerTool) return;
  const selectSchema = { type: "object", properties: { name: { type: "string" }, latitude: { type: "number" }, longitude: { type: "number" } }, required: ["name", "latitude", "longitude"], additionalProperties: false };
  try {
    context.registerTool({
      name: "save_fishing_location", title: "Salvar local de pesca", description: "Salva uma localização por nome e coordenadas e atualiza a previsão visível.", inputSchema: selectSchema,
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      async execute(input) { if (!input || typeof input.name !== "string" || !Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) throw new Error("Localização inválida"); saveLocation({ ...input, admin1: "Local salvo" }); await loadForecast(); return { saved: true, location: input.name }; }
    });
    context.registerTool({
      name: "read_fishing_conditions", title: "Consultar condições de pesca", description: "Retorna um resumo das condições exibidas para o dia selecionado.", inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute() { return { location: els.locationName.textContent, date: els.selectedDate.textContent, wind: `${els.windSpeed.textContent} km/h`, moon: `${els.moonName.textContent} — ${els.moonPercent.textContent}`, maritime: state.weather && !$('#marineContent').hidden ? { date: state.weather.daily.time[state.selectedDay], aggregation: 'média da janela selecionada', window: document.querySelector('#marineWindowTabs [aria-selected="true"]')?.textContent || null, condition: $('#marineRatingLabel').textContent, score: $('#marineGaugeValue').textContent } : null }; }
    });
  } catch { /* Navegadores sem suporte simplesmente ignoram WebMCP. */ }
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isLocal) {
    navigator.serviceWorker.getRegistrations().then(regs => {
      let hadSw = false;
      Promise.all(regs.map(r => { hadSw = true; return r.unregister(); })).then(() => {
        if ('caches' in window) caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))));
        if (hadSw && !sessionStorage.getItem('sw-purged-v4')) {
          sessionStorage.setItem('sw-purged-v4', '1');
          location.reload();
        }
      });
    }).catch(() => {});
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

document.addEventListener("click", event => {
  const seoLink = event.target.closest("[data-seo-spot-slug]");
  if (!seoLink) return;
  event.preventDefault();
  const matched = resolveSeoLocationBySlug(seoLink.dataset.seoSpotSlug);
  if (matched) {
    selectLocation(matched);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

window.addEventListener('mare-certa:set-location', event => {
  const loc = event.detail;
  if (loc && Number.isFinite(Number(loc.latitude)) && Number.isFinite(Number(loc.longitude))) {
    selectLocation(loc);
  }
});

updateLocationLabel(); renderSpotQuickBar(); applyAdaptiveSeo({ location: state.location }); registerWebMcp(); loadForecast();
