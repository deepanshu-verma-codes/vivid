import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Pause, Play, Square, Mic, MicOff, Camera, Video, GripVertical, Trash2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { ACTIONS, STORAGE_KEYS } from '../utils/constants';

export default function Toolbar() {
  const { isPaused, startTime, pausedDuration, cameraEnabled } = useStore();
  const [elapsed, setElapsed] = useState(0);
  const [isMinimized, setIsMinimized] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);

  const handleToggleCamera = () => {
    chrome.storage.local.set({ [STORAGE_KEYS.CAMERA_ENABLED]: !cameraEnabled });
  };

  const handleToggleMic = () => {
    const nextState = !micEnabled;
    setMicEnabled(nextState);
    chrome.runtime.sendMessage({ 
      type: ACTIONS.TOGGLE_MIC, 
      enabled: nextState 
    });
  };
  
  useEffect(() => {
    let interval;
    if (!isPaused && startTime) {
      interval = setInterval(() => {
        setElapsed(Date.now() - startTime - pausedDuration);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isPaused, startTime, pausedDuration]);

  const formatTime = (ms) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleStop = () => {
    chrome.runtime.sendMessage({ type: ACTIONS.STOP_RECORDING });
  };

  const handleCancel = () => {
    chrome.runtime.sendMessage({ type: ACTIONS.CANCEL_RECORDING });
  };

  const handlePauseResume = () => {
    chrome.runtime.sendMessage({ 
      type: isPaused ? ACTIONS.RESUME_RECORDING : ACTIONS.PAUSE_RECORDING 
    });
  };

  return (
    <motion.div
      drag
      dragMomentum={false}
      initial={{ y: 100, opacity: 0, x: '-50%' }}
      animate={{ y: 0, opacity: 1, x: '-50%' }}
      exit={{ y: 100, opacity: 0 }}
      style={{ position: 'fixed', bottom: '40px', left: '50%', zIndex: 999999 }}
      className="flex items-center gap-3 p-3 glass-dark rounded-full shadow-2xl shadow-black/50 border border-white/10"
    >
      <div className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-white transition-colors pl-2">
        <GripVertical size={20} />
      </div>

      <div className="flex items-center gap-2 px-3 py-1 bg-black/30 rounded-full border border-white/5">
        <div className={`w-2.5 h-2.5 rounded-full ${isPaused ? 'bg-amber-500' : 'bg-red-500 animate-pulse-fast'}`} />
        <span className="font-mono text-sm font-medium tracking-wider text-slate-200 min-w-[50px] text-center">
          {formatTime(elapsed)}
        </span>
      </div>

      <div className="w-[1px] h-8 bg-white/10 mx-1" />

      <div className="flex items-center gap-2">
        <ToolbarButton 
          icon={isPaused ? <Play size={18} /> : <Pause size={18} />} 
          onClick={handlePauseResume}
          tooltip={isPaused ? "Resume" : "Pause"}
          variant="secondary"
        />
        <ToolbarButton 
          icon={micEnabled ? <Mic size={18} /> : <MicOff size={18} />} 
          onClick={handleToggleMic}
          tooltip={micEnabled ? "Mute Mic" : "Unmute Mic"}
          variant={micEnabled ? "secondary" : "danger"}
        />
        <ToolbarButton 
          icon={<Video size={18} />} 
          onClick={handleToggleCamera}
          tooltip={cameraEnabled ? "Turn Off Camera" : "Turn On Camera"}
          variant={cameraEnabled ? "primary" : "secondary"}
        />
      </div>

      <div className="w-[1px] h-8 bg-white/10 mx-1" />

      <ToolbarButton 
        icon={<Square size={16} fill="currentColor" />} 
        onClick={handleStop}
        tooltip="Stop Recording"
        variant="danger"
        className="rounded-full !p-3"
      />

      <ToolbarButton 
        icon={<Trash2 size={16} />} 
        onClick={handleCancel}
        tooltip="Cancel Recording"
        variant="danger"
        className="rounded-full !p-3"
      />
    </motion.div>
  );
}

function ToolbarButton({ icon, onClick, variant = 'primary', className = '', tooltip = '' }) {
  const baseClass = "p-2.5 rounded-full transition-all duration-200 flex items-center justify-center cursor-pointer";
  const variants = {
    primary: "bg-primary hover:bg-primary-hover text-white",
    secondary: "bg-white/5 hover:bg-white/15 text-slate-200",
    danger: "bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300"
  };

  return (
    <button 
      onClick={onClick} 
      className={`${baseClass} ${variants[variant]} ${className}`}
      title={tooltip}
    >
      {icon}
    </button>
  );
}
