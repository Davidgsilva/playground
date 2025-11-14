'use client';

import { useEffect, useRef } from 'react';

interface CaptionOverlayProps {
  transcript: string;
  partialTranscript: string;
  isListening: boolean;
  className?: string;
}

export default function CaptionOverlay({
  transcript,
  partialTranscript,
  isListening,
  className = '',
}: CaptionOverlayProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcript, partialTranscript]);

  const currentText = transcript + (partialTranscript ? ` ${partialTranscript}` : '');
  const words = currentText.split(' ').filter(word => word.length > 0);
  const lastWords = words.slice(-15).join(' '); // Show more words for better context

  return (
    <div className={`absolute bottom-0 left-0 right-0 p-4 ${className}`}>
      <div className="bg-black bg-opacity-75 text-white p-4 rounded-lg backdrop-blur-sm">
        <div className="flex items-center gap-2 mb-2">
          {isListening && (
            <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
          )}
          <span className="text-sm font-medium">
            {isListening ? 'Live Captions' : 'Captions Paused'}
          </span>
        </div>
        
        <div
          ref={scrollRef}
          className="text-lg leading-relaxed min-h-[3rem] max-h-32 overflow-y-auto"
        >
          {currentText ? (
            <div>
              <span className="opacity-85">{transcript}</span>
              {partialTranscript && (
                <span className="opacity-100 italic text-yellow-200"> {partialTranscript}</span>
              )}
            </div>
          ) : (
            <div className="text-gray-300 italic">
              {isListening ? 'Start speaking to see live captions...' : 'Click start to begin transcription'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
