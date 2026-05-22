import { ACTIONS, STORAGE_KEYS } from '../utils/constants';
import { saveScreenshot } from '../services/db';

// Handle Extension Icon Click to open Popup (default behavior, but we also handle offscreen creation here if needed)
chrome.action.onClicked.addListener((tab) => {
  // Action handled by default_popup in manifest, but we can do extra setup here if needed.
});

// Listener for messages from Popup, Content Script, and Offscreen Document
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === ACTIONS.START_RECORDING) {
    handleStartRecording(request.config).then(sendResponse);
    return true; // async response
  }

  if (request.type === ACTIONS.STOP_RECORDING) {
    handleStopRecording().then(sendResponse);
    return true; // async response
  }

  if (request.type === ACTIONS.CANCEL_RECORDING) {
    handleCancelRecording().then(sendResponse);
    return true; // async response
  }
  
  if (request.type === ACTIONS.PAUSE_RECORDING || request.type === ACTIONS.RESUME_RECORDING || request.type === ACTIONS.TOGGLE_MIC) {
    forwardToOffscreen(request).then(sendResponse);
    return true;
  }

  if (request.type === ACTIONS.RECORDING_SAVED) {
    handleRecordingSaved(request.id);
  }

  if (request.type === ACTIONS.CAPTURE_VISIBLE) {
    handleCaptureVisible().then(sendResponse);
    return true;
  }

  if (request.type === ACTIONS.CAPTURE_FULL_PAGE) {
    handleCaptureFullPage().then(sendResponse);
    return true;
  }

  if (request.type === ACTIONS.CAPTURE_CUSTOM) {
    handleCaptureCustom().then(sendResponse);
    return true;
  }

  if (request.type === 'CROP_SNAPSHOT') {
    handleCropSnapshot(request.cropArea).then(sendResponse);
    return true;
  }

  if (request.type === 'TRIGGER_RECORDING_COUNTDOWN') {
    handleRecordingCountdown(request.activeTabId, request.camera).then(sendResponse);
    return true; // async response
  }
});

async function handleStartRecording(config) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const activeTabId = tab ? tab.id : null;

    await setupOffscreenDocument();

    // Notify Offscreen Document to start capture
    // Calling this as immediately as possible to preserve the user gesture
    const response = await chrome.runtime.sendMessage({
      type: ACTIONS.OFFSCREEN_START,
      config: { ...config, activeTabId }
    });

    if (!response || !response.success) {
      throw new Error(response?.error || 'Failed to start recording in offscreen document');
    }

    return { success: true };
  } catch (error) {
    console.error('Failed to start recording:', error);
    // If it's a cancellation or error, clean up
    await clearState();
    return { success: false, error: error.message };
  }
}

async function handleRecordingCountdown(activeTabId, cameraEnabled) {
  if (activeTabId) {
    try {
      await safeSendMessage(activeTabId, { type: 'SHOW_COUNTDOWN' });
    } catch (e) {
      console.warn('Webpage recording countdown skipped:', e);
    }
  }

  // Update state
  await chrome.storage.local.set({
    [STORAGE_KEYS.IS_RECORDING]: true,
    [STORAGE_KEYS.IS_PAUSED]: false,
    [STORAGE_KEYS.START_TIME]: Date.now(),
    [STORAGE_KEYS.PAUSED_DURATION]: 0,
    [STORAGE_KEYS.CAMERA_ENABLED]: cameraEnabled || false
  });

  return { success: true };
}

async function handleStopRecording() {
  try {
    // Only send the stop signal. 
    // The offscreen document will finalize, save to DB, 
    // and then send RECORDING_SAVED which triggers the redirection.
    await chrome.runtime.sendMessage({ type: ACTIONS.OFFSCREEN_STOP });
    return { success: true };
  } catch (error) {
    console.error('Failed to stop recording:', error);
    // On hard error, we clean up
    await clearState();
    return { success: false, error: error.message };
  }
}

async function handleCancelRecording() {
  try {
    await chrome.runtime.sendMessage({ type: 'OFFSCREEN_CANCEL' });
    await clearState();
    return { success: true };
  } catch (error) {
    console.error('Failed to cancel recording:', error);
    await clearState();
    return { success: false, error: error.message };
  }
}

async function forwardToOffscreen(request) {
  try {
    await chrome.runtime.sendMessage(request);
    
    // Update local storage state for UI sync
    if (request.type === ACTIONS.PAUSE_RECORDING) {
      await chrome.storage.local.set({ 
        [STORAGE_KEYS.IS_PAUSED]: true,
        [STORAGE_KEYS.LAST_PAUSE_TIME]: Date.now()
      });
    } else if (request.type === ACTIONS.RESUME_RECORDING) {
      const data = await chrome.storage.local.get([STORAGE_KEYS.PAUSED_DURATION, STORAGE_KEYS.LAST_PAUSE_TIME]);
      const currentPausedDuration = data[STORAGE_KEYS.PAUSED_DURATION] || 0;
      const lastPauseTime = data[STORAGE_KEYS.LAST_PAUSE_TIME] || Date.now();
      
      const newPausedDuration = currentPausedDuration + (Date.now() - lastPauseTime);
      
      await chrome.storage.local.set({ 
        [STORAGE_KEYS.IS_PAUSED]: false,
        [STORAGE_KEYS.PAUSED_DURATION]: newPausedDuration
      });
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function setupOffscreenDocument() {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL('src/offscreen/offscreen.html')]
  });

  if (existingContexts.length > 0) {
    return;
  }

  await chrome.offscreen.createDocument({
    url: 'src/offscreen/offscreen.html',
    reasons: ['USER_MEDIA', 'DISPLAY_MEDIA'],
    justification: 'Recording screen and microphone'
  });
}

async function clearState() {
  await chrome.storage.local.set({
    [STORAGE_KEYS.IS_RECORDING]: false,
    [STORAGE_KEYS.IS_PAUSED]: false,
    [STORAGE_KEYS.START_TIME]: null,
    [STORAGE_KEYS.PAUSED_DURATION]: 0,
    [STORAGE_KEYS.CAMERA_ENABLED]: false
  });

  // Close offscreen document
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL('src/offscreen/offscreen.html')]
  });
  if (existingContexts.length > 0) {
    await chrome.offscreen.closeDocument();
  }
}

async function handleRecordingSaved(id) {
  // Open the dashboard to the newly saved recording
  await clearState();
  chrome.tabs.create({ url: `src/dashboard/dashboard.html?id=${id}` });
}

async function handleCaptureVisible() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('No active tab');
    
    // Run countdown on webpage if possible, otherwise fallback to a brief delay
    if (tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://') && !tab.url.startsWith('https://chrome.google.com')) {
      try {
        await safeSendMessage(tab.id, { type: 'SHOW_COUNTDOWN' });
      } catch (e) {
        console.warn('Webpage countdown skipped:', e);
        await new Promise(r => setTimeout(r, 400)); // fallback delay
      }
    } else {
      await new Promise(r => setTimeout(r, 400)); // fallback delay
    }

    const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });
    
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    const id = crypto.randomUUID();
    
    await saveScreenshot(id, blob, { 
      title: `Screenshot - ${new Date().toLocaleDateString()}` 
    });
    
    chrome.tabs.create({ url: `src/dashboard/dashboard.html?id=${id}` });
    return { success: true };
  } catch (error) {
    console.error('Visible capture failed:', error);
    return { success: false, error: error.message };
  }
}

async function handleCaptureFullPage() {
  let activeTabId = null;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('No active tab');
    activeTabId = tab.id;

    // Check restricted pages
    if (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('https://chrome.google.com')) {
      throw new Error('Full page capture is not supported on this page.');
    }

    // Initialize full page capture styles (disable smooth scroll & hide scrollbars)
    await safeSendMessage(activeTabId, { type: 'INIT_FULL_PAGE_CAPTURE' });

    // Force scroll to top instantly to ensure the first segment is captured perfectly from scrollY = 0
    const scrollResult = await safeSendMessage(activeTabId, { type: 'SCROLL_TO', y: 0 });
    
    // If the scroll did not reach 0 immediately (due to smooth scrolling), poll until it reaches 0 or stabilizes
    let initialScrollY = scrollResult ? Math.round(scrollResult.scrollY) : 0;
    let attempts = 0;
    let lastY = initialScrollY;
    while (initialScrollY > 0 && attempts < 25) { // max 2.5 seconds wait
      await new Promise(r => setTimeout(r, 100));
      const dims = await safeSendMessage(activeTabId, { type: 'GET_PAGE_DIMENSIONS' });
      initialScrollY = dims ? Math.round(dims.scrollY) : 0;
      if (initialScrollY === lastY) {
        // Scroll stopped changing (maybe hit boundary or blocked)
        break;
      }
      lastY = initialScrollY;
      attempts++;
    }

    // Show beautiful 3 2 1 countdown in the middle of the host webpage
    // (This takes 3 seconds, giving the page ample time to settle at the top fold)
    await safeSendMessage(activeTabId, { type: 'SHOW_COUNTDOWN' });

    // Show feedback overlay (this also injects scrollbar-hiding and scroll-behavior: auto)
    await safeSendMessage(activeTabId, { type: 'SHOW_OVERLAY' });

    // 1. Ensure offscreen is ready EARLY
    await setupOffscreenDocument();

    // 2. Get dimensions
    const dimensions = await safeSendMessage(activeTabId, { type: 'GET_PAGE_DIMENSIONS' });
    const viewportHeight = Math.round(dimensions.viewportHeight);
    let height = Math.round(dimensions.height);
    
    const images = [];
    let currentY = 0;
    let lastScrollY = -1;

    // 3. Scroll and capture loop
    while (currentY < height) {
      // Handle the last segment overlap safely (preventing negative values on short pages)
      const scrollY = Math.round(Math.max(0, Math.min(currentY, height - viewportHeight)));
      
      await safeSendMessage(activeTabId, { type: 'SCROLL_TO', y: scrollY });
      
      // Update progress in overlay
      const progress = Math.min(((scrollY + viewportHeight) / height) * 100, 95);
      await safeSendMessage(activeTabId, { 
        type: 'UPDATE_OVERLAY', 
        progress,
        text: `Scrolling... ${Math.round(progress)}%` 
      });

      // Wait for scroll to settle and respect quota
      await new Promise(r => setTimeout(r, 800));

      // Query actual dimensions and physical scroll position after settling
      const currentDimensions = await safeSendMessage(activeTabId, { type: 'GET_PAGE_DIMENSIONS' });
      let actualScrollY = currentDimensions ? Math.round(currentDimensions.scrollY) : Math.round(scrollY);
      const currentHeight = currentDimensions ? Math.round(currentDimensions.height) : height;

      // Force exactly 0 for subpixel rounding offsets at the absolute top fold
      if (currentY === 0) {
        actualScrollY = 0;
      } else if (actualScrollY < 10) {
        actualScrollY = 0;
      }

      // Update height dynamically in case of lazy loaded content (up to a safe 25,000px cap to protect memory)
      if (currentHeight > height && currentHeight < 25000) {
        height = currentHeight;
      }

      // If we didn't move at all from the last scroll position, we have hit the physical bottom
      // (Use safe 2px threshold to handle any subpixel discrepancies perfectly)
      if (lastScrollY !== -1 && Math.abs(actualScrollY - lastScrollY) < 2) {
        console.log("Reached physical bottom of the page at scrollY:", actualScrollY);
        break;
      }
      lastScrollY = actualScrollY;
      
      // 1. Hide overlay and toolbar (only hide sticky/fixed elements for subsequent segments)
      await safeSendMessage(activeTabId, { 
        type: 'PREPARE_CAPTURE', 
        scrollY: actualScrollY,
        hideFixedElements: (currentY > 0)
      });
      // 2. Short buffer for repaint
      await new Promise(r => setTimeout(r, 50));

      const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });
      images.push({ y: actualScrollY, dataUrl });

      // 3. Restore overlay and toolbar
      await safeSendMessage(activeTabId, { type: 'RESUME_OVERLAY' });
      
      // Use a safe 2px threshold for bottom comparison to handle layout shifts cleanly
      if (actualScrollY + viewportHeight >= height - 2) break;
      // Advance by actual height captured to keep coordinate math perfectly synchronized
      currentY = actualScrollY + viewportHeight;
    }

    // 4. Final Processing State
    await safeSendMessage(activeTabId, { 
      type: 'UPDATE_OVERLAY', 
      progress: 98,
      text: 'Stitching images...' 
    });

    // 5. Reset scroll
    await safeSendMessage(activeTabId, { type: 'SCROLL_TO', y: 0 });

    // Calculate accurate final canvas height based on actual captured segments
    const finalHeight = lastScrollY > 0 ? (lastScrollY + viewportHeight) : height;

    // 6. Send to offscreen for stitching
    const response = await chrome.runtime.sendMessage({
      type: 'STITCH_IMAGES',
      images,
      dimensions: { ...dimensions, height: finalHeight }
    });

    // Hide overlay
    await safeSendMessage(activeTabId, { type: 'HIDE_OVERLAY' });

    if (response && response.success) {
      chrome.tabs.create({ url: `src/dashboard/dashboard.html?id=${response.id}` });
      return { success: true };
    } else {
      throw new Error(response?.error || 'Stitching failed');
    }
  } catch (error) {
    console.error('Full page capture failed:', error);
    if (activeTabId) {
      try { await chrome.tabs.sendMessage(activeTabId, { type: 'HIDE_OVERLAY' }); } catch (e) {}
    }
    return { success: false, error: error.message };
  }
}

async function handleCaptureCustom() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('No active tab');

    if (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('https://chrome.google.com')) {
      throw new Error('Selected area capture is not supported on this page.');
    }

    // Direct content script to load the interactive selection overlay
    await safeSendMessage(tab.id, { type: 'START_CUSTOM_CROP' });
    return { success: true };
  } catch (error) {
    console.error('Custom capture trigger failed:', error);
    return { success: false, error: error.message };
  }
}

async function handleCropSnapshot(cropArea) {
  try {
    // 1. Capture the current visible tab viewport
    const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });

    // 2. Ensure offscreen document is active
    await setupOffscreenDocument();

    // 3. Send image and crop bounds to offscreen for subpixel cropping
    const response = await chrome.runtime.sendMessage({
      type: 'CROP_IMAGE',
      dataUrl,
      cropArea
    });

    if (response && response.success) {
      chrome.tabs.create({ url: `src/dashboard/dashboard.html?id=${response.id}` });
      return { success: true };
    } else {
      throw new Error(response?.error || 'Cropping failed inside offscreen document');
    }
  } catch (error) {
    console.error('Crop execution failed:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Robustly send a message to a tab, injecting the content script if needed.
 */
async function safeSendMessage(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (e) {
    if (e.message.includes('Could not establish connection') || e.message.includes('Receiving end does not exist')) {
      // Content script is missing. Inject the loader which will import the real content script.
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content-loader.js']
      });
      // Allow more time for the asynchronous ESM chunk to load and register listeners
      await new Promise(r => setTimeout(r, 800));
      // Try again
      return await chrome.tabs.sendMessage(tabId, message);
    }
    throw e;
  }
}
