import { saveChunk, finalizeRecording, saveScreenshot } from '../services/db';
import { ACTIONS } from '../utils/constants';
import { v4 as uuidv4 } from 'uuid';

let mediaRecorder;
let stream;
let currentRecordingId;
let isSaving = false;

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
});

async function stitchImages(images, dimensions) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const dpr = dimensions.devicePixelRatio || 1;
  
  canvas.width = dimensions.width * dpr;
  canvas.height = dimensions.height * dpr;

  for (const imgData of images) {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = imgData.dataUrl;
    });
    ctx.drawImage(img, 0, imgData.y * dpr);
  }

  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

async function startRecording(config) {
  currentRecordingId = uuidv4();
  isSaving = false;
  
  try {
    // 1. Get Screen/System Audio Stream directly in offscreen
    // This will trigger the native browser picker
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: config.fps || 30
      },
      audio: config.systemAudio || false
    });

    // 2. Add Microphone if requested
    if (config.mic) {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({ 
          audio: true 
        });
        
        micStream.getAudioTracks().forEach(track => {
          stream.addTrack(track);
        });
      } catch (micError) {
        console.warn('Microphone access denied or unavailable', micError);
      }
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

    // 3. Initialize MediaRecorder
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
}
