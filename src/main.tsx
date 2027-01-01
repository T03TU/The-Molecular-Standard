import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { applyTheme, getStoredTheme } from './lib/theme';
import { applyFontPreference, getStoredFontPreference } from './lib/fonts';
import './index.css';

applyTheme(getStoredTheme());
applyFontPreference(getStoredFontPreference());

createRoot(document.getElementById('root')!).render(<App />);
