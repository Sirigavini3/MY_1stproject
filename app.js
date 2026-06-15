/**
 * AeroTemp Application Core logic and UI bindings.
 */

// Application State
const state = {
    currentWeather: null,
    activeChartTab: 'temp', // 'temp' or 'rain'
    chartInstance: null,
    searchTimeout: null
};

// DOM Cache
const dom = {
    cityInput: document.getElementById('city-input'),
    clearSearch: document.getElementById('clear-search'),
    searchBtn: document.getElementById('search-btn'),
    geoBtn: document.getElementById('geo-btn'),
    suggestionsBox: document.getElementById('suggestions-box'),
    
    locationName: document.getElementById('location-name'),
    currentDate: document.getElementById('current-date'),
    weatherMainIcon: document.getElementById('weather-main-icon'),
    currentTemp: document.getElementById('current-temp'),
    weatherDesc: document.getElementById('weather-description'),
    
    feelsLike: document.getElementById('feels-like-temp'),
    humidity: document.getElementById('humidity-val'),
    windSpeed: document.getElementById('wind-val'),
    uvIndex: document.getElementById('uv-val'),
    precip: document.getElementById('precip-val'),
    pressure: document.getElementById('pressure-val'),
    
    sunrise: document.getElementById('sunrise-time'),
    sunset: document.getElementById('sunset-time'),
    
    clothingSummary: document.getElementById('clothing-summary'),
    clothingItems: document.getElementById('clothing-items-container'),
    activitiesList: document.getElementById('activities-container'),
    
    toggleTemp: document.getElementById('toggle-temp'),
    toggleRain: document.getElementById('toggle-rain'),
    weeklyForecast: document.getElementById('weekly-forecast-container'),
    
    ambientBg: document.getElementById('ambient-bg'),
    particleContainer: document.getElementById('particle-container'),
    toastContainer: document.getElementById('toast-container')
};

// Define clothing list database
const CLOTHING_DATABASE = [
    { id: 'umbrella', name: 'Umbrella', icon: 'fa-solid fa-umbrella', check: (w) => w.precipitation > 0.1 || w.description.toLowerCase().includes('rain') },
    { id: 'heavy-coat', name: 'Heavy Coat', icon: 'fa-solid fa-vest', check: (w) => w.temp < 10 },
    { id: 'jacket', name: 'Light Jacket', icon: 'fa-solid fa-mitten', check: (w) => w.temp >= 10 && w.temp < 18 },
    { id: 'tshirt', name: 'T-Shirt', icon: 'fa-solid fa-tshirt', check: (w) => w.temp >= 18 },
    { id: 'sunglasses', name: 'Sunglasses', icon: 'fa-solid fa-glasses', check: (w) => w.uvIndex >= 3 && !w.description.toLowerCase().includes('rain') && !w.description.toLowerCase().includes('snow') },
    { id: 'boots', name: 'Rain Boots', icon: 'fa-solid fa-shoe-prints', check: (w) => w.precipitation > 0.5 || w.description.toLowerCase().includes('rain') },
    { id: 'hat-gloves', name: 'Gloves & Beanie', icon: 'fa-solid fa-hat-cowboy', check: (w) => w.temp < 5 },
    { id: 'shorts', name: 'Shorts', icon: 'fa-solid fa-socks', check: (w) => w.temp >= 22 }
];

// Define activity list details
const ACTIVITIES_DATABASE = [
    {
        name: 'Running',
        icon: 'fa-solid fa-person-running',
        calculate: (w) => {
            if (w.temp < 0 || w.temp > 35 || w.precipitation > 1.0) {
                return { rating: 'poor', desc: 'Too cold, too hot, or heavy rain. Prefer treadmill.' };
            }
            if (w.temp >= 10 && w.temp <= 22 && w.precipitation === 0 && w.windSpeed < 18) {
                return { rating: 'excellent', desc: 'Perfect mild temperature, clear pathways, and low wind.' };
            }
            if ((w.temp >= 22 && w.temp <= 30) || (w.temp >= 5 && w.temp < 10) || w.windSpeed >= 18) {
                return { rating: 'good', desc: 'Decent running conditions. Stay hydrated or wear extra layers.' };
            }
            return { rating: 'fair', desc: 'Suboptimal. Light drizzle or moderate winds, keep it short.' };
        }
    },
    {
        name: 'Hiking',
        icon: 'fa-solid fa-mountain',
        calculate: (w) => {
            if (w.precipitation > 0.5 || w.temp < 2 || w.windSpeed > 35) {
                return { rating: 'poor', desc: 'High risk of slippery trails, mud slides, or strong winds.' };
            }
            if (w.temp >= 12 && w.temp <= 25 && w.precipitation === 0 && w.uvIndex < 8) {
                return { rating: 'excellent', desc: 'Sunny and dry with great visibility. Perfect day for trails.' };
            }
            if (w.temp >= 25 && w.temp <= 32 && w.uvIndex >= 8) {
                return { rating: 'good', desc: 'Good weather but high heat and UV index. Pack sunscreen.' };
            }
            return { rating: 'fair', desc: 'Overcast or slightly damp trails. Proceed with caution.' };
        }
    },
    {
        name: 'Cycling',
        icon: 'fa-solid fa-bicycle',
        calculate: (w) => {
            if (w.precipitation > 0.2 || w.windSpeed > 30 || w.temp < 5) {
                return { rating: 'poor', desc: 'Hazardous. High headwind resistance or wet tires sliding.' };
            }
            if (w.temp >= 15 && w.temp <= 26 && w.windSpeed < 15 && w.precipitation === 0) {
                return { rating: 'excellent', desc: 'Smooth, dry air. Excellent visibility for long distance road rides.' };
            }
            if (w.windSpeed >= 15 && w.windSpeed <= 25) {
                return { rating: 'good', desc: 'Good ride, expect moderate wind resistance on returning legs.' };
            }
            return { rating: 'fair', desc: 'Cool weather or slightly damp roads. Maintain caution.' };
        }
    },
    {
        name: 'Stargazing',
        icon: 'fa-solid fa-star',
        calculate: (w) => {
            const isOvercast = w.description.toLowerCase().includes('cloud') || w.description.toLowerCase().includes('overcast');
            const isRainy = w.precipitation > 0;
            if (isRainy || isOvercast) {
                return { rating: 'poor', desc: 'Heavy cloud cover blocks out starlight entirely.' };
            }
            const isPartlyCloudy = w.description.toLowerCase().includes('mainly') || w.description.toLowerCase().includes('partly');
            if (isPartlyCloudy) {
                return { rating: 'fair', desc: 'Some clouds drifting. You might catch glimpses of planets.' };
            }
            return { rating: 'excellent', desc: 'Crystal clear night sky. Perfect conditions for celestial observations.' };
        }
    },
    {
        name: 'Photography',
        icon: 'fa-solid fa-camera',
        calculate: (w) => {
            if (w.precipitation > 1.5) {
                return { rating: 'poor', desc: 'Downpours put camera gear at risk. Keep it indoors.' };
            }
            if (w.description.toLowerCase().includes('fog') || w.description.toLowerCase().includes('mist')) {
                return { rating: 'good', desc: 'Moody, ethereal atmospheric fog is incredible for landscape work.' };
            }
            if (w.description.toLowerCase().includes('partly') || w.description.toLowerCase().includes('mainly')) {
                return { rating: 'excellent', desc: 'Dramatic scattered cloud highlights are gorgeous during Golden Hour.' };
            }
            if (w.temp > 30 && w.uvIndex > 8) {
                return { rating: 'fair', desc: 'Harsh midday sun leads to overexposure. Shoot during sunrise/sunset.' };
            }
            return { rating: 'good', desc: 'Standard lighting conditions. Recommended for street photography.' };
        }
    }
];

// Start App
document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

function initApp() {
    // Event Listeners
    dom.cityInput.addEventListener('input', handleSearchInput);
    dom.cityInput.addEventListener('keydown', handleSearchEnter);
    dom.clearSearch.addEventListener('click', clearSearchBox);
    dom.searchBtn.addEventListener('click', executeSearch);
    dom.geoBtn.addEventListener('click', triggerGeolocation);
    
    dom.toggleTemp.addEventListener('click', () => setChartTab('temp'));
    dom.toggleRain.addEventListener('click', () => setChartTab('rain'));

    // Click outside suggestions clears suggestions
    document.addEventListener('click', (e) => {
        if (!dom.searchBtn.contains(e.target) && !dom.cityInput.contains(e.target) && !dom.suggestionsBox.contains(e.target)) {
            dom.suggestionsBox.classList.add('hidden');
        }
    });

    // Default Load: New York
    loadWeather(40.7128, -74.0060, 'New York');
}

/**
 * Handle input in search field (with debounce)
 */
function handleSearchInput(e) {
    const query = e.target.value;
    
    if (query.length > 0) {
        dom.clearSearch.classList.remove('hidden');
    } else {
        dom.clearSearch.classList.add('hidden');
        dom.suggestionsBox.classList.add('hidden');
        return;
    }

    clearTimeout(state.searchTimeout);
    state.searchTimeout = setTimeout(async () => {
        const results = await WeatherService.searchLocation(query);
        renderSuggestions(results);
    }, 300);
}

function handleSearchEnter(e) {
    if (e.key === 'Enter') {
        executeSearch();
    }
}

function clearSearchBox() {
    dom.cityInput.value = '';
    dom.clearSearch.classList.add('hidden');
    dom.suggestionsBox.classList.add('hidden');
    dom.cityInput.focus();
}

/**
 * Perform search on click of Search Button
 */
async function executeSearch() {
    const query = dom.cityInput.value.trim();
    if (!query) return;

    dom.suggestionsBox.classList.add('hidden');
    const results = await WeatherService.searchLocation(query);
    
    if (results && results.length > 0) {
        const first = results[0];
        const dispName = first.country ? `${first.name}, ${first.country}` : first.name;
        loadWeather(first.latitude, first.longitude, dispName);
    } else {
        showToast('City not found. Try another search or click locate button.');
    }
}

/**
 * Render geocoding lookup autocomplete results
 */
function renderSuggestions(results) {
    if (!results || results.length === 0) {
        dom.suggestionsBox.classList.add('hidden');
        return;
    }

    dom.suggestionsBox.innerHTML = '';
    results.forEach(loc => {
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        
        const countryText = loc.admin1 ? `${loc.admin1}, ${loc.country || ''}` : loc.country || '';
        item.innerHTML = `
            <span class="suggestion-city">${loc.name}</span>
            <span class="suggestion-country">${countryText}</span>
        `;

        item.addEventListener('click', () => {
            const dispName = loc.country ? `${loc.name}, ${loc.country}` : loc.name;
            loadWeather(loc.latitude, loc.longitude, dispName);
            dom.cityInput.value = loc.name;
            dom.suggestionsBox.classList.add('hidden');
        });

        dom.suggestionsBox.appendChild(item);
    });

    dom.suggestionsBox.classList.remove('hidden');
}

/**
 * Get user location from browser geolocation
 */
function triggerGeolocation() {
    if (!navigator.geolocation) {
        showToast('Geolocation is not supported by your browser.');
        return;
    }

    dom.geoBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    
    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            
            // Try to reverse geocode name or use coordinates as name
            let name = `My Location`;
            try {
                // Fetch reverse geocoding from openstreetmap or open-meteo if possible.
                // Since Open-Meteo geocoder is search-only, we can show coordinates or perform a tiny reverse geocode.
                const revRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10`);
                if (revRes.ok) {
                    const revData = await revRes.json();
                    name = revData.address.city || revData.address.town || revData.address.state || 'Local Station';
                }
            } catch (err) {
                console.warn('Reverse geocode failed, coordinates will label dashboard.', err);
            }
            
            loadWeather(lat, lon, name);
            dom.geoBtn.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i>';
        },
        (error) => {
            console.error('Geolocation failed', error);
            showToast('Unable to retrieve location. Defaulting to New York.');
            loadWeather(40.7128, -74.0060, 'New York');
            dom.geoBtn.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i>';
        },
        { timeout: 10000 }
    );
}

/**
 * Request weather data and trigger UI updates
 */
async function loadWeather(lat, lon, cityName) {
    const weatherData = await WeatherService.fetchWeather(lat, lon, cityName);
    state.currentWeather = weatherData;
    
    updateDashboardUI(weatherData);
    setAmbientTheme(weatherData.theme);
}

/**
 * Update all DOM items with the weather data payload
 */
function updateDashboardUI(w) {
    // Header location details
    dom.locationName.textContent = w.cityName;
    
    const today = new Date();
    dom.currentDate.textContent = today.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });

    // Primary weather info
    dom.currentTemp.textContent = `${w.temp}°`;
    dom.weatherDesc.textContent = w.description;
    
    // Reset icon and animate it
    dom.weatherMainIcon.className = `animated-icon ${w.iconClass}`;

    // Metrics panel
    dom.feelsLike.textContent = `${w.feelsLike}°C`;
    dom.humidity.textContent = `${w.humidity}%`;
    dom.windSpeed.textContent = `${w.windSpeed} km/h`;
    dom.uvIndex.textContent = w.uvIndex;
    dom.precip.textContent = `${w.precipitation} mm`;
    dom.pressure.textContent = `${w.pressure} hPa`;

    // Astro sunrise/sunset
    dom.sunrise.textContent = w.sunrise;
    dom.sunset.textContent = w.sunset;

    // Render Clothing Recommendations
    renderClothingRecommendations(w);

    // Render Activities scores
    renderActivitiesScores(w);

    // Render Hourly chart
    renderChart(w);

    // Render 7-day forecast cards
    renderForecastGrid(w.daily);
}

/**
 * Compute and render clothing advice list
 */
function renderClothingRecommendations(w) {
    dom.clothingItems.innerHTML = '';
    
    let activeItemsCount = 0;
    let textSummaryList = [];

    CLOTHING_DATABASE.forEach(item => {
        const isRecommended = item.check(w);
        const card = document.createElement('div');
        card.className = `clothing-item ${isRecommended ? 'recommended' : ''}`;
        
        card.innerHTML = `
            <i class="${item.icon}"></i>
            <span>${item.name}</span>
        `;
        
        if (isRecommended) {
            activeItemsCount++;
            textSummaryList.push(item.name.toLowerCase());
        }

        dom.clothingItems.appendChild(card);
    });

    // Compute written summary
    let summaryText = 'It feels comfortable outside. Normal daytime wear is sufficient.';
    if (w.temp < 5) {
        summaryText = 'Extremely freezing temperatures. Wear layers, a heavy jacket, thermal wear, and winter accessories.';
    } else if (w.temp < 12) {
        summaryText = 'Chilly weather conditions. A warm winter coat or thick jacket is highly recommended.';
    } else if (w.precipitation > 0.5) {
        summaryText = 'Active rainfall detected. Make sure to bring an umbrella and wear waterproof shoes or boots.';
    } else if (w.temp >= 25 && w.uvIndex >= 6) {
        summaryText = 'Warm and very sunny conditions. Wear sun block, light clothing, sunglasses, and stay in shade.';
    } else if (w.temp >= 20) {
        summaryText = 'Comfortably warm weather. Perfect for light tees, shorts, or sports apparel.';
    } else if (textSummaryList.length > 0) {
        summaryText = `Suboptimal conditions. Recommended wear: ${textSummaryList.join(', ')}.`;
    }

    dom.clothingSummary.textContent = summaryText;
}

/**
 * Compute and render activity checklist cards
 */
function renderActivitiesScores(w) {
    dom.activitiesList.innerHTML = '';

    ACTIVITIES_DATABASE.forEach(act => {
        const score = act.calculate(w);
        
        const item = document.createElement('div');
        item.className = 'activity-item';
        
        item.innerHTML = `
            <div class="activity-info">
                <div class="activity-icon"><i class="${act.icon}"></i></div>
                <div class="activity-name">
                    <span>${act.name}</span>
                    <span class="activity-desc">${score.desc}</span>
                </div>
            </div>
            <span class="activity-rating rating-${score.rating}">${score.rating}</span>
        `;

        dom.activitiesList.appendChild(item);
    });
}

/**
 * Render 7-day forecast cards
 */
function renderForecastGrid(days) {
    dom.weeklyForecast.innerHTML = '';
    
    days.forEach(day => {
        const card = document.createElement('div');
        card.className = 'forecast-day-card';
        
        card.innerHTML = `
            <div class="forecast-day-name">${day.dayName}</div>
            <div class="forecast-day-date">${day.dateFormatted}</div>
            <div class="forecast-day-icon"><i class="${day.iconClass}"></i></div>
            <div class="forecast-day-desc">${day.description}</div>
            <div class="forecast-temps">
                <span class="forecast-temp-max">${day.tempMax}°</span>
                <span class="forecast-temp-min">${day.tempMin}°</span>
            </div>
        `;

        dom.weeklyForecast.appendChild(card);
    });
}

/**
 * Toggle between temperature and precipitation hourly charts
 */
function setChartTab(tab) {
    if (state.activeChartTab === tab) return;
    state.activeChartTab = tab;

    if (tab === 'temp') {
        dom.toggleTemp.classList.add('active');
        dom.toggleRain.classList.remove('active');
    } else {
        dom.toggleTemp.classList.remove('active');
        dom.toggleRain.classList.add('active');
    }

    if (state.currentWeather) {
        renderChart(state.currentWeather);
    }
}

/**
 * Render line chart using Chart.js
 */
function renderChart(w) {
    if (state.chartInstance) {
        state.chartInstance.destroy();
    }

    const ctx = document.getElementById('hourly-forecast-chart').getContext('2d');
    const hourlyData = w.hourly;
    
    const labels = hourlyData.map(h => h.timeLabel);
    
    let datasetLabel = '';
    let datasetData = [];
    let borderColor = '';
    let bgColor = '';
    let valueSuffix = '';

    if (state.activeChartTab === 'temp') {
        datasetLabel = 'Temperature (°C)';
        datasetData = hourlyData.map(h => h.temp);
        borderColor = '#ffb703';
        valueSuffix = '°C';
        
        // Gradient fill
        const gradient = ctx.createLinearGradient(0, 0, 0, 250);
        gradient.addColorStop(0, 'rgba(255, 183, 3, 0.4)');
        gradient.addColorStop(1, 'rgba(255, 183, 3, 0.0)');
        bgColor = gradient;
    } else {
        datasetLabel = 'Rain Probability (%)';
        datasetData = hourlyData.map(h => h.rainChance);
        borderColor = '#48cae4';
        valueSuffix = '%';

        // Gradient fill
        const gradient = ctx.createLinearGradient(0, 0, 0, 250);
        gradient.addColorStop(0, 'rgba(72, 202, 228, 0.4)');
        gradient.addColorStop(1, 'rgba(72, 202, 228, 0.0)');
        bgColor = gradient;
    }

    state.chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: datasetLabel,
                data: datasetData,
                borderColor: borderColor,
                backgroundColor: bgColor,
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointRadius: 2,
                pointHoverRadius: 6,
                pointBackgroundColor: borderColor,
                pointBorderColor: '#ffffff',
                pointBorderWidth: 1.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    titleFont: { family: 'Outfit', size: 13, weight: '600' },
                    bodyFont: { family: 'Outfit', size: 14 },
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderWidth: 1,
                    displayColors: false,
                    padding: 12,
                    callbacks: {
                        label: function(context) {
                            return ` ${context.parsed.y}${valueSuffix}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)',
                        lineWidth: 1
                    },
                    ticks: {
                        color: '#94a3b8',
                        font: { family: 'Outfit', size: 11 },
                        maxTicksLimit: 12
                    }
                },
                y: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)',
                        lineWidth: 1
                    },
                    ticks: {
                        color: '#94a3b8',
                        font: { family: 'Outfit', size: 11 },
                        callback: function(value) {
                            return value + valueSuffix;
                        }
                    }
                }
            }
        }
    });
}

/**
 * Dynamically adjust background theme class and particles.
 */
function setAmbientTheme(themeCode) {
    // Clear current background styles
    dom.ambientBg.className = 'ambient-bg';
    dom.ambientBg.classList.add(themeCode);

    // Clear previous weather elements
    dom.particleContainer.innerHTML = '';

    // Create weather animations
    if (themeCode === 'rainy' || themeCode === 'stormy') {
        createRainParticles();
    } else if (themeCode === 'snowy') {
        createSnowParticles();
    } else if (themeCode === 'clear-day') {
        createSunRayEffect();
    } else if (themeCode === 'cloudy') {
        createCloudDrifters();
    }
}

function createRainParticles() {
    const particleCount = 45;
    for (let i = 0; i < particleCount; i++) {
        const drop = document.createElement('div');
        drop.className = 'rain-particle';
        drop.style.left = `${Math.random() * 100}vw`;
        drop.style.animationDelay = `${Math.random() * 1.5}s`;
        drop.style.animationDuration = `${0.8 + Math.random() * 0.6}s`;
        dom.particleContainer.appendChild(drop);
    }
}

function createSnowParticles() {
    const particleCount = 35;
    for (let i = 0; i < particleCount; i++) {
        const flake = document.createElement('div');
        flake.className = 'snow-particle';
        flake.style.left = `${Math.random() * 100}vw`;
        flake.style.width = flake.style.height = `${2 + Math.random() * 4}px`;
        flake.style.animationDelay = `${Math.random() * 4}s`;
        flake.style.animationDuration = `${3 + Math.random() * 3}s`;
        flake.style.opacity = `${0.3 + Math.random() * 0.7}`;
        dom.particleContainer.appendChild(flake);
    }
}

function createSunRayEffect() {
    const ray = document.createElement('div');
    ray.className = 'sun-ray-effect';
    dom.particleContainer.appendChild(ray);
}

function createCloudDrifters() {
    const cloudCount = 3;
    for (let i = 0; i < cloudCount; i++) {
        const cloud = document.createElement('div');
        cloud.className = 'cloud-particle';
        
        const size = 200 + Math.random() * 150;
        cloud.style.width = `${size}px`;
        cloud.style.height = `${size * 0.6}px`;
        
        cloud.style.top = `${10 + Math.random() * 40}vh`;
        cloud.style.animationDelay = `${i * -12}s`;
        cloud.style.animationDuration = `${30 + Math.random() * 25}s`;
        
        dom.particleContainer.appendChild(cloud);
    }
}

/**
 * Toast notifications helper
 */
function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast toast-error';
    toast.innerHTML = `
        <i class="fa-solid fa-triangle-exclamation"></i>
        <span>${message}</span>
    `;
    
    dom.toastContainer.appendChild(toast);
    
    // Auto-remove after 4.5 seconds
    setTimeout(() => {
        toast.style.animation = 'slideInToast 0.3s reverse ease-in forwards';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 4500);
}
