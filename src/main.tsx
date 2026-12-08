import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import {
  THEME_STORAGE_KEY,
  VALID_THEMES,
  getThemeMode,
  type AppTheme,
} from './state/useAppState.ts';

try {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  const valid: AppTheme =
    saved && (VALID_THEMES as readonly string[]).includes(saved) ? (saved as AppTheme) : 'light';
  document.documentElement.dataset.theme = valid;
  document.documentElement.dataset.themeMode = getThemeMode(valid);
} catch {
  document.documentElement.dataset.theme = 'light';
  document.documentElement.dataset.themeMode = 'light';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
