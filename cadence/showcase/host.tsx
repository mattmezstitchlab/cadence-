import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.css';
import { ShowcaseExperience } from '../src/Landing';

export function ReportHeight() {
  useEffect(() => {
    const send = () => {
      const height = Math.ceil(document.documentElement.scrollHeight);
      parent.postMessage({ type: 'accord-height', height }, window.location.origin);
    };
    send();
    const observer = new ResizeObserver(send);
    observer.observe(document.body);
    window.addEventListener('resize', send);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', send);
    };
  }, []);
  return null;
}

createRoot(document.getElementById('accord-root')!).render(
  <StrictMode>
    <ReportHeight />
    <ShowcaseExperience />
  </StrictMode>,
);
