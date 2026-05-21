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
  
  if (request.type === ACTIONS.PAUSE_RECORDING || request.type === ACTIONS.RESUME_RECORDING) {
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
});

async function handleStartRecording(config) {
  try {
    await setupOffscreenDocument();

    // Notify Offscreen Document to start capture
    // Calling this as immediately as possible to preserve the user gesture
    const response = await chrome.runtime.sendMessage({
      type: ACTIONS.OFFSCREEN_START,
      config
    });

    if (!response || !response.success) {
      throw new Error(response?.error || 'Failed to start recording in offscreen document');
    }

    // Update state
    await chrome.storage.local.set({
      [STORAGE_KEYS.IS_RECORDING]: true,
      [STORAGE_KEYS.IS_PAUSED]: false,
      [STORAGE_KEYS.START_TIME]: Date.now(),
      [STORAGE_KEYS.PAUSED_DURATION]: 0
    });

    return { success: true };
  } catch (error) {
    console.error('Failed to start recording:', error);
    // If it's a cancellation or error, clean up
    await clearState();
    return { success: false, error: error.message };
  }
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
    [STORAGE_KEYS.PAUSED_DURATION]: 0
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
    
    // Brief delay to ensure popup is closed before snap
    await new Promise(r => setTimeout(r, 400));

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

    // Show feedback overlay
    await safeSendMessage(activeTabId, { type: 'SHOW_OVERLAY' });

    // 1. Ensure offscreen is ready EARLY
    await setupOffscreenDocument();

    // 2. Get dimensions
    const dimensions = await safeSendMessage(activeTabId, { type: 'GET_PAGE_DIMENSIONS' });
    const { height, viewportHeight } = dimensions;
    
    const images = [];
    let currentY = 0;

    // 3. Scroll and capture loop
    while (currentY < height) {
      // Handle the last segment overlap
      const scrollY = Math.min(currentY, height - viewportHeight);
      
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
      
      const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });
      images.push({ y: scrollY, dataUrl });
      
      if (currentY + viewportHeight >= height) break;
      currentY += viewportHeight;
    }

    // 4. Final Processing State
    await safeSendMessage(activeTabId, { 
      type: 'UPDATE_OVERLAY', 
      progress: 98,
      text: 'Stitching images...' 
    });

    // 5. Reset scroll
    await safeSendMessage(activeTabId, { type: 'SCROLL_TO', y: 0 });

    // 6. Send to offscreen for stitching
    const response = await chrome.runtime.sendMessage({
      type: 'STITCH_IMAGES',
      images,
      dimensions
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
