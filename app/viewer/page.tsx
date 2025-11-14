'use client';

import { useState, useEffect, useRef } from 'react';
import { useWebRTCViewer } from '../hooks/useWebRTCViewer';

export default function StreamViewer() {
  const [streamUrl, setStreamUrl] = useState('');
  const [isWatching, setIsWatching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewerType, setViewerType] = useState<'blob' | 'webrtc'>('blob');
  const videoRef = useRef<HTMLVideoElement>(null);
  
  const {
    isConnecting,
    isConnected,
    error: webrtcError,
    stream: webrtcStream,
    connectToStream,
    disconnect,
  } = useWebRTCViewer();

  const handleWatchStream = async () => {
    if (!streamUrl.trim()) {
      setError('Please enter a stream URL');
      return;
    }

    try {
      setError(null);
      
      if (viewerType === 'webrtc') {
        // Extract WebRTC session ID from URL
        const url = new URL(streamUrl, window.location.origin);
        const sessionId = url.searchParams.get('webrtc');
        if (sessionId) {
          await connectToStream(sessionId);
          setIsWatching(true);
        } else {
          setError('Invalid WebRTC stream URL');
        }
      } else {
        // Handle blob URLs
        setIsWatching(true);
        if (videoRef.current) {
          if (streamUrl.startsWith('blob:')) {
            const response = await fetch(streamUrl);
            const stream = await response.blob();
            const mediaStream = new MediaStream();
            videoRef.current.srcObject = mediaStream;
          } else {
            videoRef.current.src = streamUrl;
          }
          await videoRef.current.play();
        }
      }
    } catch (err) {
      console.error('Error watching stream:', err);
      setError(err instanceof Error ? err.message : 'Failed to load stream');
      setIsWatching(false);
    }
  };

  const handleStopWatching = () => {
    if (viewerType === 'webrtc') {
      disconnect();
    } else {
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
        videoRef.current.src = '';
      }
    }
    setIsWatching(false);
    setError(null);
  };

  // Auto-fill from URL params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const url = params.get('stream');
    const webrtcId = params.get('webrtc');
    
    if (webrtcId) {
      setViewerType('webrtc');
      setStreamUrl(`${window.location.origin}/viewer?webrtc=${webrtcId}`);
      // Auto-connect to WebRTC stream
      connectToStream(webrtcId);
      setIsWatching(true);
    } else if (url) {
      setViewerType('blob');
      setStreamUrl(decodeURIComponent(url));
    }
  }, [connectToStream]);

  // Handle WebRTC stream
  useEffect(() => {
    if (webrtcStream && videoRef.current) {
      console.log('📺 Setting WebRTC stream to video element');
      console.log('📺 Stream details:', {
        id: webrtcStream.id,
        active: webrtcStream.active,
        tracks: webrtcStream.getTracks().map(track => ({
          kind: track.kind,
          enabled: track.enabled,
          muted: track.muted,
          readyState: track.readyState,
        })),
      });
      
      videoRef.current.srcObject = webrtcStream;
      
      // Try to play the video
      videoRef.current.play().then(() => {
        console.log('✅ WebRTC video started playing');
      }).catch((error) => {
        console.error('❌ Failed to play WebRTC video:', error);
        // If autoplay fails, try muting first
        if (videoRef.current) {
          videoRef.current.muted = true;
          videoRef.current.play().then(() => {
            console.log('✅ WebRTC video started playing (muted)');
          }).catch((e) => {
            console.error('❌ Failed to play WebRTC video even when muted:', e);
          });
        }
      });
    }
  }, [webrtcStream]);

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-center mb-8">
          Stream Viewer
        </h1>
        
        <div className="bg-gray-800 rounded-lg p-6 mb-6">
          <h2 className="text-xl font-bold mb-4">Watch Live Stream</h2>
          
          <div className="space-y-4">
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Stream Type
                </label>
                <select
                  value={viewerType}
                  onChange={(e) => setViewerType(e.target.value as 'blob' | 'webrtc')}
                  className="w-full bg-gray-700 text-white px-4 py-2 rounded-lg border border-gray-600 focus:border-blue-500 focus:outline-none"
                  disabled={isWatching}
                >
                  <option value="webrtc">WebRTC (LAN Streaming)</option>
                  <option value="blob">Blob URL (Local)</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2">
                  Stream URL
                </label>
                <input
                  type="url"
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder={viewerType === 'webrtc' ? 'WebRTC stream URL' : 'Blob or HTTP URL'}
                  className="w-full bg-gray-700 text-white px-4 py-2 rounded-lg border border-gray-600 focus:border-blue-500 focus:outline-none"
                  disabled={isWatching}
                />
              </div>
            </div>
            
            <div className="flex gap-4">
              {!isWatching ? (
                <button
                  onClick={handleWatchStream}
                  disabled={!streamUrl.trim()}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-colors"
                >
                  Watch Stream
                </button>
              ) : (
                <button
                  onClick={handleStopWatching}
                  className="px-6 py-3 bg-red-600 hover:bg-red-700 rounded-lg font-medium transition-colors"
                >
                  Stop Watching
                </button>
              )}
            </div>
            
            {(error || webrtcError) && (
              <div className="text-red-400 text-sm p-3 bg-red-900/20 rounded-lg">
                Error: {error || webrtcError}
              </div>
            )}
            
            {viewerType === 'webrtc' && (isConnecting || isConnected) && (
              <div className="text-sm text-gray-400 flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'}`}></div>
                {isConnecting ? 'Connecting to WebRTC stream...' : 'Connected via WebRTC'}
              </div>
            )}
          </div>
        </div>
        
        <div className="relative rounded-lg overflow-hidden aspect-video bg-black">
          <video
            ref={videoRef}
            className="w-full h-full object-cover"
            controls
            playsInline
            autoPlay
            muted={false}
            preload="none"
            onLoadedMetadata={() => console.log('📺 Video metadata loaded')}
            onCanPlay={() => console.log('📺 Video can play')}
            onPlay={() => console.log('📺 Video started playing')}
            onError={(e) => console.error('📺 Video error:', e)}
            style={{ 
              objectFit: 'cover',
              transform: 'translateZ(0)', // Hardware acceleration
              backfaceVisibility: 'hidden'
            }}
          />
          
          {!isWatching && (
            <div className="absolute inset-0 flex items-center justify-center text-gray-400">
              <div className="text-center">
                <div className="text-6xl mb-4">📺</div>
                <div className="text-xl">Enter a stream URL to start watching</div>
                <div className="text-sm mt-2">
                  Live captions will be embedded in the video stream
                </div>
              </div>
            </div>
          )}
        </div>
        
        <div className="mt-6 text-center text-sm text-gray-400 space-y-2">
          <div>• This viewer supports blob URLs and standard video streams</div>
          <div>• Captions are embedded directly in the video stream</div>
          <div>• Share this page URL with ?stream=URL_HERE to auto-load a stream</div>
        </div>
      </div>
    </div>
  );
}