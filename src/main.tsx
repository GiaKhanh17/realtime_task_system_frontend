import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { AppStateProvider } from './state/store';
import { TabSyncProvider } from './state/TabSyncProvider';
import './styles/global.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppStateProvider>
        <TabSyncProvider>
          <App />
        </TabSyncProvider>
      </AppStateProvider>
    </BrowserRouter>
  </React.StrictMode>
);

