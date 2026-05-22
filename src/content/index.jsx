import React from 'react';
import { createRoot } from 'react-dom/client';
import Toolbar from './Toolbar';
import CameraFeed from './CameraFeed';
import css from '../styles/globals.css?inline';
import { useStore } from '../store/useStore';

// Prevent multiple initializations
if (!window.__SNAPSTREAM_CONTENT_SCRIPT_INITIALIZED__) {
  window.__SNAPSTREAM_CONTENT_SCRIPT_INITIALIZED__ = true;
  
  // Initialize state syncing
  useStore.getState().initSync();

  // Mount Toolbar
  mountToolbar();

  // Setup Message Listeners
  setupListeners();
}

function mountToolbar() {
  if (document.getElementById('snapstream-extension-root')) return;

  const host = document.createElement('div');
  host.id = 'snapstream-extension-root';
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
    const cameraEnabled = useStore(state => state.cameraEnabled);
    
    if (!isRecording) return null;
    
    return (
      <>
        <Toolbar />
        {cameraEnabled && <CameraFeed />}
      </>
    );
  };

  root.render(<App />);
}

let hiddenElements = [];

function setupListeners() {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'GET_PAGE_DIMENSIONS') {
      sendResponse({
        width: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        height: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
        viewportHeight: window.innerHeight,
        viewportWidth: window.innerWidth,
        devicePixelRatio: window.devicePixelRatio,
        scrollY: window.scrollY
      });
    }

    if (request.type === 'INIT_FULL_PAGE_CAPTURE') {
      let style = document.getElementById('snapstream-full-page-capture-style');
      if (!style) {
        style = document.createElement('style');
        style.id = 'snapstream-full-page-capture-style';
        style.textContent = `
          /* Disable smooth scrolling globally to make programmatic scrolls instant */
          html, body, * {
            scroll-behavior: auto !important;
          }
          /* Hide scrollbars during capture so they don't appear in the screenshot */
          ::-webkit-scrollbar {
            display: none !important;
          }
          html {
            scrollbar-width: none !important;
          }
        `;
        document.head.appendChild(style);
      }
      sendResponse({ success: true });
    }

    if (request.type === 'SCROLL_TO') {
      window.scrollTo(0, request.y);
      setTimeout(() => sendResponse({ success: true, scrollY: window.scrollY }), 100);
      return true;
    }

    if (request.type === 'SHOW_OVERLAY') {
      let overlay = document.getElementById('snapstream-capture-overlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'snapstream-capture-overlay';
        overlay.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(15, 17, 21, 0.7); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; z-index: 2147483647; font-family: sans-serif; pointer-events: none; transition: opacity 0.3s ease;';
        overlay.innerHTML = `
          <div style="background: #1e293b; padding: 32px; border-radius: 24px; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); width: 320px; text-align: center;">
            <div style="margin-bottom: 20px; position: relative; width: 64px; height: 64px; margin-left: auto; margin-right: auto;">
              <div style="position: absolute; inset: 0; border: 4px solid #334155; border-radius: 50%;"></div>
              <div id="snapstream-progress-ring" style="position: absolute; inset: 0; border: 4px solid #8b5cf6; border-radius: 50%; border-top-color: transparent; animation: spin 1s linear infinite;"></div>
            </div>
            <h3 style="color: white; margin: 0 0 8px 0; font-size: 18px; font-weight: 700;">Capturing Page</h3>
            <p id="snapstream-progress-text" style="color: #94a3b8; margin: 0 0 24px 0; font-size: 14px;">Initializing...</p>
            <div style="height: 6px; width: 100%; background: #334155; border-radius: 3px; overflow: hidden; position: relative;">
              <div id="snapstream-progress-bar" style="position: absolute; left: 0; top: 0; height: 100%; width: 0%; background: #8b5cf6; transition: width 0.3s ease;"></div>
            </div>
          </div>
          <style>
            @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
          </style>
        `;
        document.body.appendChild(overlay);
      }
      sendResponse({ success: true });
    }

    if (request.type === 'UPDATE_OVERLAY') {
      const bar = document.getElementById('snapstream-progress-bar');
      const text = document.getElementById('snapstream-progress-text');
      if (bar) bar.style.width = `${request.progress}%`;
      if (text) text.innerText = request.text || `Progress: ${Math.round(request.progress)}%`;
      sendResponse({ success: true });
    }

    if (request.type === 'HIDE_OVERLAY') {
      const overlay = document.getElementById('snapstream-capture-overlay');
      if (overlay) {
        overlay.style.opacity = '0';
        setTimeout(() => overlay.remove(), 300);
      }
      // Remove full page style if exists
      const fullPageStyle = document.getElementById('snapstream-full-page-capture-style');
      if (fullPageStyle) {
        fullPageStyle.remove();
      }
      sendResponse({ success: true });
    }

    if (request.type === 'SHOW_COUNTDOWN') {
      let countdownOverlay = document.getElementById('snapstream-countdown-overlay');
      if (!countdownOverlay) {
        countdownOverlay = document.createElement('div');
        countdownOverlay.id = 'snapstream-countdown-overlay';
        countdownOverlay.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(15, 17, 21, 0.75); backdrop-filter: blur(8px); display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 2147483647; font-family: sans-serif; transition: opacity 0.3s ease;';
        
        countdownOverlay.innerHTML = `
          <div style="text-align: center;">
            <div id="snapstream-countdown-number" style="font-size: 120px; font-weight: 900; color: white; text-shadow: 0 0 40px rgba(139, 92, 246, 0.6); transition: transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275); transform: scale(0.5); opacity: 0;">3</div>
            <div style="margin-top: 24px; font-size: 16px; color: #a78bfa; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; animation: pulse 1.5s infinite;">Preparing Capture...</div>
          </div>
          <style>
            @keyframes pulse { 0%, 100% { opacity: 0.6; } 50% { opacity: 1; } }
          </style>
        `;
        document.body.appendChild(countdownOverlay);
      }

      let count = 3;
      const numEl = document.getElementById('snapstream-countdown-number');
      
      const animateCount = (val) => {
        if (!numEl) return;
        numEl.innerText = val;
        numEl.style.transform = 'scale(0.5)';
        numEl.style.opacity = '0';
        numEl.offsetHeight; // force reflow
        numEl.style.transform = 'scale(1)';
        numEl.style.opacity = '1';
      };

      animateCount(count);

      const interval = setInterval(() => {
        count--;
        if (count > 0) {
          animateCount(count);
        } else {
          clearInterval(interval);
          countdownOverlay.style.opacity = '0';
          setTimeout(() => {
            countdownOverlay.remove();
            sendResponse({ success: true });
          }, 300);
        }
      }, 1000);

      return true; // async
    }

    if (request.type === 'PREPARE_CAPTURE') {
      // 1. Hide progress overlay
      const overlay = document.getElementById('snapstream-capture-overlay');
      if (overlay) overlay.style.display = 'none';

      // 2. Hide extension toolbar shadow root wrapper
      const host = document.getElementById('snapstream-extension-root');
      if (host) host.style.display = 'none';

      // 3. Hide sticky/fixed elements if requested
      if (request.hideFixedElements) {
        hiddenElements = [];
        const allElements = document.querySelectorAll('*');
        allElements.forEach(el => {
          if (el.id === 'snapstream-extension-root' || el.id === 'snapstream-capture-overlay' || el.tagName === 'BODY' || el.tagName === 'HTML') {
            return;
          }
          const style = window.getComputedStyle(el);
          if (style.position === 'fixed' || style.position === 'sticky') {
            hiddenElements.push({
              element: el,
              originalDisplay: el.style.display
            });
            el.style.display = 'none';
          }
        });
      }

      sendResponse({ success: true });
    }

    if (request.type === 'RESUME_OVERLAY') {
      // 1. Show progress overlay
      const overlay = document.getElementById('snapstream-capture-overlay');
      if (overlay) overlay.style.display = 'flex';

      // 2. Show extension shadow root wrapper
      const host = document.getElementById('snapstream-extension-root');
      if (host) host.style.display = 'block';

      // 3. Restore sticky/fixed elements
      hiddenElements.forEach(item => {
        try {
          item.element.style.display = item.originalDisplay;
        } catch (e) {}
      });
      hiddenElements = [];

      sendResponse({ success: true });
    }

    if (request.type === 'START_CUSTOM_CROP') {
      if (document.getElementById('snapstream-crop-container')) {
        sendResponse({ success: false, error: 'Crop already active' });
        return;
      }

      // Hide our extension shadow root wrapper so it doesn't get captured or block clicks
      const extensionRoot = document.getElementById('snapstream-extension-root');
      if (extensionRoot) extensionRoot.style.display = 'none';

      // Create main container
      const container = document.createElement('div');
      container.id = 'snapstream-crop-container';
      container.style.cssText = 'position: fixed; inset: 0; z-index: 2147483647; cursor: crosshair; user-select: none; font-family: sans-serif;';

      // Backing overlay for initial click
      const backdrop = document.createElement('div');
      backdrop.id = 'snapstream-crop-backdrop';
      backdrop.style.cssText = 'position: absolute; inset: 0; background: rgba(15, 17, 21, 0.6); backdrop-filter: blur(1px);';
      container.appendChild(backdrop);

      // Bounding box selection element
      const selection = document.createElement('div');
      selection.id = 'snapstream-crop-selection';
      selection.style.cssText = 'position: absolute; display: none; border: 2px solid #8b5cf6; box-shadow: 0 0 0 9999px rgba(15, 17, 21, 0.6), 0 0 20px rgba(139, 92, 246, 0.4); cursor: move;';
      
      // Inside content of selection
      selection.innerHTML = `
        <div data-handle="tl" style="position: absolute; left: -6px; top: -6px; width: 12px; height: 12px; border-radius: 50%; background: #8b5cf6; border: 2px solid white; cursor: nwse-resize; box-shadow: 0 2px 4px rgba(0,0,0,0.3); transition: transform 0.15s ease;"></div>
        <div data-handle="tr" style="position: absolute; right: -6px; top: -6px; width: 12px; height: 12px; border-radius: 50%; background: #8b5cf6; border: 2px solid white; cursor: nesw-resize; box-shadow: 0 2px 4px rgba(0,0,0,0.3); transition: transform 0.15s ease;"></div>
        <div data-handle="bl" style="position: absolute; left: -6px; bottom: -6px; width: 12px; height: 12px; border-radius: 50%; background: #8b5cf6; border: 2px solid white; cursor: nesw-resize; box-shadow: 0 2px 4px rgba(0,0,0,0.3); transition: transform 0.15s ease;"></div>
        <div data-handle="br" style="position: absolute; right: -6px; bottom: -6px; width: 12px; height: 12px; border-radius: 50%; background: #8b5cf6; border: 2px solid white; cursor: nwse-resize; box-shadow: 0 2px 4px rgba(0,0,0,0.3); transition: transform 0.15s ease;"></div>
        
        <div data-handle="t" style="position: absolute; left: 50%; top: -4px; width: 24px; height: 8px; border-radius: 4px; background: #8b5cf6; border: 1px solid white; transform: translateX(-50%); cursor: ns-resize; box-shadow: 0 1px 3px rgba(0,0,0,0.3);"></div>
        <div data-handle="b" style="position: absolute; left: 50%; bottom: -4px; width: 24px; height: 8px; border-radius: 4px; background: #8b5cf6; border: 1px solid white; transform: translateX(-50%); cursor: ns-resize; box-shadow: 0 1px 3px rgba(0,0,0,0.3);"></div>
        <div data-handle="l" style="position: absolute; left: -4px; top: 50%; width: 8px; height: 24px; border-radius: 4px; background: #8b5cf6; border: 1px solid white; transform: translateY(-50%); cursor: ew-resize; box-shadow: 0 1px 3px rgba(0,0,0,0.3);"></div>
        <div data-handle="r" style="position: absolute; right: -4px; top: 50%; width: 8px; height: 24px; border-radius: 4px; background: #8b5cf6; border: 1px solid white; transform: translateY(-50%); cursor: ew-resize; box-shadow: 0 1px 3px rgba(0,0,0,0.3);"></div>

        <div id="snapstream-crop-tooltip" style="position: absolute; top: -36px; left: 0; background: #1e1b4b; color: #c084fc; font-family: monospace; font-size: 11px; padding: 4px 8px; border-radius: 6px; border: 1px solid rgba(139, 92, 246, 0.3); font-weight: 700; pointer-events: none; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.5);">0 x 0 px</div>

        <div id="snapstream-crop-toolbar" style="position: absolute; bottom: -50px; right: 0; display: flex; align-items: center; gap: 8px; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(12px); border: 1px solid rgba(255,255,255,0.1); border-radius: 9999px; padding: 6px 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); z-index: 2147483647;">
          <button id="snapstream-crop-cancel" title="Cancel Capture" style="background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.2); color: #f87171; border-radius: 9999px; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; transition: all 0.2s; outline: none;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
          <button id="snapstream-crop-confirm" title="Capture Area" style="background: #8b5cf6; border: none; color: white; border-radius: 9999px; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; transition: all 0.2s; outline: none; box-shadow: 0 2px 8px rgba(139, 92, 246, 0.4);">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
          </button>
        </div>
      `;

      container.appendChild(selection);
      document.body.appendChild(container);

      // Hover animations for handles
      const handleEls = selection.querySelectorAll('[data-handle]');
      handleEls.forEach(el => {
        el.addEventListener('mouseenter', () => el.style.transform = (el.dataset.handle.length === 2 ? 'scale(1.3)' : el.style.transform + ' scale(1.15)'));
        el.addEventListener('mouseleave', () => el.style.transform = (el.dataset.handle.length === 2 ? 'scale(1)' : el.style.transform.replace(' scale(1.15)', '')));
      });

      let isDrawing = false;
      let isDragging = false;
      let activeHandle = null;
      let startX = 0, startY = 0;
      let rect = { x: 0, y: 0, w: 0, h: 0 };
      
      const updateSelectionUI = () => {
        selection.style.display = 'block';
        selection.style.left = `${rect.x}px`;
        selection.style.top = `${rect.y}px`;
        selection.style.width = `${rect.w}px`;
        selection.style.height = `${rect.h}px`;
        
        const tooltip = document.getElementById('snapstream-crop-tooltip');
        if (tooltip) {
          tooltip.innerText = `${Math.round(rect.w * window.devicePixelRatio)} x ${Math.round(rect.h * window.devicePixelRatio)} px`;
          if (rect.y < 45) {
            tooltip.style.top = '10px';
            tooltip.style.left = '10px';
          } else {
            tooltip.style.top = '-36px';
            tooltip.style.left = '0';
          }
        }

        const toolbar = document.getElementById('snapstream-crop-toolbar');
        if (toolbar) {
          if (window.innerHeight - (rect.y + rect.h) < 60) {
            toolbar.style.bottom = '10px';
            toolbar.style.right = '10px';
          } else {
            toolbar.style.bottom = '-50px';
            toolbar.style.right = '0';
          }
        }
      };

      const handleMouseDown = (e) => {
        const handle = e.target.getAttribute('data-handle');
        if (handle) {
          e.stopPropagation();
          activeHandle = handle;
          startX = e.clientX;
          startY = e.clientY;
          return;
        }

        if (e.target.id === 'snapstream-crop-selection') {
          e.stopPropagation();
          isDragging = true;
          startX = e.clientX;
          startY = e.clientY;
          return;
        }

        if (e.target.id === 'snapstream-crop-backdrop' || e.target === container) {
          isDrawing = true;
          backdrop.style.background = 'rgba(15, 17, 21, 0.45)';
          startX = e.clientX;
          startY = e.clientY;
          rect = { x: startX, y: startY, w: 0, h: 0 };
          updateSelectionUI();
        }
      };

      const handleMouseMove = (e) => {
        if (isDrawing) {
          const curX = e.clientX;
          const curY = e.clientY;
          rect.x = Math.min(startX, curX);
          rect.y = Math.min(startY, curY);
          rect.w = Math.abs(startX - curX);
          rect.h = Math.abs(startY - curY);
          updateSelectionUI();
        } else if (isDragging) {
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          startX = e.clientX;
          startY = e.clientY;
          
          rect.x = Math.max(0, Math.min(rect.x + dx, window.innerWidth - rect.w));
          rect.y = Math.max(0, Math.min(rect.y + dy, window.innerHeight - rect.h));
          updateSelectionUI();
        } else if (activeHandle) {
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          startX = e.clientX;
          startY = e.clientY;

          const minSize = 20;

          if (activeHandle === 'tl') {
            const nextW = rect.w - dx;
            const nextH = rect.h - dy;
            if (nextW > minSize) { rect.x += dx; rect.w = nextW; }
            if (nextH > minSize) { rect.y += dy; rect.h = nextH; }
          } else if (activeHandle === 'tr') {
            const nextW = rect.w + dx;
            const nextH = rect.h - dy;
            if (nextW > minSize) { rect.w = nextW; }
            if (nextH > minSize) { rect.y += dy; rect.h = nextH; }
          } else if (activeHandle === 'bl') {
            const nextW = rect.w - dx;
            const nextH = rect.h + dy;
            if (nextW > minSize) { rect.x += dx; rect.w = nextW; }
            if (nextH > minSize) { rect.h = nextH; }
          } else if (activeHandle === 'br') {
            const nextW = rect.w + dx;
            const nextH = rect.h + dy;
            if (nextW > minSize) rect.w = nextW;
            if (nextH > minSize) rect.h = nextH;
          } else if (activeHandle === 't') {
            const nextH = rect.h - dy;
            if (nextH > minSize) { rect.y += dy; rect.h = nextH; }
          } else if (activeHandle === 'b') {
            const nextH = rect.h + dy;
            if (nextH > minSize) rect.h = nextH;
          } else if (activeHandle === 'l') {
            const nextW = rect.w - dx;
            if (nextW > minSize) { rect.x += dx; rect.w = nextW; }
          } else if (activeHandle === 'r') {
            const nextW = rect.w + dx;
            if (nextW > minSize) rect.w = nextW;
          }

          updateSelectionUI();
        }
      };

      const handleMouseUp = () => {
        isDrawing = false;
        isDragging = false;
        activeHandle = null;
      };

      const cleanUpCrop = () => {
        container.remove();
        document.removeEventListener('mousedown', handleMouseDown);
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        if (extensionRoot) extensionRoot.style.display = 'block';
      };

      container.addEventListener('click', (e) => {
        const btnCancel = e.target.closest('#snapstream-crop-cancel');
        const btnConfirm = e.target.closest('#snapstream-crop-confirm');

        if (btnCancel) {
          cleanUpCrop();
          sendResponse({ success: false, error: 'Cancelled' });
          return;
        }

        if (btnConfirm) {
          if (rect.w < 5 || rect.h < 5) {
            alert('Please select a larger crop area.');
            return;
          }

          container.style.opacity = '0';
          
          setTimeout(() => {
            chrome.runtime.sendMessage({
              type: 'CROP_SNAPSHOT',
              cropArea: {
                x: rect.x,
                y: rect.y,
                width: rect.w,
                height: rect.h,
                devicePixelRatio: window.devicePixelRatio
              }
            }, (response) => {
              cleanUpCrop();
              sendResponse(response);
            });
          }, 150);
        }
      });

      document.addEventListener('mousedown', handleMouseDown);
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          cleanUpCrop();
          document.removeEventListener('keydown', handleKeyDown);
        } else if (e.key === 'Enter') {
          const confirmBtn = document.getElementById('snapstream-crop-confirm');
          if (confirmBtn) confirmBtn.click();
          document.removeEventListener('keydown', handleKeyDown);
        }
      };
      document.addEventListener('keydown', handleKeyDown);
      
      return true; // async
    }
  });
}
