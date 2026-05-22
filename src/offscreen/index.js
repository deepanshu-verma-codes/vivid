import { saveChunk, finalizeRecording, saveScreenshot, deleteRecording } from '../services/db';
import { ACTIONS } from '../utils/constants';
import { v4 as uuidv4 } from 'uuid';

let mediaRecorder;
let stream;
let currentRecordingId;
let isSaving = false;
let isCancelled = false;
let activeAudioTracks = [];
let micTrack = null;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === ACTIONS.OFFSCREEN_START) {
    startRecording(request.config)
      .then(() => sendResponse({ success: true }))
      .catch(e => sendResponse({ success: false, error: e.message }));
    return true;
  }
  
  if (request.type === ACTIONS.OFFSCREEN_STOP) {
    stopRecording();
    sendResponse({ success: true });
  }

  if (request.type === 'OFFSCREEN_CANCEL') {
    cancelRecording();
    sendResponse({ success: true });
  }

  if (request.type === ACTIONS.PAUSE_RECORDING) {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.pause();
    }
    sendResponse({ success: true });
  }

  if (request.type === ACTIONS.RESUME_RECORDING) {
    if (mediaRecorder && mediaRecorder.state === 'paused') {
      mediaRecorder.resume();
    }
    sendResponse({ success: true });
  }

  if (request.type === ACTIONS.TOGGLE_MIC) {
    toggleMic(request.enabled);
    sendResponse({ success: true });
  }

  if (request.type === 'STITCH_IMAGES') {
    const id = uuidv4();
    stitchImages(request.images, request.dimensions)
      .then(async blob => {
        await saveScreenshot(id, blob, { 
          title: `Full Page Screenshot - ${new Date().toLocaleDateString()}` 
        });
        sendResponse({ success: true, id });
      })
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (request.type === 'CROP_IMAGE') {
    const id = uuidv4();
    cropImage(request.dataUrl, request.cropArea)
      .then(async blob => {
        await saveScreenshot(id, blob, { 
          title: `Selected Area Screenshot - ${new Date().toLocaleDateString()}` 
        });
        sendResponse({ success: true, id });
      })
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

async function cropImage(dataUrl, cropArea) {
  const { x, y, width, height } = cropArea;
  const dpr = cropArea.dpr || cropArea.devicePixelRatio || 1;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);

  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });

  ctx.drawImage(
    img,
    Math.round(x * dpr),
    Math.round(y * dpr),
    Math.round(width * dpr),
    Math.round(height * dpr),
    0,
    0,
    Math.round(width * dpr),
    Math.round(height * dpr)
  );

  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

async function stitchImages(images, dimensions) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const dpr = dimensions.devicePixelRatio || 1;
  
  canvas.width = Math.round((dimensions.viewportWidth || dimensions.width) * dpr);
  canvas.height = Math.round(dimensions.height * dpr);

  for (const imgData of images) {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = imgData.dataUrl;
    });
    ctx.drawImage(img, 0, Math.round(imgData.y * dpr));
  }

  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

async function startRecording(config) {
  currentRecordingId = uuidv4();
  isSaving = false;
  activeAudioTracks = [];
  
  try {
    // 1. Get Screen/System Audio Stream directly in offscreen
    // This will trigger the native browser picker
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: config.fps || 30
      },
      audio: config.systemAudio || false
    });

    const displayAudioTrack = stream.getAudioTracks()[0];
    if (displayAudioTrack) {
      activeAudioTracks.push(displayAudioTrack);
    }

    let micAudioTrack = null;

    // 2. Add Microphone if requested
    if (config.mic) {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({ 
          audio: true 
        });
        micAudioTrack = micStream.getAudioTracks()[0];
        if (micAudioTrack) {
          activeAudioTracks.push(micAudioTrack);
          micTrack = micAudioTrack; // Save module-scoped reference
        }
      } catch (micError) {
        console.warn('Microphone access denied or unavailable', micError);
      }
    }

    // 3. Mix audio tracks if we have both, otherwise just add mic if only mic is available
    if (displayAudioTrack && micAudioTrack) {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const dest = audioContext.createMediaStreamDestination();
      
      const displaySource = audioContext.createMediaStreamSource(new MediaStream([displayAudioTrack]));
      const micSource = audioContext.createMediaStreamSource(new MediaStream([micAudioTrack]));
      
      displaySource.connect(dest);
      micSource.connect(dest);
      
      // Remove original display audio track from main stream
      stream.removeTrack(displayAudioTrack);
      
      // Add mixed audio track to main stream
      const mixedTrack = dest.stream.getAudioTracks()[0];
      stream.addTrack(mixedTrack);
      activeAudioTracks.push(mixedTrack);
      
      // Keep reference to AudioContext to close it later
      stream._audioContext = audioContext;
    } else if (micAudioTrack) {
      stream.addTrack(micAudioTrack);
    }

    // Handle native "Stop sharing" button
    if (stream.getVideoTracks().length > 0) {
      stream.getVideoTracks()[0].onended = () => {
        console.log('Screen share manually ended');
        stopRecording();
        // Also inform the background script that we stopped so UI updates
        chrome.runtime.sendMessage({ type: ACTIONS.STOP_RECORDING });
      };
    }

    // 4. Initialize MediaRecorder
    mediaRecorder = new MediaRecorder(stream, { 
      mimeType: 'video/webm;codecs=vp9' 
    });

    mediaRecorder.onerror = (e) => {
      console.error('Recorder Error:', e);
    };

    mediaRecorder.ondataavailable = async (e) => {
      if (e.data && e.data.size > 0) {
        await saveChunk(currentRecordingId, e.data);
      }
    };

    mediaRecorder.onstop = async () => {
      if (isSaving) return;
      isSaving = true;
      
      console.log('MediaRecorder stopped. Finalizing...', mediaRecorder.state);

      // Stop all tracks to release hardware
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
      }
      activeAudioTracks.forEach(t => {
        try { t.stop(); } catch (e) {}
      });
      activeAudioTracks = [];
      
      closeAudioContext();
      micTrack = null;
      
      if (isCancelled) {
        console.log('Recording was cancelled. Cleaning up chunks for:', currentRecordingId);
        if (currentRecordingId) {
          try {
            await deleteRecording(currentRecordingId);
          } catch (e) {
            console.error('Failed to delete cancelled recording chunks:', e);
          }
        }
        currentRecordingId = null;
        isSaving = false;
        isCancelled = false;
        return;
      }

      // Finalize the recording in DB
      await finalizeRecording(currentRecordingId, { 
        title: `Recording - ${new Date().toLocaleDateString()}` 
      });

      // Notify background to open Dashboard
      chrome.runtime.sendMessage({ 
        type: ACTIONS.RECORDING_SAVED, 
        id: currentRecordingId 
      });
      
      currentRecordingId = null;
    };

    // 5. Trigger the Webpage Countdown and State initialization via the background script
    try {
      await chrome.runtime.sendMessage({
        type: 'TRIGGER_RECORDING_COUNTDOWN',
        activeTabId: config.activeTabId,
        camera: config.camera
      });
    } catch (e) {
      console.warn('TRIGGER_RECORDING_COUNTDOWN message failed:', e);
    }

    // Capture chunks every 1 second (1000ms) to ensure resilience against crashes
    mediaRecorder.start(1000);
    console.log('MediaRecorder started with timeslice 1000ms');
    
  } catch (err) {
    console.error('Failed to capture stream in offscreen doc', err);
    throw err;
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  // Ensure tracks are stopped immediately to avoid hanging
  if (stream) {
    stream.getTracks().forEach(t => t.stop());
  }
  activeAudioTracks.forEach(t => {
    try { t.stop(); } catch (e) {}
  });
  activeAudioTracks = [];
  micTrack = null;
  
  closeAudioContext();
}

function cancelRecording() {
  isCancelled = true;
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  } else {
    // If not recording, but stream is open, clean up
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
    }
    activeAudioTracks.forEach(t => {
      try { t.stop(); } catch (e) {}
    });
    activeAudioTracks = [];
    micTrack = null;
    closeAudioContext();
    if (currentRecordingId) {
      deleteRecording(currentRecordingId).catch(err => {
        console.error('Failed to delete on direct cancel:', err);
      });
    }
    currentRecordingId = null;
    isCancelled = false;
  }
}

function toggleMic(enabled) {
  if (micTrack) {
    micTrack.enabled = enabled;
    console.log('Microphone track enabled state set to:', enabled);
  } else {
    console.warn('Cannot toggle mic: microphone track not active.');
  }
}

function closeAudioContext() {
  if (stream && stream._audioContext) {
    const ctx = stream._audioContext;
    if (ctx.state !== 'closed') {
      ctx.close().catch(err => {
        console.warn('AudioContext close ignored (already closed or closing):', err);
      });
    }
  }
}
