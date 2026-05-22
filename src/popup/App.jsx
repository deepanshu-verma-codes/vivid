import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Monitor, Camera, Video, Mic, Home, Play, Square, Loader2, Crop, Maximize, Zap } from 'lucide-react';
import { useStore } from '../store/useStore';
import { ACTIONS } from '../utils/constants';

export default function App() {
  const { isRecording, initSync } = useStore();
  const [activeTab, setActiveTab] = useState('screen'); // screen, screenshot
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    initSync();
    
    // Check if microphone permission is already blocked/denied
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'microphone' })
        .then((permissionStatus) => {
          if (permissionStatus.state === 'granted') {
            setMicEnabled(true);
          } else {
            setMicEnabled(false);
          }
          
          permissionStatus.onchange = () => {
            if (permissionStatus.state === 'granted') {
              setMicEnabled(true);
            } else {
              setMicEnabled(false);
            }
          };
        })
        .catch(err => {
          console.warn('navigator.permissions.query failed:', err);
        });

      // Check if camera permission is already blocked/denied
      navigator.permissions.query({ name: 'camera' })
        .then((permissionStatus) => {
          if (permissionStatus.state !== 'granted') {
            setCameraEnabled(false);
          }
          
          permissionStatus.onchange = () => {
            if (permissionStatus.state !== 'granted') {
              setCameraEnabled(false);
            }
          };
        })
        .catch(err => {
          console.warn('navigator.permissions.query for camera failed:', err);
        });
    }
  }, [initSync]);

  const handleStart = () => {
    setIsStarting(true);
    
    const config = {
      type: activeTab,
      mic: micEnabled,
      camera: cameraEnabled,
      systemAudio: true
    };

    chrome.runtime.sendMessage({ type: ACTIONS.START_RECORDING, config });
    window.close();
  };

  const handleScreenshot = (type) => {
    let actionType = ACTIONS.CAPTURE_VISIBLE;
    if (type === 'full') actionType = ACTIONS.CAPTURE_FULL_PAGE;
    else if (type === 'custom') actionType = ACTIONS.CAPTURE_CUSTOM;

    chrome.runtime.sendMessage({ type: actionType });
    window.close();
  };

  const handleStop = () => {
    chrome.runtime.sendMessage({ type: ACTIONS.STOP_RECORDING }, () => {
      window.close();
    });
  };

  const openDashboard = () => {
    chrome.tabs.create({ url: 'src/dashboard/dashboard.html' });
  };

  if (isRecording) {
    return (
      <div className="flex flex-col h-full bg-background p-6 items-center justify-center relative overflow-hidden">
        <div className="absolute w-[300px] h-[300px] bg-primary/20 blur-[100px] rounded-full top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        
        <motion.div 
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="relative z-10 flex flex-col items-center"
        >
          <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mb-6">
            <div className="w-8 h-8 bg-red-500 rounded-sm animate-pulse-fast" />
          </div>
          <h2 className="text-xl font-semibold mb-2">Recording Active</h2>
          <p className="text-sm text-slate-400 mb-8 text-center">Your screen is currently being recorded.</p>
          
          <button 
            onClick={handleStop}
            className="flex items-center justify-center gap-2 w-full py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl font-medium transition-colors"
          >
            <Square size={18} fill="currentColor" /> Stop Recording
          </button>
        </motion.div>
      </div>
    );
  }



  return (
    <div className="flex flex-col h-full bg-background p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-tr from-violet-500 to-indigo-500 rounded-lg flex items-center justify-center shadow-lg shadow-violet-500/20">
            <Zap size={18} className="text-white" fill="currentColor" />
          </div>
          <h1 className="font-semibold tracking-wide">Vivid</h1>
        </div>
        <button onClick={openDashboard} className="p-2 hover:bg-white/5 rounded-full transition-colors text-slate-400 hover:text-white">
          <Home size={20} />
        </button>
      </div>

      {/* Mode Selector */}
      <div className="flex bg-surface p-1 rounded-xl mb-6 border border-white/5">
        <TabButton active={activeTab === 'screen'} onClick={() => setActiveTab('screen')} icon={<Monitor size={16} />} label="Screen" />
        <TabButton active={activeTab === 'screenshot'} onClick={() => setActiveTab('screenshot')} icon={<Camera size={16} />} label="Screenshot" />
      </div>

      {activeTab === 'screen' ? (
        <>
          {/* Settings Toggles */}
          <div className="space-y-3 mb-auto">
            <ToggleItem 
              icon={<Mic size={18} />} 
              label="Microphone" 
              active={micEnabled} 
              onChange={async (checked) => {
                if (checked) {
                  if (navigator.permissions && navigator.permissions.query) {
                    try {
                      const status = await navigator.permissions.query({ name: 'microphone' });
                      if (status.state === 'granted') {
                        setMicEnabled(true);
                      } else {
                        // Open the permission tab and close the popup
                        chrome.tabs.create({ url: 'src/dashboard/dashboard.html?action=request-mic' });
                        window.close();
                      }
                    } catch (e) {
                      chrome.tabs.create({ url: 'src/dashboard/dashboard.html?action=request-mic' });
                      window.close();
                    }
                  } else {
                    chrome.tabs.create({ url: 'src/dashboard/dashboard.html?action=request-mic' });
                    window.close();
                  }
                } else {
                  setMicEnabled(false);
                }
              }} 
            />
            <ToggleItem 
              icon={<Video size={18} />} 
              label="Camera Preview" 
              active={cameraEnabled} 
              onChange={async (checked) => {
                if (checked) {
                  if (navigator.permissions && navigator.permissions.query) {
                    try {
                      const status = await navigator.permissions.query({ name: 'camera' });
                      if (status.state === 'granted') {
                        setCameraEnabled(true);
                      } else {
                        // Open the permission tab and close the popup
                        chrome.tabs.create({ url: 'src/dashboard/dashboard.html?action=request-mic' });
                        window.close();
                      }
                    } catch (e) {
                      chrome.tabs.create({ url: 'src/dashboard/dashboard.html?action=request-mic' });
                      window.close();
                    }
                  } else {
                    chrome.tabs.create({ url: 'src/dashboard/dashboard.html?action=request-mic' });
                    window.close();
                  }
                } else {
                  setCameraEnabled(false);
                }
              }} 
            />
          </div>

          {/* Big Action Button */}
          <button 
            onClick={handleStart}
            disabled={isStarting}
            className="mt-6 flex items-center justify-center gap-2 w-full py-4 bg-primary hover:bg-primary-hover disabled:bg-primary/50 disabled:cursor-not-allowed text-white rounded-2xl font-semibold text-lg transition-all shadow-xl shadow-primary/20 active:scale-[0.98]"
          >
            {isStarting ? <Loader2 className="animate-spin" size={22} /> : <Play size={20} fill="currentColor" />}
            {isStarting ? 'Starting...' : 'Start Recording'}
          </button>
        </>
      ) : (
        <div className="space-y-3 mb-auto">
          <button 
            onClick={() => handleScreenshot('visible')}
            className="flex items-center justify-between p-4 w-full rounded-2xl bg-surface border border-white/5 hover:border-primary/50 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-white/5 text-slate-400 group-hover:bg-primary/20 group-hover:text-primary transition-colors">
                <Camera size={20} />
              </div>
              <div className="text-left">
                <p className="font-semibold text-sm text-slate-200">Visible Part</p>
                <p className="text-xs text-slate-500">Capture current view</p>
              </div>
            </div>
          </button>

          <button 
            onClick={() => handleScreenshot('custom')}
            className="flex items-center justify-between p-4 w-full rounded-2xl bg-surface border border-white/5 hover:border-primary/50 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-white/5 text-slate-400 group-hover:bg-primary/20 group-hover:text-primary transition-colors">
                <Crop size={20} />
              </div>
              <div className="text-left">
                <p className="font-semibold text-sm text-slate-200">Selected Area</p>
                <p className="text-xs text-slate-500">Capture a chosen region</p>
              </div>
            </div>
          </button>

          <button 
            onClick={() => handleScreenshot('full')}
            className="flex items-center justify-between p-4 w-full rounded-2xl bg-surface border border-white/5 hover:border-primary/50 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-white/5 text-slate-400 group-hover:bg-primary/20 group-hover:text-primary transition-colors">
                <Maximize size={20} />
              </div>
              <div className="text-left">
                <p className="font-semibold text-sm text-slate-200">Whole Page</p>
                <p className="text-xs text-slate-500">Capture entire document</p>
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}

function TabButton({ active, onClick, icon, label }) {
  return (
    <button 
      onClick={onClick}
      className={`flex-1 flex flex-col items-center justify-center gap-1.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
        active ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400 hover:text-slate-300 hover:bg-white/5'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function ToggleItem({ icon, label, active, onChange, disabled }) {
  return (
    <div className={`flex items-center justify-between p-3 rounded-xl bg-surface border border-white/5 transition-opacity ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
      <div className="flex items-center gap-3 text-slate-300">
        <div className={`p-2 rounded-lg ${active ? 'bg-primary/20 text-primary' : 'bg-white/5 text-slate-400'}`}>
          {icon}
        </div>
        <span className="font-medium text-sm">{label}</span>
      </div>
      <button 
        onClick={() => !disabled && onChange(!active)}
        className={`w-11 h-6 rounded-full transition-colors relative ${active ? 'bg-primary' : 'bg-slate-700'}`}
      >
        <motion.div 
          initial={false}
          animate={{ x: active ? 22 : 2 }}
          className="w-5 h-5 bg-white rounded-full absolute top-[2px]"
        />
      </button>
    </div>
  );
}
