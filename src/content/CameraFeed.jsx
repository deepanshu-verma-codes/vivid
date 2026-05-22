import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

export default function CameraFeed() {
  const videoRef = useRef(null);
  const [hasError, setHasError] = useState(false);
  const streamRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user'
          },
          audio: false
        });

        if (!active) {
          // Component unmounted while permission request was pending
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setHasError(false);
      } catch (err) {
        console.error("Camera access failed in direct video element:", err);
        if (active) {
          setHasError(true);
        }
      }
    }

    startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  return (
    <motion.div
      drag
      dragMomentum={false}
      initial={{ opacity: 0, scale: 0.8, x: 20, y: 20 }}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, scale: 0.8 }}
      className="fixed bottom-10 left-10 z-[999998] w-48 h-48 md:w-64 md:h-64 rounded-full overflow-hidden border-4 border-white/20 shadow-2xl glass-dark group cursor-grab active:cursor-grabbing flex items-center justify-center"
    >
      {hasError ? (
        <div className="w-full h-full bg-slate-950/90 text-red-400 flex flex-col items-center justify-center p-5 text-center select-none rounded-full border border-red-500/20">
          <div className="font-bold text-[13px] md:text-sm mb-1.5 text-white tracking-wide">Camera Blocked</div>
          <div className="text-[10px] md:text-xs text-slate-400 leading-normal max-w-[80%]">
            Please allow camera access in your browser settings.
          </div>
        </div>
      ) : (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover rounded-full"
          style={{ transform: 'scaleX(-1)', display: 'block', pointerEvents: 'none' }}
        />
      )}

      {/* Subtle overlay when hovering */}
      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none flex items-center justify-center rounded-full">
        <div className="bg-white/10 backdrop-blur-md px-3 py-1 rounded-full text-[10px] text-white font-medium border border-white/20">
          Camera Active
        </div>
      </div>
    </motion.div>
  );
}
