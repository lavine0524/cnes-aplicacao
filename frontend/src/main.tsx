import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App';
import { ApplicationAuthProvider } from './auth/AuthProvider';
import './styles/global.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ApplicationAuthProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ApplicationAuthProvider>
  </React.StrictMode>,
);
