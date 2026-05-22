import { create } from 'zustand';
import { STORAGE_KEYS } from '../utils/constants';

export const useStore = create((set) => ({
  isRecording: false,
  isPaused: false,
  startTime: null,
  pausedDuration: 0,
  cameraEnabled: false,
  
  initSync: () => {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.get(
        [
          STORAGE_KEYS.IS_RECORDING, 
          STORAGE_KEYS.IS_PAUSED, 
          STORAGE_KEYS.START_TIME, 
          STORAGE_KEYS.PAUSED_DURATION,
          STORAGE_KEYS.CAMERA_ENABLED
        ], 
        (res) => {
          set({
            isRecording: res[STORAGE_KEYS.IS_RECORDING] || false,
            isPaused: res[STORAGE_KEYS.IS_PAUSED] || false,
            startTime: res[STORAGE_KEYS.START_TIME] || null,
            pausedDuration: res[STORAGE_KEYS.PAUSED_DURATION] || 0,
            cameraEnabled: res[STORAGE_KEYS.CAMERA_ENABLED] || false
          });
        }
      );

      chrome.storage.onChanged.addListener((changes) => {
        const updates = {};
        if (changes[STORAGE_KEYS.IS_RECORDING]) updates.isRecording = changes[STORAGE_KEYS.IS_RECORDING].newValue;
        if (changes[STORAGE_KEYS.IS_PAUSED]) updates.isPaused = changes[STORAGE_KEYS.IS_PAUSED].newValue;
        if (changes[STORAGE_KEYS.START_TIME]) updates.startTime = changes[STORAGE_KEYS.START_TIME].newValue;
        if (changes[STORAGE_KEYS.PAUSED_DURATION]) updates.pausedDuration = changes[STORAGE_KEYS.PAUSED_DURATION].newValue;
        if (changes[STORAGE_KEYS.CAMERA_ENABLED]) updates.cameraEnabled = changes[STORAGE_KEYS.CAMERA_ENABLED].newValue;
        
        if (Object.keys(updates).length > 0) {
          set(updates);
        }
      });
    }
  }
}));