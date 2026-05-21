import React from 'react';
import { createRoot } from 'react-dom/client';
import Toolbar from './Toolbar';
// We import the CSS inline to inject it directly into the Shadow DOM
import css from '../styles/globals.css?inline';
import { useStore } from '../store/useStore';

// Initialize state syncing with chrome.storage.local
useStore.getState().initSync();

function mountToolbar() {
  if (document.getElementById('lumina-extension-root')) return;

  const host = document.createElement('div');
  host.id = 'lumina-extension-root';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  
  // Inject Tailwind CSS into Shadow DOM
  const style = document.createElement('style');
  style.textContent = css;
  shadow.appendChild(style);

  const rootElement = document.createElement('div');
  shadow.appendChild(rootElement);

  const root = createRoot(rootElement);
  
  // Wrapper to conditionally render the Toolbar only when recording
  const App = () => {
    const isRecording = useStore(state => state.isRecording);
    if (!isRecording) return null;
    return <Toolbar />;
  };

  root.render(<App />);
}

// Mount immediately. The Toolbar component checks `isRecording` internally.
mountToolbar();

// Handle messages for screenshots
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_PAGE_DIMENSIONS') {
    sendResponse({
      width: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      height: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
      viewportHeight: window.innerHeight,
      viewportWidth: window.innerWidth,
      devicePixelRatio: window.devicePixelRatio
    });
  }

  if (request.type === 'SCROLL_TO') {
    window.scrollTo(0, request.y);
    // Give some time for fixed elements to settle if needed
    setTimeout(() => sendResponse({ success: true }), 100);
    return true;
  }
});
