import { conditionsSummary, hourlyDay } from './conditions.js?v=e2046439115a';
import { marinePoints, findTideEvents, fishingWindow, isNearCabedelo, officialTideDay } from './tides.js?v=be4efcbcd41a';
import { renderMarinePanel, clearMarinePanel, windowMarineSummary } from './marine-b.js?v=8dd1bcc2404b';
import { clearPreview, renderPreview, forecastDays, PRESET_SPOTS, solunarPeriods, checkSolunarSync, checkWindowThunderstorm, getLightningRiskIndex, getPreWindowCautionAlert, calculateSargassumIndex, buildHarborTideDay, fetchBrazilianHarborTides, findNearestBrazilianHarbor, setSpeciesLocation, applyAdaptiveSeo, resolveSeoLocationBySlug, resolveLocationByQuery, slugifyLocation, generateAstronomicalTideDay, generateFreshwaterDay } from './preview-b.js?v=a04bcd020afa';

const DEFAULT_LOCATION = { name: "João Pessoa", admin1: "Paraíba", country_code: "BR", latitude: -7.115, longitude: -34.8631 };
const state = { location: loadLocation(), favorites: loadFavorites(), weather: null, marine: null, brazilTides: null, selectedDay: 0, aborter: null };

const $ = (selector) => document.querySelector(selector);
const els = {
  locationButton: $("#locationButton"), locationPanel: $("#locationPanel"), locationName: $("#locationName"),
  searchForm: $("#searchForm"), locationSearch: $("#locationSearch"), searchResults: $("#searchResults"), useGps: $("#useGps"),
  spotQuickBar: $("#spotQuickBar"), favLocationBtn: $("#favLocationBtn"), livePill: $(".live-pill"),
  dayStrip: $("#dayStrip"), dashboard: $("#dashboard"), selectedDate: $("#selectedDate"), tideChart: $("#tideChart"),
  tideEvents: $("#tideEvents"), fishingWindows: $("#fishingWindows"), moonName: $("#moonName"), moonPercent: $("#moonPercent"),
  moonVisual: $("#moonVisual"), windSpeed: $("#windSpeed"), windDirection: $("#windDirection"), windArrow: $("#windArrow"),
  uvStrip: $(".uv-strip"), uvContext: $("#uvContext"), uvIndex: $("#uvIndex"), uvLevel: $("#uvLevel"), dayTemperature: $("#dayTemperature"),
  seaTemperature: $("#seaTemperature"), seaTempCol: $("#seaTempCol"), seaTempDivider: $("#seaTempDivider"),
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
    if (typeof window !== "undefined") {
      if (window.__INITIAL_SEO_LOCATION__ && Number.isFinite(Number(window.__INITIAL_SEO_LOCATION__.latitude))) {
        return window.__INITIAL_SEO_LOCATION__;
      }
      if (typeof window.location?.pathname === "string") {
        const pathMatch = window.location.pathname.match(/\/tabua-da-mare\/([^/?#]+)/i);
        if (pathMatch && pathMatch[1]) {
          const matchedPath = resolveSeoLocationBySlug(decodeURIComponent(pathMatch[1])) || resolveLocationByQuery(decodeURIComponent(pathMatch[1]));
          if (matchedPath) return matchedPath;
        }
      }
      if (window.location?.search) {
        const params = new URLSearchParams(window.location.search);
        const localSlug = params.get("local") || params.get("cidade") || params.get("praia");
        if (localSlug) {
          const matched = resolveSeoLocationBySlug(localSlug) || resolveLocationByQuery(localSlug);
          if (matched) return matched;
        }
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

function getActiveUid() {
  try {
    return localStorage.getItem('mare-certa-last-active-uid') || null;
  } catch {
    return null;
  }
}

function loadFavorites(uid = getActiveUid()) {
  try {
    if (uid) {
      // 1. Tenta cache isolado por usuário
      const userFavs = localStorage.getItem(`mare-certa-favorites-${uid}`);
      if (userFavs) return JSON.parse(userFavs) || [];

      // 2. Tenta perfil estendido salvo localmente
      const profiles = JSON.parse(localStorage.getItem('mare-certa-fisher-profiles-v1') || '{}');
      if (Array.isArray(profiles[uid]?.favoriteSpots)) {
        return profiles[uid].favoriteSpots;
      }

      // 3. Migração transparente da chave legada se o usuário logou pela primeira vez
      const legacy = localStorage.getItem('mare-certa-favorites');
      if (legacy) {
        const parsed = JSON.parse(legacy) || [];
        localStorage.setItem(`mare-certa-favorites-${uid}`, JSON.stringify(parsed));
        localStorage.removeItem('mare-certa-favorites');
        return parsed;
      }
      return [];
    } else {
      // Visitante deslogado: NUNCA lê dados de contas de usuários!
      // Limpa chave legada global para eliminar vazamento histórico
      localStorage.removeItem('mare-certa-favorites');
      const guestFavs = localStorage.getItem('mare-certa-favorites-guest');
      return guestFavs ? (JSON.parse(guestFavs) || []) : [];
    }
  } catch {
    return [];
  }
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

  const uid = getActiveUid();
  try {
    if (uid) {
      localStorage.setItem(`mare-certa-favorites-${uid}`, JSON.stringify(state.favorites));
      try {
        const profiles = JSON.parse(localStorage.getItem('mare-certa-fisher-profiles-v1') || '{}');
        if (profiles[uid]) {
          profiles[uid].favoriteSpots = state.favorites;
          profiles[uid].updatedAt = Date.now();
          localStorage.setItem('mare-certa-fisher-profiles-v1', JSON.stringify(profiles));
        }
      } catch {}

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mare-certa:save-favorites', {
          detail: { uid, favorites: state.favorites }
        }));
      }
    } else {
      localStorage.setItem('mare-certa-favorites-guest', JSON.stringify(state.favorites));
    }
    localStorage.removeItem('mare-certa-favorites');
  } catch {}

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
    const spotSlug = spot.slug || spot.id || slugifyLocation(spot.name, spot.admin1);
    return `<a href="?local=${encodeURIComponent(spotSlug)}" class="spot-pill ${active ? "active" : ""}" data-spot-index="${idx}" aria-current="${active ? "page" : "false"}">
      ${spot.isFav ? '<span class="spot-star" aria-hidden="true">★</span>' : '<span class="spot-pin" aria-hidden="true">⚓</span>'}
      <span>${spot.name}</span>
    </a>`;
  }).join("");

  els.spotQuickBar.querySelectorAll(".spot-pill").forEach(btn => {
    btn.addEventListener("click", event => {
      event.preventDefault();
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
    if (typeof window !== "undefined" && window.history?.pushState) {
      const slug = location?.slug || slugifyLocation(location.name, location.admin1);
      if (slug) {
        const targetSearch = `?local=${encodeURIComponent(slug)}`;
        if (window.location.search !== targetSearch) {
          window.history.pushState({ slug }, "", targetSearch);
        }
      }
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
  return `mare-certa-cache-v2:${Number(loc.latitude).toFixed(2)},${Number(loc.longitude).toFixed(2)}`;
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
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?${common}&past_days=1&wind_speed_unit=kmh&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,precipitation_probability,precipitation,weather_code,cape,convective_inhibition&current=wind_speed_10m,wind_direction_10m&daily=weather_code,moon_phase,wind_speed_10m_max,wind_direction_10m_dominant,precipitation_probability_max,uv_index_max,temperature_2m_min,temperature_2m_max`;
  const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${latitude}&longitude=${longitude}&timezone=auto&past_days=1&forecast_days=8&hourly=sea_level_height_msl,wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,sea_surface_temperature&cell_selection=sea`;

  setLoading(true);
  try {
    let weather = null;
    let marine = null;
    try {
      [weather, marine] = await Promise.all([
        fetchJson(weatherUrl, state.aborter.signal),
        fetchJson(marineUrl, state.aborter.signal).catch(mErr => {
          if (mErr?.name === 'AbortError') throw mErr;
          return null;
        })
      ]);
    } catch (fErr) {
      if (fErr?.name === 'AbortError') throw fErr;
      weather = await fetchJson(weatherUrl, state.aborter.signal);
    }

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
    } else if (validWaveCount < 18 && !harbor) {
      // Cobertura costeira internacional para baías e cidades litorâneas (ex: Brisbane, estuários)
      const OFFSHORE_OFFSETS = [
        [0, 0.25], [0, -0.25], [0.25, 0], [-0.25, 0],
        [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25],
        [0, 0.5], [0, -0.5], [0.5, 0], [-0.5, 0]
      ];
      for (const [dLat, dLon] of OFFSHORE_OFFSETS) {
        try {
          const probeLat = (Number(latitude) + dLat).toFixed(4);
          const probeLon = (Number(longitude) + dLon).toFixed(4);
          const probeUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${probeLat}&longitude=${probeLon}&timezone=auto&past_days=1&forecast_days=8&hourly=sea_level_height_msl,wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,sea_surface_temperature&cell_selection=sea`;
          const probeMarine = await fetchJson(probeUrl, state.aborter.signal);
          const probeWaveCount = (probeMarine?.hourly?.wave_height || []).filter(v => Number.isFinite(v)).length;
          if (probeWaveCount >= 18) {
            marine = probeMarine;
            break;
          }
        } catch (probeErr) {
          if (probeErr?.name === 'AbortError') throw probeErr;
        }
      }
    }

    const finalWaveCount = (marine?.hourly?.wave_height || []).filter(v => Number.isFinite(v)).length;
    const finalSeaCount = (marine?.hourly?.sea_level_height_msl || []).filter(v => Number.isFinite(v)).length;
    state.isCoastal = (finalWaveCount >= 12 || finalSeaCount >= 12);
    state.isFreshwater = !state.isCoastal;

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
    if (cached?.weather && (cached?.marine || state.isFreshwater || !state.isCoastal)) {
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
  if (official && official.available && official.events?.length) return official;
  if (state.brazilTides) {
    const harborDay = buildHarborTideDay(state.brazilTides, date);
    if (harborDay) return harborDay;
  }
  const allPoints = marinePoints(state.marine?.hourly);
  const points = allPoints.filter(p => p.time.startsWith(`${date}T`) && Number.isFinite(p.level));
  const events = findTideEvents(allPoints).filter(p => p.time.startsWith(`${date}T`));
  if (events.length > 0 && points.length >= 12) {
    return { date, points, events };
  }
  const moonPhase = state.weather?.daily?.moon_phase?.[index] ?? 0;
  const lon = Number(state.location?.longitude) || -34.8631;
  const lat = Number(state.location?.latitude) || 0;

  if (state.isCoastal) {
    return generateAstronomicalTideDay(date, moonPhase, lon, lat);
  }
  return generateFreshwaterDay(date, moonPhase, lon, state.weather?.hourly);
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
    return `<button class="day-card ${index === state.selectedDay ? "active" : ""}" data-day="${index}" type="button" aria-pressed="${index === state.selectedDay}">
      <span>${index === 0 ? "Hoje" : formatDate(date, { weekday: "short" }).replace(".", "")}</span>
      <b>${formatDate(date, { day: "2-digit", month: "short" }).replace(" de ", " ")}${tempBadge}</b>
      <small>🌙 ${moon.illumination}% lua</small>
    </button>`;
  }).join("");
  els.dayStrip.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    state.selectedDay = Number(button.dataset.day); renderDays(); renderSelectedDay();
  }));
}

function renderSelectedDay() {
  const index = state.selectedDay;
  const { date, points, events, official, brazilApi, available, harborName, institution, astronomical, isFreshwater } = dayData(index);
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
      : isFreshwater
        ? '📍 Região Continental / Água Doce · Sem marés oceânicas. A atividade dos peixes é orientada pelo Ciclo Solunar (Trânsitos Lunares), Pressão Barométrica e Condições Climáticas.'
        : astronomical
          ? `Curva estimada: Modelo Astronômico Global (M2 / Ciclo Lunar). Amostras horárias calibradas pelo ciclo lunar e longitude local. Fuso: ${state.weather?.timezone || 'local'}.`
          : `Curva estimada: Open-Meteo / modelo oceânico. Amostras horárias; picos aproximados. Fuso: ${state.marine?.timezone || 'local da previsão'}. Alturas relativas ao nível médio global do mar, não ao zero da tábua oficial.`;

  const shortHarbor = state.brazilTides?.matchedHarbor?.name || harborName || "porto oficial";
  els.selectedDate.textContent = index === 0
    ? official
      ? "Hoje · referência Cabedelo"
      : brazilApi
        ? `Hoje · ${shortHarbor}`
        : isFreshwater
          ? "Hoje · Água Doce / Interior"
          : "Hoje, no seu ponto"
    : formatDate(date, { weekday: "long", day: "numeric", month: "long" });

  const isSpringTide = !isFreshwater && (moon.name === 'Lua nova' || moon.name === 'Lua cheia');
  const tideLevels = events.map(e => e.level).filter(Number.isFinite);
  const tideAmplitude = (!isFreshwater && tideLevels.length >= 2)
    ? Math.max(...tideLevels) - Math.min(...tideLevels)
    : null;
  const maxHighTideLevel = (!isFreshwater && tideLevels.length)
    ? Math.max(...tideLevels)
    : null;

  const dayTimes = state.marine?.hourly?.time || [];
  const dayPrefix = `${date}T`;
  const daySeaTemps = [];
  dayTimes.forEach((t, i) => {
    if (t.startsWith(dayPrefix)) {
      const val = state.marine?.hourly?.sea_surface_temperature?.[i];
      if (Number.isFinite(val)) daySeaTemps.push(val);
    }
  });
  const avgSeaTemp = daySeaTemps.length ? daySeaTemps.reduce((a, b) => a + b, 0) / daySeaTemps.length : null;

  const sargassum = calculateSargassumIndex({
    date,
    location: state.location,
    windSpeed: wind,
    windDirection: windDeg,
    isSpringTide,
    tideAmplitude,
    highTideLevel: maxHighTideLevel,
    waterTemperature: avgSeaTemp
  });

  renderChart(points, events, isFreshwater);
  renderEvents(events, isFreshwater);
  renderWindows(events, moon, date, sargassum, isFreshwater);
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
    ? `${Math.round(temperatureMin)}° a ${Math.round(temperatureMax)} °C`
    : 'Indisponível';

  if (els.seaTemperature && els.seaTempCol) {
    if (isFreshwater || !Number.isFinite(avgSeaTemp)) {
      if (isFreshwater) {
        els.seaTemperature.innerHTML = '<span class="sea-temp-qualifier">Água doce</span>';
      } else {
        els.seaTemperature.textContent = '—';
      }
    } else {
      const tempNum = avgSeaTemp;
      const qualifier = tempNum >= 26.5 ? 'Morna' : tempNum >= 22.5 ? 'Agradável' : tempNum >= 19.5 ? 'Fria' : 'Muito fria';
      els.seaTemperature.innerHTML = `${tempNum.toFixed(1).replace('.', ',')} °C <span class="sea-temp-qualifier">(${qualifier})</span>`;
    }
  }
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

function renderChart(points, events, isFreshwater = false) {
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
    const label = isFreshwater ? `${Math.round(val * 100)}%` : `${val.toFixed(2)}m`;
    return `<line x1="${left}" y1="${yy}" x2="${width-right}" y2="${yy}" class="grid-line"/><text x="4" y="${yy+4}" class="axis-label">${label}</text>`;
  }).join("");
  const hours = [0, 4, 8, 12, 16, 20].map(hour => {
    return `<text x="${left + hour / 24 * (width - left - right)}" y="${height-8}" text-anchor="middle" class="axis-label">${String(hour).padStart(2, '0')}:00</text>`;
  }).join("");
  const markers = events.map(event => {
    const xx = xTime(event.time), yy = y(event.level);
    const eventText = isFreshwater
      ? `${event.hour} (${event.type === "high" ? "Maior" : "Menor"})`
      : `${event.hour} (${event.level.toFixed(1)}m)`;
    return `<circle cx="${xx}" cy="${yy}" r="5.5" class="event-point ${event.type}"/><text x="${xx}" y="${event.type === "high" ? yy-12 : yy+20}" text-anchor="middle" class="event-label">${eventText}</text>`;
  }).join("");
  els.tideChart.innerHTML = `<defs><linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4de1c1" stop-opacity=".32"/><stop offset="1" stop-color="#4de1c1" stop-opacity="0"/></linearGradient></defs>${grid}<path d="${area}" class="tide-area"/><path d="${path}" class="tide-line"/>${markers}${hours}`;
}

function renderEvents(events, isFreshwater = false) {
  if (!events.length) { els.tideEvents.innerHTML = `<p class="chart-note">Os extremos de maré não foram identificados nesta previsão.</p>`; return; }
  if (isFreshwater) {
    els.tideEvents.innerHTML = events.slice(0, 4).map(event => `
      <div class="tide-event solunar-event ${event.type}">
        <span>${event.type === "high" ? "🌟 PICO MAIOR" : "⭐ PICO MENOR"}</span>
        <strong>${event.hour}</strong>
        <small>${event.type === "high" ? "Atividade Máxima" : "Atividade Moderada"}</small>
      </div>
    `).join("");
    return;
  }
  els.tideEvents.innerHTML = events.slice(0, 4).map(event => `<div class="tide-event ${event.type}"><span>${event.type === "high" ? "▲ MARÉ ALTA" : "▼ MARÉ BAIXA"}</span><strong>${event.hour}</strong><small>${event.level.toFixed(2)} m</small></div>`).join("");
}

function renderWindows(events, moon, date, daySargassum = null, isFreshwater = false) {
  const springTide = moon.name === 'Lua nova' || moon.name === 'Lua cheia';
  const tideLevels = events.map(e => e.level).filter(Number.isFinite);
  const tideAmplitude = (!isFreshwater && tideLevels.length >= 2)
    ? Math.max(...tideLevels) - Math.min(...tideLevels)
    : null;
  const currentSargassum = daySargassum || calculateSargassumIndex({
    date,
    location: state.location,
    windSpeed: state.weather?.daily?.wind_speed_10m_max?.[state.selectedDay],
    windDirection: state.weather?.daily?.wind_direction_10m_dominant?.[state.selectedDay],
    isSpringTide: !isFreshwater && springTide,
    tideAmplitude
  });
  const neapTide = moon.name === 'Quarto crescente' || moon.name === 'Quarto minguante';
  const tideBadge = isFreshwater
    ? '<span class="spring-tide-badge normal-tide-badge">🏞️ Água Doce · Ciclo Solunar</span><p class="spring-tide-note">Pesca em rios e represas orientada pelos trânsitos lunares e pressão atmosférica.</p>'
    : springTide
      ? '<span class="spring-tide-badge">' + moon.name + ' · Marés de sizígia</span><p class="spring-tide-note">Período associado a maior amplitude entre maré alta e baixa.</p>'
      : neapTide
        ? '<span class="spring-tide-badge neap-tide-badge">' + moon.name + ' · Marés de quadratura</span><p class="spring-tide-note">Período associado a menor amplitude entre maré alta e baixa.</p>'
        : '<span class="spring-tide-badge normal-tide-badge">' + moon.name + ' · Ciclo Lunar</span><p class="spring-tide-note">Amplitude de maré intermediária para pesca costeira.</p>';
  const highs = events.filter(e => e.type === "high").slice(0, 2);
  if (!highs.length) { els.fishingWindows.innerHTML = `<div class="window-card"><span class="window-label">SEM JANELA CALCULADA</span><strong>Dados insuficientes</strong><small>Tente outro dia ou um ponto mais próximo da costa.</small></div>`; return; }
  const solunar = solunarPeriods(date, moon.phase, state.location?.longitude ?? -34.8631);
  els.fishingWindows.innerHTML = highs.map((event, i) => {
    const window = fishingWindow(event);
    const summary = windowMarineSummary(window, state.weather.hourly, state.marine?.hourly);
    const wind = summary.values.wind_speed_10m;
    const windDir = Number.isFinite(summary.values.wind_direction_10m)
      ? summary.values.wind_direction_10m
      : state.weather?.daily?.wind_direction_10m_dominant?.[state.selectedDay];
    const windowSargassum = Number.isFinite(wind)
      ? calculateSargassumIndex({
          date,
          location: state.location,
          windSpeed: wind,
          windDirection: windDir,
          isSpringTide: !isFreshwater && springTide,
          tideAmplitude,
          highTideLevel: !isFreshwater && Number.isFinite(event.level) ? event.level : null,
          waterTemperature: summary.values.sea_surface_temperature
        })
      : currentSargassum;
    const windMean = Number.isFinite(wind) ? wind.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km/h' : 'Indisponível';
    const sync = checkSolunarSync(window, solunar);
    const lightningRisk = getLightningRiskIndex(window, state.weather);
    const isInterdicted = lightningRisk.isInterdicted || lightningRisk.level === 'altissimo' || (lightningRisk.score >= 8);
    const hasThunder = !isInterdicted && (lightningRisk.level === 'alto' || lightningRisk.hasThunder || (lightningRisk.score >= 5 && lightningRisk.score <= 7));
    const isOrange = !isInterdicted && !hasThunder && (lightningRisk.isOrange || lightningRisk.level === 'medio' || (lightningRisk.score >= 3 && lightningRisk.score <= 4));

    // Log detalhado no console para conferência e depuração da análise de CAPE, WMO, CIN e precipitação
    const capeVariationText = (lightningRisk.capeSamples?.length > 1 && lightningRisk.minCape !== lightningRisk.maxCape)
      ? ` [${lightningRisk.minCape}–${lightningRisk.maxCape} J/kg]`
      : '';
    const cinText = lightningRisk.effectiveCin != null ? ` + CIN: ${lightningRisk.effectiveCin} J/kg` : '';
    const precipText = (lightningRisk.maxPrecip != null && lightningRisk.maxPrecip > 0) ? ` + Chuva: ${lightningRisk.maxPrecip} mm` : '';
    const obsText = lightningRisk.isObservation ? ` [Observação: ${lightningRisk.observationType}]` : '';
    console.log(`[Maré Certa · Raios] Janela ${window.startHour} — ${window.endHour} (${date}): CAPE máx: ${lightningRisk.maxCape} J/kg${capeVariationText} (P_CAPE=${lightningRisk.pCape ?? 0}) + WMO: ${lightningRisk.effectiveCode ?? '-'} (P_WMO=${lightningRisk.pWmo ?? 0})${cinText}${precipText} + Bônus Carbono: ${lightningRisk.bCarbono ?? 0} = Score ${lightningRisk.score ?? 0} ➔ Nível: ${lightningRisk.level.toUpperCase()} (${lightningRisk.label})${obsText}`);

    let syncHtml = '';
    let lightningHtml = '';
    let dangerAlert = '';

    if (isInterdicted) {
      // 4. Card Vermelho com Bordas Interditadas (2400+ J/kg)
      lightningHtml = `
        <div class="window-lightning-row">
          <span class="tag-interditado-badge"><span aria-hidden="true">⛔</span> PESCA INTERDITADA · RISCO DE VIDA</span>
          <span class="cape-pill-metric">⚡ ${lightningRisk.maxCape} J/kg</span>
        </div>`;
      dangerAlert = `
        <div class="danger-box-interditado" role="alert">
          <p class="danger-alert-desc"><b class="danger-alert-title">⛔ RISCO EXTREMO À VIDA:</b> ${isFreshwater ? 'Varas de pesca e margens são para-raios naturais. Saia da água ou da margem imediatamente.' : 'Praia e varas são para-raios naturais. Evacue a orla imediatamente.'}</p>
        </div>`;
    } else if (hasThunder) {
      // 3. Card Vermelho (625 - 2399 J/kg)
      lightningHtml = `
        <div class="window-lightning-row" title="Índice Convectivo de Raios: ${lightningRisk.label}">
          <span class="lightning-chip is-risk-alto"><span class="lightning-icon" aria-hidden="true">⚡</span> Índice de Raios: <b>ALTO - Risco de vida</b></span>
          <span class="cape-pill-metric">⚡ ${lightningRisk.maxCape} J/kg</span>
        </div>`;
      dangerAlert = `
        <div class="window-danger-alert-box" role="alert">
          <p class="danger-alert-desc"><b>⚡ Perigo com varas de carbono ou grafite:</b> Atraem raios na areia. Recolha o equipamento e procure abrigo.</p>
        </div>`;
    } else if (isOrange) {
      // 2. Card Laranja (310 - 450 J/kg até 624 J/kg)
      lightningHtml = `
        <div class="window-lightning-row">
          <span class="tag-laranja-isolada"><span class="lightning-icon" aria-hidden="true">⚡</span> Possibilidade isolada de raios</span>
          <span class="cape-pill-metric">⚡ ${lightningRisk.maxCape} J/kg</span>
        </div>`;
      dangerAlert = `
        <div class="window-caution-orange-box" role="status">
          <p class="caution-orange-desc">Observe se há nuvens escuras no mar.</p>
        </div>`;
    } else if (lightningRisk.isObservation) {
      // 1b. Card Normal (Verde/Azul) com Tarja Preventiva de Alto Contraste (Convecção Rasa ou Energia Bloqueada)
      // Tag "Observação" removida da parte superior conforme instrução, preservando o layout nativo do card.
      // Apenas a tarja de observação é exibida com alto contraste, mantendo o texto 'Convecção rasa' e ícone '🌦️'.
      const isCapped = lightningRisk.observationType === 'capped_energy';
      const icon = isCapped ? '⛅ ⚡' : '🌦️';
      const title = isCapped ? 'Energia bloqueada:' : 'Convecção rasa:';
      const desc = isCapped
        ? 'Nuvens contidas pela brisa (|CIN| > 50 J/kg). Observe se há nuvens escuras no mar e recolha o equipamento caso o tempo feche.'
        : 'Garoa passageira. Observe se há nuvens escuras no mar e recolha o equipamento caso o tempo feche.';

      syncHtml = isFreshwater
        ? '<span class="window-solunar-chip">🌟 Pico Solunar Maior</span>'
        : (sync ? `<span class="window-solunar-chip">⚡ ${sync.badge}</span>` : '<span class="window-solunar-chip is-neutral">🕒 Janela Sugerida</span>');

      lightningHtml = '';

      dangerAlert = `
        <div class="window-observation-box" role="status">
          <p class="observation-desc"><span aria-hidden="true">${icon}</span> <b>${title}</b> ${desc}</p>
        </div>`;
    } else {
      // 1a. Card Normal Estável (0 - 300 J/kg) - como está no site!
      syncHtml = isFreshwater
        ? '<span class="window-solunar-chip">🌟 Pico Solunar Maior</span>'
        : (sync ? `<span class="window-solunar-chip">⚡ ${sync.badge}</span>` : '<span class="window-solunar-chip is-neutral">🕒 Janela Sugerida</span>');
    }

    let variationNote = '';
    if ((hasThunder || isOrange || isInterdicted) && lightningRisk.showCapeMetric && lightningRisk.capeSamples?.length > 1 && lightningRisk.minCape !== lightningRisk.maxCape) {
      variationNote = ` · Variação: ${lightningRisk.minCape}–${lightningRisk.maxCape} J/kg`;
    }

    const peakNote = isFreshwater
      ? `<small class="window-peak-note">Trânsito lunar · Pico de alimentação às ${event.hour}${variationNote}</small>`
      : (Number.isFinite(event.level) ? `<small class="window-peak-note">Preamar prevista: ${event.level.toFixed(2).replace('.', ',')} m às ${event.hour}${variationNote}</small>` : '');

    const labelHtml = isInterdicted
      ? `<span class="window-label is-interdicted-label">ALERTA SEVERO · RISCO DE VIDA</span>`
      : (isFreshwater
        ? `<span class="window-label">${i === 0 ? "PRIMEIRA JANELA" : "SEGUNDA JANELA"} SOLUNAR (ÁGUA DOCE)</span>`
        : `<span class="window-label">${i === 0 ? "PRIMEIRA JANELA" : "SEGUNDA JANELA"} SUGERIDA</span>`);

    const dangerAlertBox = dangerAlert;

    const isPro = checkIsPro();
    const windHtml = `<p class="window-wind"><span aria-hidden="true">↗</span> Vento médio <b>${windMean}</b></p>`;

    const sargassumHtml = (isFreshwater || !windowSargassum) ? '' : (isPro
      ? `<p class="window-sargassum"><span aria-hidden="true">🌿</span> Índice de sargaço na janela <b class="sargassum-window-pill is-${windowSargassum.tone}">${windowSargassum.level}</b></p>`
      : `<p class="window-sargassum is-locked"><span aria-hidden="true">🌿</span> Índice de sargaço na janela <button type="button" class="sargassum-window-pill is-pro-locked" data-pro-action="sargaco" title="Recurso exclusivo do Clube PRO">🔒 Ver no PRO</button></p>`);

    const preCaution = (!hasThunder && !isOrange) ? getPreWindowCautionAlert(window, state.weather) : null;
    const preCautionHtml = preCaution ? `
      <div class="window-caution-banner" role="status">
        <span class="window-caution-icon" aria-hidden="true">⚠️</span>
        <div class="window-caution-body">
          <p class="window-caution-text"><b>Atenção ao armar equipamento:</b> ${preCaution.detail}. Cuidado com varas de carbono na areia antes do início da janela.</p>
        </div>
      </div>` : '';

    const cardClass = isInterdicted
      ? 'is-danger-thunderstorm is-interdicted'
      : (hasThunder
        ? 'is-danger-thunderstorm'
        : (isOrange ? 'is-caution-orange' : ''));

    return `<div class="window-card ${cardClass} ${springTide ? 'spring-tide-window' : ''}">${tideBadge}${syncHtml}${lightningHtml}${labelHtml}<strong>${window.startHour} — ${window.endHour}</strong>${peakNote}${dangerAlertBox}${windHtml}${sargassumHtml}${preCautionHtml}<span class="wave-lines" aria-hidden="true">≈≈</span></div>`;
  }).join("");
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

  if (state.isFreshwater || !state.isCoastal) {
    els.summaryTitle.textContent = 'Guia de Pesca em Rios e Represas';
    if (levelBadge) {
      levelBadge.textContent = '📍 ÁGUA DOCE';
      levelBadge.dataset.tone = 'safe';
    }
    els.summaryCards.replaceChildren();
    const card = document.createElement('article');
    card.className = 'summary-item sargassum-card';
    const title = document.createElement('h3');
    title.textContent = 'Livre de Sargaço Marinho';
    const text = document.createElement('p');
    text.textContent = 'Região continental sem incidência de algas oceânicas. A atividade dos peixes é orientada pela pressão atmosférica, temperatura da água e tabela solunar.';
    card.append(title, text);
    els.summaryCards.append(card);
    return;
  }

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

  try {
    const locSlug = (state.location && (state.location.slug || state.location.name)) ? slugifyLocation(state.location.name) : 'costa-geral';
    if (typeof renderSargassumVoting === 'function') {
      renderSargassumVoting(date, locSlug);
    } else if (typeof window !== 'undefined' && typeof window.renderSargassumVoting === 'function') {
      window.renderSargassumVoting(date, locSlug);
    }
  } catch {}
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
  { keys: ['pb', 'cabedelo', 'intermares', 'poco'], spot: { name: 'Intermares (Cabedelo)', admin1: 'Cabedelo, PB', country_code: 'BR', latitude: -7.0319, longitude: -34.8375 } },
  // AL
  { keys: ['al', 'maceio', 'alagoas', 'pajuçara'], spot: { name: 'Maceió (Pajuçara)', admin1: 'Alagoas, AL', country_code: 'BR', latitude: -9.6658, longitude: -35.7350 } },
  { keys: ['al', 'maragogi'], spot: { name: 'Maragogi', admin1: 'Alagoas, AL', country_code: 'BR', latitude: -9.0122, longitude: -35.2225 } },
  // Austrália
  { keys: ['australia', 'austrália', 'au', 'sydney', 'bondi'], spot: { name: 'Sydney (Bondi Beach & Porto)', admin1: 'New South Wales', country_code: 'AU', latitude: -33.8688, longitude: 151.2093 } },
  { keys: ['australia', 'austrália', 'au', 'gold coast', 'surfers paradise'], spot: { name: 'Gold Coast (Surfers Paradise)', admin1: 'Queensland', country_code: 'AU', latitude: -28.0003, longitude: 153.4309 } },
  { keys: ['australia', 'austrália', 'au', 'melbourne'], spot: { name: 'Melbourne (Port Phillip Bay)', admin1: 'Victoria', country_code: 'AU', latitude: -37.8140, longitude: 144.9633 } },
  { keys: ['australia', 'austrália', 'au', 'brisbane', 'moreton'], spot: { name: 'Brisbane (Moreton Bay)', admin1: 'Queensland', country_code: 'AU', latitude: -27.4679, longitude: 153.2500 } },
  { keys: ['australia', 'austrália', 'au', 'perth', 'cottesloe'], spot: { name: 'Perth (Cottesloe Beach)', admin1: 'Western Australia', country_code: 'AU', latitude: -31.9522, longitude: 115.8614 } },
  { keys: ['australia', 'austrália', 'au', 'cairns', 'barrier reef'], spot: { name: 'Cairns (Grande Barreira)', admin1: 'Queensland', country_code: 'AU', latitude: -16.9186, longitude: 145.7781 } },
  // Portugal
  { keys: ['portugal', 'pt', 'lisboa', 'cascais', 'estoril'], spot: { name: 'Lisboa / Cascais', admin1: 'Lisboa', country_code: 'PT', latitude: 38.6979, longitude: -9.4215 } },
  { keys: ['portugal', 'pt', 'porto', 'matosinhos'], spot: { name: 'Porto / Matosinhos', admin1: 'Porto', country_code: 'PT', latitude: 41.1822, longitude: -8.6939 } },
  { keys: ['portugal', 'pt', 'algarve', 'faro', 'lagos'], spot: { name: 'Algarve (Faro / Lagos)', admin1: 'Algarve', country_code: 'PT', latitude: 37.0194, longitude: -7.9304 } },
  { keys: ['portugal', 'pt', 'peniche', 'supertubos', 'nazare', 'nazaré'], spot: { name: 'Peniche / Nazaré', admin1: 'Leiria', country_code: 'PT', latitude: 39.3558, longitude: -9.3811 } },
  // EUA
  { keys: ['eua', 'usa', 'miami', 'florida', 'flórida'], spot: { name: 'Miami Beach', admin1: 'Florida', country_code: 'US', latitude: 25.7907, longitude: -80.1300 } },
  { keys: ['eua', 'usa', 'san diego', 'california', 'califórnia'], spot: { name: 'San Diego (Pacific Beach)', admin1: 'California', country_code: 'US', latitude: 32.7157, longitude: -117.1611 } },
  // Uruguai / Argentina
  { keys: ['uruguai', 'uruguay', 'punta del este'], spot: { name: 'Punta del Este', admin1: 'Maldonado', country_code: 'UY', latitude: -34.9667, longitude: -54.9500 } },
  { keys: ['argentina', 'mar del plata'], spot: { name: 'Mar del Plata', admin1: 'Buenos Aires', country_code: 'AR', latitude: -38.0055, longitude: -57.5426 } }
];

function normalizeStr(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function getSearchVariants(term) {
  const clean = String(term || '').trim();
  const variants = [];
  if (/^praia\s+de\s+/i.test(clean)) {
    const rest = clean.replace(/^praia\s+de\s+/i, '').trim();
    variants.push(`Praia do ${rest}`);
    variants.push(clean);
    variants.push(rest);
  } else if (/^praia\s+do\s+/i.test(clean)) {
    const rest = clean.replace(/^praia\s+do\s+/i, '').trim();
    variants.push(clean);
    variants.push(`Praia de ${rest}`);
    variants.push(rest);
  } else if (/^praia\s+da\s+/i.test(clean)) {
    const rest = clean.replace(/^praia\s+da\s+/i, '').trim();
    variants.push(clean);
    variants.push(rest);
  } else if (/^praia\s+/i.test(clean)) {
    const rest = clean.replace(/^praia\s+/i, '').trim();
    variants.push(clean);
    variants.push(rest);
  } else {
    variants.push(clean);
    variants.push(`Praia do ${clean}`);
    variants.push(`Praia de ${clean}`);
  }
  return [...new Set(variants.filter(v => v && v.length >= 2))];
}

async function fetchOsmLocations(term) {
  const variants = getSearchVariants(term);
  const results = [];
  const seen = new Set();

  const addResult = (name, admin1, lat, lon, type = '') => {
    const latN = parseFloat(lat);
    const lonN = parseFloat(lon);
    if (!Number.isFinite(latN) || !Number.isFinite(lonN)) return;
    const key = `${name.toLowerCase()}::${(admin1 || '').toLowerCase()}`;
    const isNearby = results.some(r => Math.abs(r.latitude - latN) < 0.03 && Math.abs(r.longitude - lonN) < 0.03);
    if (!seen.has(key) && !isNearby) {
      seen.add(key);
      results.push({
        name,
        admin1: admin1 || 'Brasil',
        country_code: 'BR',
        latitude: latN,
        longitude: lonN,
        isBeach: type === 'beach' || type === 'natural' || type === 'cape'
      });
    }
  };

  // 1. Consulta OpenStreetMap (Nominatim)
  for (const v of variants) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(v)}&format=json&countrycodes=br&limit=6&addressdetails=1`;
      const res = await fetch(url, { headers: { 'Accept-Language': 'pt-BR,pt;q=0.9' } });
      if (res.ok) {
        const data = await res.json();
        const valid = (Array.isArray(data) ? data : []).filter(i => i.class !== 'highway' && i.class !== 'amenity' && i.class !== 'shop');
        valid.sort((a, b) => {
          const aBeach = (a.type === 'beach' || a.class === 'natural' || a.type === 'cape') ? 1 : 0;
          const bBeach = (b.type === 'beach' || b.class === 'natural' || b.type === 'cape') ? 1 : 0;
          return bBeach - aBeach;
        });
        for (const item of valid) {
          const addr = item.address || {};
          const name = addr.beach || item.name || (item.display_name ? item.display_name.split(',')[0].trim() : 'Praia');
          const city = addr.city || addr.town || addr.municipality || addr.village || addr.suburb || '';
          const state = addr.state || '';
          const admin1 = [city, state].filter(Boolean).join(', ') || 'Brasil';
          addResult(name, admin1, item.lat, item.lon, item.type);
        }
      }
    } catch {}
    if (results.some(r => r.isBeach)) break;
  }

  // 2. Fallback / Complemento via Photon OSM
  if (results.length < 2) {
    for (const v of variants) {
      try {
        const pUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(v)}&limit=6`;
        const pRes = await fetch(pUrl);
        if (pRes.ok) {
          const pData = await pRes.json();
          for (const f of (pData.features || [])) {
            const p = f.properties || {};
            if (p.countrycode === 'BR' || p.country === 'Brasil') {
              const name = p.name;
              const city = p.city || p.district || p.town || '';
              const state = p.state || '';
              const admin1 = [city, state].filter(Boolean).join(', ') || 'Brasil';
              const coords = f.geometry?.coordinates || [];
              if (name && coords.length >= 2) {
                addResult(name, admin1, coords[1], coords[0], p.osm_value);
              }
            }
          }
        }
      } catch {}
      if (results.length >= 4) break;
    }
  }

  return results;
}

async function searchLocations(term) {
  els.searchResults.innerHTML = `<p class="location-note search-loading"><span class="mini-spinner" aria-hidden="true"></span>Buscando locais…</p>`;
  const norm = normalizeStr(term);
  const aliasMatches = COASTAL_ALIASES
    .filter(item => item.keys.some(k => norm === k || (norm.length >= 2 && k.includes(norm)) || (k.length >= 3 && norm.includes(k))))
    .map(item => item.spot);

  try {
    // 1. Busca no OpenStreetMap (todas as praias e orlas brasileiras)
    const osmResults = await fetchOsmLocations(term);

    // 2. Se necessário, complementa com Open-Meteo para cidades gerais do interior e capitais internacionais
    let openMeteoResults = [];
    if (osmResults.length < 4) {
      try {
        const data = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(term)}&count=6&language=pt&format=json`);
        const rawResults = data.results || [];
        const brResults = rawResults.filter(r => r.country_code === 'BR');
        const otherResults = rawResults.filter(r => r.country_code !== 'BR');
        for (const r of [...brResults, ...otherResults]) {
          const isCountry = r.feature_code === 'PCLI';
          openMeteoResults.push({
            name: r.name + (isCountry ? ' (Região Continental / Interior)' : ''),
            admin1: [r.admin1, r.country, isCountry ? 'Interior' : null].filter(Boolean).join(', '),
            country_code: r.country_code || 'BR',
            latitude: r.latitude,
            longitude: r.longitude
          });
        }
      } catch {}
    }

    const combined = [...aliasMatches];
    for (const item of [...osmResults, ...openMeteoResults]) {
      if (!combined.some(c => Math.abs(c.latitude - item.latitude) < 0.03 && Math.abs(c.longitude - item.longitude) < 0.03)) {
        combined.push(item);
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

// Clicar no ícone / marca Maré Certa no canto superior direciona para a home do site
const brandHomeLinks = document.querySelectorAll(".topbar .brand, a.brand");
brandHomeLinks.forEach(brand => {
  brand.addEventListener("click", event => {
    event.preventDefault();
    closeLocationPanel();
    document.querySelectorAll("dialog[open]").forEach(d => { try { d.close(); } catch {} });
    const forecastTab = $("#forecastTab");
    if (forecastTab) forecastTab.click();
    if (state.selectedDay !== 0) {
      state.selectedDay = 0;
      renderDays();
      renderSelectedDay();
    }
    if (window.location.hash) {
      try {
        history.pushState(null, "", window.location.pathname + window.location.search);
      } catch {}
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});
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

window.addEventListener('mare-certa:auth-changed', event => {
  const user = event.detail?.user;
  const uid = user?.uid || null;
  state.favorites = loadFavorites(uid);
  renderSpotQuickBar();
});

window.addEventListener('mare-certa:favorites-synced', event => {
  const { uid, favorites } = event.detail || {};
  const activeUid = getActiveUid();
  if (uid && uid === activeUid && Array.isArray(favorites)) {
    state.favorites = favorites;
    try {
      localStorage.setItem(`mare-certa-favorites-${uid}`, JSON.stringify(favorites));
    } catch {}
    renderSpotQuickBar();
  } else if (!uid && !activeUid) {
    state.favorites = Array.isArray(favorites) ? favorites : [];
    renderSpotQuickBar();
  }
});

window.addEventListener('mare-certa:profile-updated', event => {
  const { uid, profile } = event.detail || {};
  const activeUid = getActiveUid();
  if (uid && uid === activeUid && Array.isArray(profile?.favoriteSpots)) {
    state.favorites = profile.favoriteSpots;
    try {
      localStorage.setItem(`mare-certa-favorites-${uid}`, JSON.stringify(profile.favoriteSpots));
    } catch {}
    renderSpotQuickBar();
  }
});

updateLocationLabel(); renderSpotQuickBar(); applyAdaptiveSeo({ location: state.location }); registerWebMcp(); loadForecast();
