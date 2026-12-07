import { useEffect, useState } from 'react';

// Remember the reading for a while in this tab, so moving between the site and
// the blog doesn't flash "--°F" or look the weather up again on every page.
const CACHE_KEY = 'cogsworth-weather';
const CACHE_MS = 30 * 60 * 1000;

function readCachedWeather() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
    if (cached && Date.now() - cached.at < CACHE_MS && typeof cached.text === 'string') {
      return cached.text;
    }
  } catch {
    // sessionStorage can be unavailable (private mode, blocked storage).
  }
  return null;
}

function cacheWeather(text) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ text, at: Date.now() }));
  } catch {
    // Ignore: the cache is only a nicety.
  }
}

export function useIpWeather() {
  const [weatherText, setWeatherText] = useState(() => readCachedWeather() || '--°F');

  useEffect(() => {
    if (readCachedWeather()) {
      return undefined;
    }

    let cancelled = false;

    const loadWeather = async () => {
      const apis = ['https://ipapi.co/json/', 'https://ip-api.com/json/?fields=lat,lon', 'https://ipwho.is/'];

      let latitude = null;
      let longitude = null;

      for (const api of apis) {
        try {
          const res = await fetch(api);
          if (!res.ok) {
            continue;
          }

          const data = await res.json();
          const lat = Number(data.latitude ?? data.lat);
          const lon = Number(data.longitude ?? data.lon);

          if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
            latitude = lat;
            longitude = lon;
            break;
          }
        } catch {
          continue;
        }
      }

      if (latitude === null || longitude === null) {
        if (!cancelled) {
          setWeatherText('N/A');
        }
        return;
      }

      try {
        const weatherRes = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m&temperature_unit=fahrenheit`
        );

        if (!weatherRes.ok) {
          throw new Error('Weather fetch failed');
        }

        const weatherData = await weatherRes.json();
        const temperature = weatherData?.current?.temperature_2m;

        if (typeof temperature !== 'number') {
          throw new Error('No temperature');
        }

        if (!cancelled) {
          const text = `${Math.round(temperature)}°F`;
          cacheWeather(text);
          setWeatherText(text);
        }
      } catch {
        if (!cancelled) {
          setWeatherText('N/A');
        }
      }
    };

    void loadWeather();

    return () => {
      cancelled = true;
    };
  }, []);

  return weatherText;
}
