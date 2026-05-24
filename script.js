const STORAGE_KEY = "weather-tabs-state";

const DEFAULT_CITIES = [
  { id: createId(), name: "Vinh Long", latitude: 10.254, longitude: 105.9722, selected: true },
  { id: createId(), name: "Ho Chi Minh", latitude: 10.8231, longitude: 106.6297, selected: true },
  { id: createId(), name: "Long An", latitude: 10.6956, longitude: 106.2431, selected: true },
];

const weatherCodeMap = new Map([
  [0, ["Clear sky", "sun"]],
  [1, ["Mainly clear", "sun"]],
  [2, ["Partly cloudy", "cloud"]],
  [3, ["Overcast", "cloud"]],
  [45, ["Fog", "cloud"]],
  [48, ["Rime fog", "cloud"]],
  [51, ["Light drizzle", "rain"]],
  [53, ["Drizzle", "rain"]],
  [55, ["Heavy drizzle", "rain"]],
  [61, ["Light rain", "rain"]],
  [63, ["Rain", "rain"]],
  [65, ["Heavy rain", "rain"]],
  [80, ["Rain showers", "rain"]],
  [81, ["Rain showers", "rain"]],
  [82, ["Heavy showers", "rain"]],
  [95, ["Thunderstorm", "storm"]],
  [96, ["Storm with hail", "storm"]],
  [99, ["Storm with hail", "storm"]],
]);

const state = loadState();
const weatherCache = new Map();

const tabStrip = document.querySelector("#tabStrip");
const activePanel = document.querySelector("#activePanel");
const weatherGrid = document.querySelector("#weatherGrid");
const selectedCount = document.querySelector("#selectedCount");
const addForm = document.querySelector("#addForm");
const editForm = document.querySelector("#editForm");
const editName = document.querySelector("#editName");
const cityInput = document.querySelector("#cityInput");
const deleteButton = document.querySelector("#deleteButton");
const refreshButton = document.querySelector("#refreshButton");
const cardTemplate = document.querySelector("#weatherCardTemplate");

render();
fetchSelectedWeather();

addForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = cityInput.value.trim();
  if (!name) return;

  setStatus(`Finding ${name}...`);
  const city = await geocodeCity(name);
  state.cities.push({ ...city, id: createId(), selected: true });
  state.activeId = state.cities.at(-1).id;
  cityInput.value = "";
  saveState();
  render();
  fetchSelectedWeather();
});

editForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const city = getActiveCity();
  const nextName = editName.value.trim();
  if (!city || !nextName) return;

  setStatus(`Updating ${nextName}...`);
  const nextCity = await geocodeCity(nextName);
  Object.assign(city, nextCity);
  weatherCache.delete(city.id);
  saveState();
  render();
  fetchSelectedWeather();
});

deleteButton.addEventListener("click", () => {
  const city = getActiveCity();
  if (!city) return;

  const cityIndex = state.cities.findIndex((item) => item.id === city.id);
  state.cities.splice(cityIndex, 1);
  weatherCache.delete(city.id);
  state.activeId = state.cities[cityIndex]?.id || state.cities[cityIndex - 1]?.id || null;
  saveState();
  render();
  fetchSelectedWeather();
});

refreshButton.addEventListener("click", () => {
  weatherCache.clear();
  fetchSelectedWeather();
});

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.cities?.length) return saved;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }

  return {
    activeId: DEFAULT_CITIES[0].id,
    cities: DEFAULT_CITIES,
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function render() {
  if (!state.cities.length) {
    state.cities = DEFAULT_CITIES.map((city) => ({ ...city, id: createId() }));
    state.activeId = state.cities[0].id;
  }

  if (!state.cities.some((city) => city.id === state.activeId)) {
    state.activeId = state.cities[0].id;
  }

  renderTabs();
  renderActivePanel();
  renderSelectedCards();
  saveState();
}

function renderTabs() {
  tabStrip.replaceChildren();

  state.cities.forEach((city) => {
    const button = document.createElement("button");
    button.className = "city-tab";
    button.type = "button";
    button.role = "tab";
    button.setAttribute("aria-selected", String(city.id === state.activeId));

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = city.selected;
    checkbox.ariaLabel = `Select ${city.name}`;
    checkbox.addEventListener("click", (event) => {
      event.stopPropagation();
      city.selected = checkbox.checked;
      saveState();
      renderSelectedCards();
      fetchSelectedWeather();
    });

    const text = document.createElement("span");
    text.textContent = city.name;

    button.append(checkbox, text);
    button.addEventListener("click", () => {
      state.activeId = city.id;
      saveState();
      renderTabs();
      renderActivePanel();
    });

    tabStrip.append(button);
  });
}

function renderActivePanel() {
  const city = getActiveCity();
  editName.value = city?.name || "";

  if (!city) {
    activePanel.innerHTML = '<p class="status">Add a city to start checking weather.</p>';
    return;
  }

  const weather = weatherCache.get(city.id);
  if (!weather) {
    activePanel.innerHTML = `<p class="status">Loading weather for ${city.name}...</p>`;
    return;
  }

  if (weather.error) {
    activePanel.innerHTML = `<p class="status">${weather.error}</p>`;
    return;
  }

  activePanel.innerHTML = `
    <div class="hero-weather">
      <div>
        <h2>${escapeHtml(city.name)}</h2>
        <p class="condition-text">${weather.condition}</p>
        <div class="hero-temp">${formatTemp(weather.temperature)}</div>
      </div>
      <svg class="hero-icon"><use href="#icon-${weather.icon}"></use></svg>
    </div>
  `;
}

function renderSelectedCards() {
  const selected = state.cities.filter((city) => city.selected);
  selectedCount.textContent = `${selected.length} selected`;
  weatherGrid.replaceChildren();

  if (!selected.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Select at least one city tab to compare weather.";
    weatherGrid.append(empty);
    return;
  }

  selected.forEach((city) => {
    const weather = weatherCache.get(city.id);
    if (!weather) {
      weatherGrid.append(createLoadingCard(city.name));
      return;
    }

    if (weather.error) {
      weatherGrid.append(createErrorCard(city.name, weather.error));
      return;
    }

    const card = cardTemplate.content.firstElementChild.cloneNode(true);
    card.querySelector("h3").textContent = city.name;
    card.querySelector(".condition").textContent = weather.condition;
    card.querySelector(".weather-icon use").setAttribute("href", `#icon-${weather.icon}`);
    card.querySelector(".temperature").textContent = formatTemp(weather.temperature);
    card.querySelector('[data-metric="feels"]').textContent = formatTemp(weather.apparentTemperature);
    card.querySelector('[data-metric="humidity"]').textContent = `${weather.humidity}%`;
    card.querySelector('[data-metric="wind"]').textContent = `${Math.round(weather.wind)} km/h`;
    card.querySelector('[data-metric="rain"]').textContent = `${weather.rainProbability}%`;
    weatherGrid.append(card);
  });
}

function createLoadingCard(name) {
  const card = document.createElement("article");
  card.className = "weather-card";
  card.innerHTML = `<h3>${escapeHtml(name)}</h3><p class="condition">Loading weather...</p>`;
  return card;
}

function createErrorCard(name, error) {
  const card = document.createElement("article");
  card.className = "weather-card";
  card.innerHTML = `<h3>${escapeHtml(name)}</h3><p class="condition">${escapeHtml(error)}</p>`;
  return card;
}

async function fetchSelectedWeather() {
  const active = getActiveCity();
  const selected = state.cities.filter((city) => city.selected);
  const citiesToFetch = active
    ? [...new Map([active, ...selected].map((city) => [city.id, city])).values()]
    : selected;
  renderActivePanel();
  renderSelectedCards();

  await Promise.all(
    citiesToFetch.map(async (city) => {
      if (weatherCache.has(city.id)) return;
      weatherCache.set(city.id, await fetchWeather(city));
      renderActivePanel();
      renderSelectedCards();
    }),
  );
}

async function fetchWeather(city) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
    hourly: "precipitation_probability",
    timezone: "auto",
  });

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Weather request failed");
    const data = await response.json();
    const current = data.current;
    const [condition, icon] = weatherCodeMap.get(current.weather_code) || ["Mixed weather", "wind"];
    const hour = new Date(current.time).getHours();
    const rainProbability = data.hourly?.precipitation_probability?.[hour] ?? 0;

    return {
      condition,
      icon,
      temperature: current.temperature_2m,
      apparentTemperature: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      wind: current.wind_speed_10m,
      rainProbability,
    };
  } catch {
    return { error: "Weather is unavailable right now." };
  }
}

async function geocodeCity(name) {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({
    name,
    count: "1",
    language: "en",
    format: "json",
  });

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Search failed");
    const data = await response.json();
    const result = data.results?.[0];
    if (!result) throw new Error("No city found");

    return {
      name: result.admin1 ? `${result.name}, ${result.admin1}` : result.name,
      latitude: result.latitude,
      longitude: result.longitude,
      selected: true,
    };
  } catch {
    return approximateCity(name);
  }
}

function approximateCity(name) {
  return {
    name,
    latitude: 10.8231,
    longitude: 106.6297,
    selected: true,
  };
}

function getActiveCity() {
  return state.cities.find((city) => city.id === state.activeId);
}

function createId() {
  return `city-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function setStatus(message) {
  activePanel.innerHTML = `<p class="status">${escapeHtml(message)}</p>`;
}

function formatTemp(value) {
  return `${Math.round(value)}\u00b0`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[char];
  });
}
