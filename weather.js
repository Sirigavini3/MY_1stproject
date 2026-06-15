/**
 * AeroTemp Weather & Geocoding Service
 * Interface to Open-Meteo API with offline fallbacks.
 */

const WeatherService = {
    // Open-Meteo Geocoding Endpoint (No API Key Required)
    GEO_URL: 'https://geocoding-api.open-meteo.com/v1/search',
    
    // Open-Meteo Forecast Endpoint
    FORECAST_URL: 'https://api.open-meteo.com/v1/forecast',

    /**
     * Search coordinates and details for a city name.
     * @param {string} query City name to search
     * @returns {Promise<Array>} List of locations found
     */
    async searchLocation(query) {
        if (!query || query.trim().length < 2) return [];
        try {
            const url = `${this.GEO_URL}?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
            const response = await fetch(url);
            if (!response.ok) throw new Error('Geocoding service error');
            const data = await response.json();
            return data.results || [];
        } catch (error) {
            console.warn('Geocoding failed, using local mock suggestions.', error);
            // Dynamic mock filter for offline/rate limit support
            return this.getMockLocations(query);
        }
    },

    /**
     * Fetch weather data for specific coordinates.
     * @param {number} lat Latitude
     * @param {number} lon Longitude
     * @param {string} name City Name (for reference)
     * @returns {Promise<Object>} Weather payload
     */
    async fetchWeather(lat, lon, name = 'Selected Location') {
        try {
            const params = [
                `latitude=${lat}`,
                `longitude=${lon}`,
                'current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,pressure_msl,wind_speed_10m',
                'hourly=temperature_2m,precipitation_probability',
                'daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max',
                'timezone=auto'
            ].join('&');

            const url = `${this.FORECAST_URL}?${params}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error('Forecast service error');
            
            const data = await response.json();
            return this.parseWeatherData(data, name);
        } catch (error) {
            console.error('Weather fetch failed, falling back to mock data.', error);
            return this.getMockWeatherData(name, lat, lon);
        }
    },

    /**
     * Parse the raw API response into a structured dashboard schema.
     */
    parseWeatherData(data, cityName) {
        const current = data.current;
        const daily = data.daily;
        const hourly = data.hourly;

        // Current time index (for matching hourly data to current time)
        const now = new Date();
        const currentHour = now.getHours();

        // Map weather code
        const weatherMeta = this.getWeatherMeta(current.weather_code, 1); // default to daytime for current

        // Gather 7 days
        const days = [];
        for (let i = 0; i < daily.time.length; i++) {
            const dateStr = daily.time[i];
            const dateObj = new Date(dateStr);
            const wmo = daily.weather_code[i];
            const meta = this.getWeatherMeta(wmo, 1);
            
            days.push({
                date: dateStr,
                dayName: dateObj.toLocaleDateString('en-US', { weekday: 'short' }),
                dateFormatted: dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                tempMax: Math.round(daily.temperature_2m_max[i]),
                tempMin: Math.round(daily.temperature_2m_min[i]),
                weatherCode: wmo,
                description: meta.desc,
                iconClass: meta.iconClass
            });
        }

        // Gather hourly forecast (next 24 hours)
        const hourlyList = [];
        const startIndex = currentHour; // Align with current hour
        for (let i = 0; i < 24; i++) {
            const index = startIndex + i;
            if (index >= hourly.time.length) break;

            const timeStr = hourly.time[index];
            const timeObj = new Date(timeStr);
            const hourLabel = timeObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

            hourlyList.push({
                timeLabel: hourLabel,
                temp: Math.round(hourly.temperature_2m[index]),
                rainChance: hourly.precipitation_probability ? hourly.precipitation_probability[index] : 0
            });
        }

        return {
            cityName: cityName,
            lat: data.latitude,
            lon: data.longitude,
            temp: Math.round(current.temperature_2m),
            feelsLike: Math.round(current.apparent_temperature),
            humidity: current.relative_humidity_2m,
            windSpeed: current.wind_speed_10m,
            pressure: Math.round(current.pressure_msl),
            precipitation: current.precipitation,
            uvIndex: daily.uv_index_max ? Math.round(daily.uv_index_max[0]) : 0,
            sunrise: daily.sunrise ? this.formatSunTime(daily.sunrise[0]) : '--:--',
            sunset: daily.sunset ? this.formatSunTime(daily.sunset[0]) : '--:--',
            weatherCode: current.weather_code,
            description: weatherMeta.desc,
            iconClass: weatherMeta.iconClass,
            theme: weatherMeta.theme,
            hourly: hourlyList,
            daily: days
        };
    },

    /**
     * Parse sunrise/sunset dates to readable time string (e.g. "06:14 AM")
     */
    formatSunTime(dateTimeStr) {
        try {
            const date = new Date(dateTimeStr);
            return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        } catch {
            return '--:--';
        }
    },

    /**
     * Map WMO Weather Codes to FontAwesome icons, descriptions, and ambient themes.
     * https://open-meteo.com/en/docs
     */
    getWeatherMeta(code, isDay = 1) {
        const map = {
            0: { desc: 'Clear sky', theme: isDay ? 'clear-day' : 'clear-night', iconClass: isDay ? 'fa-solid fa-sun' : 'fa-solid fa-moon' },
            1: { desc: 'Mainly clear', theme: isDay ? 'clear-day' : 'clear-night', iconClass: isDay ? 'fa-solid fa-cloud-sun' : 'fa-solid fa-cloud-moon' },
            2: { desc: 'Partly cloudy', theme: 'cloudy', iconClass: isDay ? 'fa-solid fa-cloud-sun' : 'fa-solid fa-cloud-moon' },
            3: { desc: 'Overcast', theme: 'cloudy', iconClass: 'fa-solid fa-cloud' },
            45: { desc: 'Foggy', theme: 'misty', iconClass: 'fa-solid fa-smog' },
            48: { desc: 'Depositing rime fog', theme: 'misty', iconClass: 'fa-solid fa-smog' },
            51: { desc: 'Light drizzle', theme: 'rainy', iconClass: 'fa-solid fa-cloud-rain' },
            53: { desc: 'Moderate drizzle', theme: 'rainy', iconClass: 'fa-solid fa-cloud-rain' },
            55: { desc: 'Dense drizzle', theme: 'rainy', iconClass: 'fa-solid fa-cloud-showers-heavy' },
            56: { desc: 'Light freezing drizzle', theme: 'snowy', iconClass: 'fa-solid fa-cloud-meatball' },
            57: { desc: 'Dense freezing drizzle', theme: 'snowy', iconClass: 'fa-solid fa-cloud-meatball' },
            61: { desc: 'Slight rain', theme: 'rainy', iconClass: 'fa-solid fa-cloud-rain' },
            63: { desc: 'Moderate rain', theme: 'rainy', iconClass: 'fa-solid fa-cloud-rain' },
            65: { desc: 'Heavy rain', theme: 'rainy', iconClass: 'fa-solid fa-cloud-showers-heavy' },
            66: { desc: 'Light freezing rain', theme: 'snowy', iconClass: 'fa-solid fa-cloud-meatball' },
            67: { desc: 'Heavy freezing rain', theme: 'snowy', iconClass: 'fa-solid fa-cloud-meatball' },
            71: { desc: 'Slight snow fall', theme: 'snowy', iconClass: 'fa-solid fa-snowflake' },
            73: { desc: 'Moderate snow fall', theme: 'snowy', iconClass: 'fa-solid fa-snowflake' },
            75: { desc: 'Heavy snow fall', theme: 'snowy', iconClass: 'fa-solid fa-snowflake' },
            77: { desc: 'Snow grains', theme: 'snowy', iconClass: 'fa-solid fa-snowflake' },
            80: { desc: 'Slight rain showers', theme: 'rainy', iconClass: 'fa-solid fa-cloud-showers-water' },
            81: { desc: 'Moderate rain showers', theme: 'rainy', iconClass: 'fa-solid fa-cloud-showers-water' },
            82: { desc: 'Violent rain showers', theme: 'rainy', iconClass: 'fa-solid fa-cloud-showers-heavy' },
            85: { desc: 'Slight snow showers', theme: 'snowy', iconClass: 'fa-solid fa-snowflake' },
            86: { desc: 'Heavy snow showers', theme: 'snowy', iconClass: 'fa-solid fa-snowflake' },
            95: { desc: 'Thunderstorm', theme: 'stormy', iconClass: 'fa-solid fa-cloud-bolt' },
            96: { desc: 'Thunderstorm with slight hail', theme: 'stormy', iconClass: 'fa-solid fa-cloud-bolt' },
            99: { desc: 'Thunderstorm with heavy hail', theme: 'stormy', iconClass: 'fa-solid fa-cloud-bolt' }
        };

        return map[code] || { desc: 'Unknown weather', theme: 'clear-day', iconClass: 'fa-solid fa-circle-question' };
    },

    /**
     * Offline/Rate-limit Geocoding Fallbacks
     */
    getMockLocations(query) {
        const matches = [];
        const mocks = [
            { name: 'London', latitude: 51.5074, longitude: -0.1278, country: 'United Kingdom' },
            { name: 'New York', latitude: 40.7128, longitude: -74.0060, country: 'United States' },
            { name: 'Tokyo', latitude: 35.6762, longitude: 139.6503, country: 'Japan' },
            { name: 'Paris', latitude: 48.8566, longitude: 2.3522, country: 'France' },
            { name: 'Sydney', latitude: -33.8688, longitude: 151.2093, country: 'Australia' },
            { name: 'Cairo', latitude: 30.0444, longitude: 31.2357, country: 'Egypt' },
            { name: 'Mumbai', latitude: 19.0760, longitude: 72.8777, country: 'India' },
            { name: 'Reykjavik', latitude: 64.1466, longitude: -21.9426, country: 'Iceland' },
            { name: 'Singapore', latitude: 1.3521, longitude: 103.8198, country: 'Singapore' }
        ];

        const lowerQuery = query.toLowerCase();
        for (const item of mocks) {
            if (item.name.toLowerCase().includes(lowerQuery)) {
                matches.push({
                    name: item.name,
                    latitude: item.latitude,
                    longitude: item.longitude,
                    country: item.country
                });
            }
        }
        return matches;
    },

    /**
     * Offline Mock Weather Data Generator
     */
    getMockWeatherData(cityName, lat, lon) {
        // Deterministic temperatures based on latitude
        const absLat = Math.abs(lat);
        let baseTemp = 25; // tropical default
        let isSnowy = false;
        let isRainy = false;
        let isHot = false;
        let isMisty = false;

        if (absLat > 60) {
            baseTemp = -5; // polar/arctic
            isSnowy = true;
        } else if (absLat > 45) {
            baseTemp = 8; // cold temperate
            isMisty = Math.random() > 0.5;
        } else if (absLat > 30) {
            baseTemp = 17; // warm temperate
            isRainy = Math.random() > 0.4;
        } else if (absLat < 15) {
            baseTemp = 32; // equatorial
            isHot = true;
        }

        // Build current temp
        const temp = baseTemp + Math.round((Math.random() - 0.5) * 8);
        const feelsLike = temp + (isHot ? 3 : -2);
        
        // Select condition
        let code = 0;
        if (isSnowy) code = 73; // moderate snow
        else if (isRainy) code = 63; // moderate rain
        else if (isMisty) code = 45; // foggy
        else {
            const rand = Math.random();
            if (rand > 0.7) code = 2; // partly cloudy
            else if (rand > 0.5) code = 1; // mainly clear
            else code = 0; // clear
        }

        const weatherMeta = this.getWeatherMeta(code, 1);

        // Daily list
        const days = [];
        const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const today = new Date();

        for (let i = 0; i < 7; i++) {
            const date = new Date(today);
            date.setDate(today.getDate() + i);
            
            // Random weather code similar to main code
            let dCode = code;
            if (Math.random() > 0.6) {
                dCode = [0, 1, 2, 3, 61, 80][Math.floor(Math.random() * 6)];
            }
            const dMeta = this.getWeatherMeta(dCode, 1);

            days.push({
                date: date.toISOString().split('T')[0],
                dayName: i === 0 ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' }),
                dateFormatted: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                tempMax: temp + 4 + Math.round((Math.random() - 0.5) * 4),
                tempMin: temp - 5 + Math.round((Math.random() - 0.5) * 4),
                weatherCode: dCode,
                description: dMeta.desc,
                iconClass: dMeta.iconClass
            });
        }

        // Hourly list
        const hourlyList = [];
        const startHour = today.getHours();
        for (let i = 0; i < 24; i++) {
            const hourObj = new Date();
            hourObj.setHours(startHour + i);
            const label = hourObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
            
            // Diurnal temperature cycle approximation
            const hour = hourObj.getHours();
            const tempOffset = Math.sin((hour - 6) / 24 * 2 * Math.PI) * 4;

            hourlyList.push({
                timeLabel: label,
                temp: Math.round(temp + tempOffset),
                rainChance: isRainy ? Math.round(50 + Math.random() * 50) : Math.round(Math.random() * 20)
            });
        }

        return {
            cityName: cityName,
            lat: lat,
            lon: lon,
            temp: temp,
            feelsLike: feelsLike,
            humidity: isRainy ? 85 : isHot ? 45 : 60,
            windSpeed: Math.round(10 + Math.random() * 25),
            pressure: 1013 + Math.round((Math.random() - 0.5) * 12),
            precipitation: isRainy ? 2.5 : 0,
            uvIndex: isHot ? 10 : isSnowy ? 1 : 5,
            sunrise: '06:12 AM',
            sunset: '08:24 PM',
            weatherCode: code,
            description: weatherMeta.desc,
            iconClass: weatherMeta.iconClass,
            theme: weatherMeta.theme,
            hourly: hourlyList,
            daily: days
        };
    }
};
