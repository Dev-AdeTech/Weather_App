/**
 * script.js  —  Weather App
 *
 * APIs used (both free, no API key required):
 *   Geocoding : https://geocoding-api.open-meteo.com
 *   Weather   : https://api.open-meteo.com
 *
 * Core functions (required by assignment spec):
 *   getCoordinates(city)                → geocodes a city name to lat/lon
 *   getWeather(lat, lon)                → fetches current + 5-day forecast
 *   displayCurrentWeather(data, name, country) → renders hero + stats
 *   displayForecast(daily)              → renders 5-day forecast rows
 *   getWeatherDescription(code)         → maps WMO code → label + emoji + animClass
 *   showError(message)                  → shows a red error banner
 *   handleSearch()                      → main search orchestrator
 *
 * Bonus features implemented:
 *   ✔ Geolocation  — auto-detect user location on page load
 *   ✔ Unit toggle  — °C / °F switch without re-fetching
 *   ✔ Search history — last 5 cities stored in localStorage
 *   ✔ Animated icon — CSS animation class applied per weather type
 */

'use strict';

// ============================================================
// CONSTANTS
// ============================================================

/** Day-of-week names used in the forecast section. */
const DAY_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday',
  'Thursday', 'Friday', 'Saturday'
];

/**
 * WMO weather interpretation codes as specified in the assignment.
 * Each entry maps to: label (description), emoji (icon), and
 * animClass (CSS animation class applied to the hero icon).
 *
 * Codes and descriptions match the assignment table exactly.
 * Source: https://open-meteo.com/en/docs#weathervariables
 */
const WMO_CODES = {
  // Clear
  0:  { label: 'Clear Sky',    emoji: '☀',  animClass: 'anim-sunny'  },

  // Partly cloudy (codes 1, 2, 3 share the same description per spec)
  1:  { label: 'Partly Cloudy', emoji: '⛅', animClass: 'anim-cloudy' },
  2:  { label: 'Partly Cloudy', emoji: '⛅', animClass: 'anim-cloudy' },
  3:  { label: 'Partly Cloudy', emoji: '⛅', animClass: 'anim-cloudy' },

  // Fog (codes 45, 48)
  45: { label: 'Foggy',        emoji: '🌫', animClass: 'anim-fog'    },
  48: { label: 'Foggy',        emoji: '🌫', animClass: 'anim-fog'    },

  // Drizzle (codes 51, 53, 55)
  51: { label: 'Drizzle',      emoji: '🌦', animClass: 'anim-rain'   },
  53: { label: 'Drizzle',      emoji: '🌦', animClass: 'anim-rain'   },
  55: { label: 'Drizzle',      emoji: '🌦', animClass: 'anim-rain'   },

  // Rain (codes 61, 63, 65)
  61: { label: 'Rain',         emoji: '🌧', animClass: 'anim-rain'   },
  63: { label: 'Rain',         emoji: '🌧', animClass: 'anim-rain'   },
  65: { label: 'Rain',         emoji: '🌧', animClass: 'anim-rain'   },

  // Snow (codes 71, 73, 75)
  71: { label: 'Snow',         emoji: '❄',  animClass: 'anim-snow'   },
  73: { label: 'Snow',         emoji: '❄',  animClass: 'anim-snow'   },
  75: { label: 'Snow',         emoji: '❄',  animClass: 'anim-snow'   },

  // Rain showers (codes 80, 81, 82)
  80: { label: 'Rain Showers', emoji: '🌦', animClass: 'anim-rain'   },
  81: { label: 'Rain Showers', emoji: '🌦', animClass: 'anim-rain'   },
  82: { label: 'Rain Showers', emoji: '🌦', animClass: 'anim-rain'   },

  // Thunderstorm (code 95)
  95: { label: 'Thunderstorm', emoji: '⛈', animClass: 'anim-storm'  },
};

// ============================================================
// MODULE STATE
// ============================================================

/**
 * Holds the raw °C weather data after a successful fetch so the
 * unit-toggle can re-render without hitting the network again.
 * @type {{ weatherData: Object|null, cityName: string, country: string }}
 */
const state = {
  weatherData: null,   // last successful Open-Meteo response
  cityName:    '',     // display city name from geocoding
  country:     '',     // country string from geocoding
  unit:        'C',    // current display unit: 'C' or 'F'
};

// ============================================================
// UTILITY HELPERS
// ============================================================

/**
 * Converts Celsius to Fahrenheit.
 * @param {number} c - Temperature in °C
 * @returns {number} Temperature in °F (rounded)
 */
function toF(c) { return Math.round(c * 9 / 5 + 32); }

/**
 * Returns the display string for a temperature value, respecting
 * the current unit setting stored in state.unit.
 * @param {number} celsius - Raw temperature in °C from the API
 * @returns {string} e.g. "32°C" or "90°F"
 */
function formatTemp(celsius) {
  if (state.unit === 'F') return `${toF(celsius)}°F`;
  return `${Math.round(celsius)}°C`;
}

/**
 * Returns a human-readable UV risk label from a numeric UV index.
 * @param {number} uv - UV index value (0–11+)
 * @returns {string}  - Risk label: Low / Moderate / High / Very High / Extreme
 */
function getUVLabel(uv) {
  if (uv <= 2)  return 'Low';
  if (uv <= 5)  return 'Moderate';
  if (uv <= 7)  return 'High';
  if (uv <= 10) return 'Very High';
  return 'Extreme';
}

/**
 * Shows a CSS spinner inside the weather content area while
 * an API request is in progress.
 */
function showLoading() {
  document.getElementById('weatherContent').innerHTML = `
    <div class="loading-state">
      <div class="spinner"></div>
      <span>Fetching weather…</span>
    </div>`;
}

// ============================================================
// CORE FUNCTION 1 — getCoordinates
// ============================================================

/**
 * Geocodes a city name to latitude/longitude using the free
 * Open-Meteo geocoding API (no API key required).
 *
 * @param   {string} city - City name entered by the user
 * @returns {Promise<{ latitude: number, longitude: number, name: string, country: string }>}
 * @throws  {Error} if the city is not found or the request fails
 */
async function getCoordinates(city) {
  const url = 'https://geocoding-api.open-meteo.com/v1/search'
    + `?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;

  const response = await fetch(url);

  // Guard against HTTP-level errors (e.g. 429, 500)
  if (!response.ok) {
    throw new Error(`Geocoding request failed (HTTP ${response.status})`);
  }

  const data = await response.json();

  // Guard: city name not recognised by the geocoding service
  if (!data.results || data.results.length === 0) {
    throw new Error(`City "${city}" not found. Check the spelling and try again.`);
  }

  // Destructure only the fields the app needs
  const { latitude, longitude, name, country } = data.results[0];
  return { latitude, longitude, name, country };
}

// ============================================================
// CORE FUNCTION 2 — getWeather
// ============================================================

/**
 * Fetches current weather conditions and a daily forecast from
 * the free Open-Meteo forecast API (no API key required).
 *
 * Fields requested:
 *   current → temperature_2m, relative_humidity_2m,
 *             apparent_temperature, weather_code, wind_speed_10m
 *   daily   → weather_code, temperature_2m_max, temperature_2m_min,
 *             uv_index_max   (6 days so index 0–4 covers today + 4 more)
 *
 * @param   {number} lat - Latitude from getCoordinates()
 * @param   {number} lon - Longitude from getCoordinates()
 * @returns {Promise<Object>} Raw Open-Meteo JSON response
 * @throws  {Error} if the network request fails
 */
async function getWeather(lat, lon) {
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${lat}&longitude=${lon}`
    + '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,uv_index_max'
    + '&timezone=auto&forecast_days=6';

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Weather request failed (HTTP ${response.status})`);
  }

  return response.json();
}

// ============================================================
// CORE FUNCTION 3 — getWeatherDescription
// ============================================================

/**
 * Converts a WMO weather interpretation code into a plain-English
 * label, an emoji icon, and a CSS animation class name.
 *
 * Returns a safe fallback so the UI never breaks on an unrecognised code.
 *
 * WMO codes and descriptions match the assignment specification table.
 *
 * @param   {number} code - WMO weather code from the API response
 * @returns {{ label: string, emoji: string, animClass: string }}
 */
function getWeatherDescription(code) {
  return WMO_CODES[code] || { label: 'Unknown', emoji: '🌡', animClass: 'anim-cloudy' };
}

// ============================================================
// CORE FUNCTION 4 — displayCurrentWeather
// ============================================================

/**
 * Renders the hero section and the three-column stats row into
 * #weatherContent, then scaffolds the #forecastRows container
 * that displayForecast() will populate.
 *
 * Also attaches the unit-toggle button event listener each time
 * it re-renders (because innerHTML replaces the old button).
 *
 * @param {Object} data     - Full Open-Meteo response from getWeather()
 * @param {string} cityName - Display city name from getCoordinates()
 * @param {string} country  - Country string from getCoordinates()
 */
function displayCurrentWeather(data, cityName, country) {
  const cur = data.current;

  // Pull raw °C values — formatTemp() handles unit conversion at render time
  const tempC      = cur.temperature_2m;
  const feelsC     = cur.apparent_temperature;
  const humidity   = cur.relative_humidity_2m;          // integer %
  const windSpeed  = Math.round(cur.wind_speed_10m);    // km/h
  const uvMax      = Math.round(data.daily.uv_index_max[0]); // today's UV

  // Resolve description, emoji and animation class from the WMO code
  const { label, emoji, animClass } = getWeatherDescription(cur.weather_code);

  // Determine the toggle button label (show the OTHER unit)
  const toggleLabel = state.unit === 'C' ? '°F' : '°C';

  document.getElementById('weatherContent').innerHTML = `
    <!-- Hero: animated icon, city, temperature, description -->
    <div class="hero">
      <button class="unit-toggle" id="unitToggle" aria-label="Switch temperature unit">
        ${toggleLabel}
      </button>
      <div class="hero-icon ${animClass}" role="img" aria-label="${label}">${emoji}</div>
      <div class="hero-city">${cityName}, ${country}</div>
      <div class="hero-temp" id="heroTemp">${formatTemp(tempC)}</div>
      <div class="hero-desc">${label} &nbsp;·&nbsp; Feels like ${formatTemp(feelsC)}</div>
    </div>

    <!-- Stats row: three equal columns -->
    <div class="stats-row">
      <div class="stat-cell">
        <span class="stat-label">Humidity</span>
        <span class="stat-value">${humidity}%</span>
      </div>
      <div class="stat-cell">
        <span class="stat-label">Wind</span>
        <span class="stat-value">${windSpeed} km/h</span>
      </div>
      <div class="stat-cell">
        <span class="stat-label">UV Index</span>
        <span class="stat-value">${getUVLabel(uvMax)}</span>
      </div>
    </div>

    <!-- Forecast container — populated by displayForecast() -->
    <div class="forecast-section">
      <div class="forecast-heading">5-DAY FORECAST</div>
      <div id="forecastRows"></div>
    </div>`;

  // Re-attach the unit toggle listener (button was just created via innerHTML)
  document.getElementById('unitToggle').addEventListener('click', handleUnitToggle);
}

// ============================================================
// CORE FUNCTION 5 — displayForecast
// ============================================================

/**
 * Renders five forecast rows (today + next 4 days) into the
 * #forecastRows element created by displayCurrentWeather().
 *
 * Each row shows: day label | weather emoji | high temp | low temp.
 * Temperatures are formatted using the current state.unit setting.
 *
 * @param {Object} daily - The `daily` object from the Open-Meteo response.
 *   Uses: daily.time[], daily.weather_code[],
 *         daily.temperature_2m_max[], daily.temperature_2m_min[]
 */
function displayForecast(daily) {
  const container = document.getElementById('forecastRows');
  if (!container) return; // safety guard if called before DOM is ready

  let rowsHTML = '';

  // Iterate indices 0–4 (today through day 4)
  for (let i = 0; i < 5; i++) {
    // Index 0 = "Today"; others show the day-of-week name
    const dayLabel = i === 0
      ? 'Today'
      : DAY_NAMES[new Date(daily.time[i]).getDay()];

    const { emoji } = getWeatherDescription(daily.weather_code[i]);
    const highC     = daily.temperature_2m_max[i];
    const lowC      = daily.temperature_2m_min[i];

    // Use formatTemp() so rows respect the current °C / °F setting
    const highDisplay = state.unit === 'F'
      ? `${toF(highC)}°`
      : `${Math.round(highC)}°`;
    const lowDisplay  = state.unit === 'F'
      ? `${toF(lowC)}°`
      : `${Math.round(lowC)}°`;

    rowsHTML += `
      <div class="forecast-row">
        <span class="forecast-day">${dayLabel}</span>
        <span class="forecast-icon" role="img">${emoji}</span>
        <span class="forecast-temps">
          <div class="forecast-high">${highDisplay}</div>
          <div class="forecast-low">${lowDisplay}</div>
        </span>
      </div>`;
  }

  container.innerHTML = rowsHTML;
}

// ============================================================
// CORE FUNCTION 6 — showError
// ============================================================

/**
 * Replaces the weather content area with a red error banner.
 * Called whenever getCoordinates() or getWeather() throws an Error.
 *
 * @param {string} message - Human-readable description of the problem
 */
function showError(message) {
  document.getElementById('weatherContent').innerHTML = `
    <div class="error-state">
      <span class="error-icon">⚠️</span>
      <span>${message}</span>
    </div>`;
}

// ============================================================
// CORE FUNCTION 7 — handleSearch
// ============================================================

/**
 * Main entry point triggered by the search form submission.
 *
 * Pipeline:
 *   1. Read + validate the city name from #cityInput
 *   2. Show a loading spinner
 *   3. getCoordinates(city)          → lat, lon, name, country
 *   4. getWeather(lat, lon)          → raw weather JSON
 *   5. Save data to state            (for unit-toggle re-renders)
 *   6. displayCurrentWeather(...)    → hero + stats
 *   7. displayForecast(daily)        → 5-day rows
 *   8. saveToHistory(city)           → update localStorage chips
 *   Any thrown Error → showError(message)
 */
async function handleSearch() {
  // Step 1 — read and validate input
  const cityInput = document.getElementById('cityInput');
  const city = cityInput.value.trim();

  if (!city) {
    showError('Please enter a city name to search.');
    return;
  }

  // Step 2 — show loading spinner while fetching
  showLoading();

  try {
    // Step 3 — geocode the city name to coordinates
    const { latitude, longitude, name, country } = await getCoordinates(city);

    // Step 4 — fetch current weather + 5-day forecast
    const weatherData = await getWeather(latitude, longitude);

    // Step 5 — save to module state for unit-toggle re-renders
    state.weatherData = weatherData;
    state.cityName    = name;
    state.country     = country;

    // Step 6 — render hero card + stats row
    displayCurrentWeather(weatherData, name, country);

    // Step 7 — render forecast rows (depends on #forecastRows from step 6)
    displayForecast(weatherData.daily);

    // Step 8 — save city to localStorage history
    saveToHistory(name);

  } catch (error) {
    // Covers network failures, city-not-found, and HTTP errors
    showError(error.message);
  }
}

// ============================================================
// BONUS FEATURE 1 — GEOLOCATION
// ============================================================

/**
 * Attempts to detect the user's location via the browser's
 * built-in navigator.geolocation API.
 *
 * On success: reverse-geocodes the coordinates to a city name
 * using the Open-Meteo geocoding reverse-search endpoint, then
 * populates #cityInput and triggers a full weather fetch.
 *
 * On failure (permission denied, unavailable): silently falls
 * back to the default city (Lagos).
 */
function tryGeolocation() {
  // Guard: browser doesn't support the Geolocation API
  if (!navigator.geolocation) {
    loadDefaultCity();
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const { latitude, longitude } = position.coords;

      try {
        // Reverse-geocode: find the nearest city to the device's coordinates
        const url = 'https://geocoding-api.open-meteo.com/v1/search'
          + `?name=&latitude=${latitude}&longitude=${longitude}&count=1&language=en&format=json`;

        // Open-Meteo doesn't have a dedicated reverse-geocode endpoint,
        // so we use a free fallback: the BigDataCloud reverse-geocoding API
        const rev = await fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
        );
        const place = await rev.json();

        // Use city > locality > principalSubdivision as fallback chain
        const cityName = place.city || place.locality || place.principalSubdivision || 'Lagos';

        // Populate the search input so the user can see what was detected
        document.getElementById('cityInput').value = cityName;

        // Trigger a full search for the detected city name
        await handleSearch();

      } catch {
        // Reverse-geocoding failed: fall back to default city
        loadDefaultCity();
      }
    },
    () => {
      // User denied permission or geolocation timed out: use default
      loadDefaultCity();
    },
    { timeout: 8000 }
  );
}

/**
 * Loads weather for the default city (Lagos) when geolocation
 * is unavailable or the user declines the permission prompt.
 */
function loadDefaultCity() {
  document.getElementById('cityInput').value = 'Lagos';
  handleSearch();
}

// ============================================================
// BONUS FEATURE 2 — UNIT TOGGLE (°C / °F)
// ============================================================

/**
 * Toggles the temperature unit between Celsius and Fahrenheit
 * and re-renders the weather display without re-fetching data.
 * The raw °C data is preserved in state.weatherData.
 *
 * Called when the user clicks the toggle button in the hero section.
 */
function handleUnitToggle() {
  // Flip the unit in state
  state.unit = state.unit === 'C' ? 'F' : 'C';

  // Re-render both sections using the cached data
  if (state.weatherData) {
    displayCurrentWeather(state.weatherData, state.cityName, state.country);
    displayForecast(state.weatherData.daily);
  }
}

// ============================================================
// BONUS FEATURE 3 — SEARCH HISTORY (localStorage)
// ============================================================

/** localStorage key used to persist the search history array. */
const HISTORY_KEY = 'weatherApp_history';

/** Maximum number of cities kept in the history list. */
const HISTORY_MAX = 5;

/**
 * Saves a city name to the localStorage history (max 5 entries).
 * Duplicate entries are moved to the front rather than duplicated.
 * After saving, refreshes the visible history chip buttons.
 *
 * @param {string} cityName - The city name to persist
 */
function saveToHistory(cityName) {
  let history = loadHistory();

  // Remove any existing entry for this city (case-insensitive)
  history = history.filter(c => c.toLowerCase() !== cityName.toLowerCase());

  // Add new entry at the front
  history.unshift(cityName);

  // Trim to max length
  if (history.length > HISTORY_MAX) {
    history = history.slice(0, HISTORY_MAX);
  }

  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistoryChips(history);
}

/**
 * Reads the stored history array from localStorage.
 * Returns an empty array if nothing is stored or JSON is malformed.
 *
 * @returns {string[]} Array of city name strings
 */
function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Renders quick-access chip buttons from the history array into
 * the #historyBar element. Clicking a chip searches that city.
 *
 * @param {string[]} history - Array of city name strings to display
 */
function renderHistoryChips(history) {
  const bar = document.getElementById('historyBar');
  if (!bar) return;

  if (history.length === 0) {
    bar.innerHTML = '';
    return;
  }

  bar.innerHTML = history
    .map(city => `<button class="history-chip" data-city="${city}">${city}</button>`)
    .join('');

  // Attach click listeners to each chip
  bar.querySelectorAll('.history-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('cityInput').value = btn.dataset.city;
      handleSearch();
    });
  });
}

// ============================================================
// EVENT LISTENERS  &  INITIAL LOAD
// ============================================================

// Attach handleSearch to the form so both Enter key and the
// Search button click trigger the same function.
document.getElementById('searchForm').addEventListener('submit', function (event) {
  event.preventDefault(); // prevent browser page reload
  handleSearch();
});

// Render any previously stored history chips on page load
renderHistoryChips(loadHistory());

// On page load: try geolocation first, fall back to Lagos
tryGeolocation();
