import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PublicSite } from './SiteView';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PublicSite />
  </StrictMode>,
);
