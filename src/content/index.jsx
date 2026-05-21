import React from 'react';
import { createRoot } from 'react-dom/client';
import Toolbar from './Toolbar';
import css from '../styles/globals.css?inline';
import { useStore } from '../store/useStore';

// Prevent multiple initializations
if (!window.__VIVID_CONTENT_SCRIPT_INITIALIZED__) {
  window.__VIVID_CONTENT_SCRIPT_INITIALIZED__ = true;
  
  // Initialize state syncing
  useStore.getState().initSync();

  // Mount Toolbar
  mountToolbar();

  // Setup Message Listeners
  setupListeners();
}

function mountToolbar() {
  if (document.getElementById('vivid-extension-root')) return;

  const host = document.createElement('div');
  host.id = 'vivid-extension-root';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  
  const style = document.createElement('style');
  style.textContent = css;
  shadow.appendChild(style);

  const rootElement = document.createElement('div');
  shadow.appendChild(rootElement);

  const root = createRoot(rootElement);
  
  const App = () => {
    const isRecording = useStore(state => state.isRecording);
    if (!isRecording) return null;
    return <Toolbar />;
  };

  root.render(<App />);
}

function setupListeners() {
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
      setTimeout(() => sendResponse({ success: true }), 100);
      return true;
    }

    if (request.type === 'SHOW_OVERLAY') {
      let overlay = document.getElementById('vivid-capture-overlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'vivid-capture-overlay';
        overlay.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(15, 17, 21, 0.7); backdrop-blur: 4px; display: flex; align-items: center; justify-content: center; z-index: 2147483647; font-family: sans-serif; pointer-events: none; transition: opacity 0.3s ease;';
        overlay.innerHTML = `
          <div style="background: #1e293b; padding: 32px; border-radius: 24px; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); width: 320px; text-align: center;">
            <div style="margin-bottom: 20px; position: relative; width: 64px; height: 64px; margin-left: auto; margin-right: auto;">
              <div style="position: absolute; inset: 0; border: 4px solid #334155; border-radius: 50%;"></div>
              <div id="vivid-progress-ring" style="position: absolute; inset: 0; border: 4px solid #8b5cf6; border-radius: 50%; border-top-color: transparent; animation: spin 1s linear infinite;"></div>
            </div>
            <h3 style="color: white; margin: 0 0 8px 0; font-size: 18px; font-weight: 700;">Capturing Page</h3>
            <p id="vivid-progress-text" style="color: #94a3b8; margin: 0 0 24px 0; font-size: 14px;">Initializing...</p>
            <div style="height: 6px; width: 100%; background: #334155; border-radius: 3px; overflow: hidden; position: relative;">
              <div id="vivid-progress-bar" style="position: absolute; left: 0; top: 0; height: 100%; width: 0%; background: #8b5cf6; transition: width 0.3s ease;"></div>
            </div>
          </div>
          <style>
            @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
            body { overflow: hidden !important; }
          </style>
        `;
        document.body.appendChild(overlay);
      }
      sendResponse({ success: true });
    }

    if (request.type === 'UPDATE_OVERLAY') {
      const bar = document.getElementById('vivid-progress-bar');
      const text = document.getElementById('vivid-progress-text');
      if (bar) bar.style.width = `${request.progress}%`;
      if (text) text.innerText = request.text || `Progress: ${Math.round(request.progress)}%`;
      sendResponse({ success: true });
    }

    if (request.type === 'HIDE_OVERLAY') {
      const overlay = document.getElementById('vivid-capture-overlay');
      if (overlay) {
        overlay.style.opacity = '0';
        setTimeout(() => overlay.remove(), 300);
      }
      // Restore scrollbar
      const style = document.createElement('style');
      style.textContent = 'body { overflow: auto !important; }';
      document.head.appendChild(style);
      sendResponse({ success: true });
    }
  });
}
