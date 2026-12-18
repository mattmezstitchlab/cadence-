import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.css';
import { ShowcaseExperience } from '../src/Landing';

export function ReportHeight() {
  useEffect(() => {
    const root = document.getElementById('accord-root');
    if (!root) return;
    let previous = 0;
    const send = () => {
      const height = Math.ceil(root.getBoundingClientRect().height);
      if (height <= 0 || height === previous) return;
      previous = height;
      parent.postMessage({ type: 'accord-height', height }, window.location.origin);
    };
    send();
    const observer = new ResizeObserver(send);
    observer.observe(root);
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
