import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@mdi/font/css/materialdesignicons.css';
import './styles.css';
import { App } from './App';
import { AuthGate } from './auth/AuthGate';
import { startDisplay } from './lib/display';
import { registerServiceWorker } from './lib/pwa';

// Layout and size before the first render, so the app never draws at the wrong size.
startDisplay();
registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthGate>
        <App />
      </AuthGate>
    </BrowserRouter>
  </StrictMode>,
);
