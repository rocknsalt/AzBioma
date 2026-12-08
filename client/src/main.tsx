import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { IS_DEMO } from './demo/demoMode';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';
import './index.css';
import App from './App.tsx';

// AG Grid v33+ requires modules to be registered explicitly, otherwise grids
// render blank. Register the full community feature set once, app-wide.
ModuleRegistry.registerModules([AllCommunityModule]);

// The static demo uses hash routing so deep links work on any static host without server-side rewrite rules.
const Router = IS_DEMO ? HashRouter : BrowserRouter;
if (IS_DEMO) document.title = 'AzBioma — interactive demo';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>
);
