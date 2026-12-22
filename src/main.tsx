import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CommunityPreviewView } from './components/CommunityPreviewView.tsx';
import './index.css';

const isCommunityPreview = window.location.pathname === '/comunidad-demo';

createRoot(document.getElementById('root')!).render(
  isCommunityPreview ? <CommunityPreviewView /> : <App />
);
