'use client';

import { useEffect, useRef } from 'react';

interface WebcamCaptureProps {
  onAudioCapture?: (stream: MediaStream, videoElement: HTMLVideoElement) => void;
  className?: string;
}

export default function WebcamCapture({
  onAudioCapture,
  className = '',
}: WebcamCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startCapture = async () => {
    try {
      console.log('🔍 VIDEO: Starting capture...');
      
      // Check if getUserMedia is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('getUserMedia is not supported. Please use HTTPS or localhost.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      console.log('🔍 VIDEO: Got media stream with', stream.getTracks().length, 'tracks');
      stream.getTracks().forEach(track => {
        console.log('🔍 VIDEO: Track:', track.kind, track.label, 'enabled:', track.enabled);
      });

      streamRef.current = stream;
      
      if (videoRef.current) {
        console.log('🔍 VIDEO: Setting video srcObject');
        videoRef.current.srcObject = stream;
        
        if (onAudioCapture) {
          console.log('🔍 VIDEO: Calling onAudioCapture');
          onAudioCapture(stream, videoRef.current);
        }
      }
    } catch (error) {
      console.error('🔍 VIDEO: Error accessing camera/microphone:', error);
    }
  };

  const stopCapture = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    startCapture();
    return () => stopCapture();
  }, []);

  return (
    <div className={`relative ${className}`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover rounded-lg"
      />
    </div>
  );
}
