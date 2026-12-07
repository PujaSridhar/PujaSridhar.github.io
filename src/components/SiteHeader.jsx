import { useEffect, useState } from 'react';
import { SocialIcons } from './SocialIcons.jsx';
import { useIpWeather } from '../hooks/useIpWeather.js';

// The bar above the terminal: name, clock, weather, and the icon row.
// Shared by the main site and the blog pages so both look the same.
export function SiteHeader({ darkMode, onToggleTheme, onToggleView, terminalMode, highlightToggle, viewTitle }) {
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString());
  const weatherText = useIpWeather();

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <div id="contact-icons-wrapper">
      <div id="contact-icons-container">
        <div id="status-bar" className="flex items-center gap-4 ml-4">
          <span id="site-name">Puja Sridhar</span>
          <div id="clock">{clock}</div>
          <div id="weather-display" className="flex items-center gap-2" title="Your Local Weather">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <path d="M7 17a4 4 0 1 1 0-8 5 5 0 0 1 10 0 4 4 0 1 1 0 8H7z" />
            </svg>
            <span id="weather-text">{weatherText}</span>
          </div>
        </div>

        <SocialIcons
          darkMode={darkMode}
          onToggleTheme={onToggleTheme}
          onToggleView={onToggleView}
          terminalMode={terminalMode}
          highlightToggle={highlightToggle}
          viewTitle={viewTitle}
        />
      </div>
    </div>
  );
}
