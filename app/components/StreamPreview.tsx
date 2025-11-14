'use client';

import { useEffect, useRef } from 'react';

interface StreamPreviewProps {
  stream: MediaStream | null;
  className?: string;
}

export default function StreamPreview({ stream, className = '' }: StreamPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  if (!stream) {
    return (
      <div className={`bg-gray-800 rounded-lg flex items-center justify-center aspect-video ${className}`}>
        <div className="text-center text-gray-400">
          <div className="text-4xl mb-2">📺</div>
          <div>No stream preview</div>
          <div className="text-sm mt-1">Start streaming to see preview</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative rounded-lg overflow-hidden bg-black ${className}`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover"
      />
      <div className="absolute top-2 left-2 bg-red-600 text-white px-2 py-1 rounded text-xs font-medium flex items-center gap-1">
        <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
        LIVE
      </div>
      <div className="absolute bottom-2 right-2 bg-black/50 text-white px-2 py-1 rounded text-xs">
        Stream Preview
      </div>
    </div>
  );
}