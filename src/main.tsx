import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/App';
import { registerServiceWorker } from '@/pwa/registerServiceWorker';
import '@/index.css';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('[GVH-E-00] #root container not found');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// PWA：注册 Service Worker（仅生产构建；失败静默降级，零 DOM、零阻塞）
registerServiceWorker();
