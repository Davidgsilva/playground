'use client';

import { useWebRTCBroadcaster } from '../hooks/useWebRTCBroadcaster';

interface WebRTCControlsProps {
  stream: MediaStream | null;
  disabled?: boolean;
}

export default function WebRTCControls({ stream, disabled = false }: WebRTCControlsProps) {
  const {
    sessionId,
    isStreaming,
    viewerCount,
    error,
    streamUrl,
    startBroadcast,
    stopBroadcast,
    getLocalNetworkURLs,
  } = useWebRTCBroadcaster();

  const handleStartBroadcast = () => {
    if (stream) {
      startBroadcast(stream);
    }
  };

  const copyToClipboard = (url: string) => {
    navigator.clipboard.writeText(url);
  };

  const getLocalIP = () => {
    // This is a simple way to get local IP - in production you'd want a more robust method
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'Get your local IP address (ipconfig/ifconfig) and replace localhost';
    }
    return hostname;
  };

  return (
    <div className="bg-gray-800 rounded-lg p-6 space-y-4">
      <h2 className="text-xl font-bold text-white flex items-center gap-2">
        <span className="text-blue-400">📡</span>
        WebRTC LAN Streaming
      </h2>
      
      <div className="flex flex-wrap gap-4">
        {!isStreaming ? (
          <button
            onClick={handleStartBroadcast}
            disabled={disabled || !stream}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium text-white transition-colors flex items-center gap-2"
          >
            <div className="w-3 h-3 bg-white rounded-full"></div>
            Start LAN Broadcast
          </button>
        ) : (
          <button
            onClick={stopBroadcast}
            className="px-6 py-3 bg-red-600 hover:bg-red-700 rounded-lg font-medium text-white transition-colors flex items-center gap-2"
          >
            <div className="w-3 h-3 bg-white"></div>
            Stop Broadcast
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 text-sm">
        <div className="space-y-2">
          <div className="text-gray-400">Status:</div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${isStreaming ? 'bg-green-500' : 'bg-gray-500'}`}></div>
              <span className="text-white">
                {isStreaming ? 'Broadcasting' : 'Offline'}
              </span>
            </div>
            
            {isStreaming && (
              <div className="flex items-center gap-2 text-blue-400">
                <span>👥 {viewerCount} viewer{viewerCount !== 1 ? 's' : ''}</span>
              </div>
            )}
          </div>
        </div>

        {streamUrl && (
          <div className="space-y-3">
            <div className="text-gray-400">Share with coworkers:</div>
            
            <div className="space-y-2">
              <div className="text-xs text-gray-500">
                {window.location.hostname.includes('.ngrok.io') || window.location.hostname.includes('.ngrok-free.app') 
                  ? 'Share this URL anywhere:' 
                  : 'For same computer:'
                }
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={streamUrl}
                  readOnly
                  className="flex-1 bg-gray-700 text-white px-3 py-2 rounded text-xs font-mono"
                />
                <button
                  onClick={() => copyToClipboard(streamUrl)}
                  className="px-3 py-2 bg-gray-600 hover:bg-gray-500 rounded text-xs"
                >
                  Copy
                </button>
              </div>
            </div>

            {!window.location.hostname.includes('.ngrok.io') && !window.location.hostname.includes('.ngrok-free.app') && (
              <>
                <div className="space-y-2">
                  <div className="text-xs text-gray-500">For LAN (replace localhost with your IP):</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={streamUrl.replace('localhost', '[YOUR_LOCAL_IP]')}
                      readOnly
                      className="flex-1 bg-gray-700 text-orange-300 px-3 py-2 rounded text-xs font-mono"
                    />
                    <button
                      onClick={() => copyToClipboard(streamUrl.replace('localhost', '[YOUR_LOCAL_IP]'))}
                      className="px-3 py-2 bg-orange-600 hover:bg-orange-500 rounded text-xs"
                    >
                      Copy
                    </button>
                  </div>
                </div>

                <div className="text-xs text-gray-500 p-3 bg-gray-900 rounded">
                  <div className="font-semibold mb-1">📝 To share on LAN:</div>
                  <div>1. Find your IP: <code className="bg-gray-800 px-1 rounded">ipconfig</code> (Windows) or <code className="bg-gray-800 px-1 rounded">ifconfig</code> (Mac/Linux)</div>
                  <div>2. Replace [YOUR_LOCAL_IP] with your actual IP (e.g., 192.168.1.100)</div>
                  <div>3. Share the URL with coworkers on the same network</div>
                </div>
              </>
            )}

            {(window.location.hostname.includes('.ngrok.io') || window.location.hostname.includes('.ngrok-free.app')) && (
              <div className="text-xs text-gray-500 p-3 bg-green-900/20 rounded">
                <div className="font-semibold mb-1 text-green-400">🌐 Ngrok detected!</div>
                <div>This URL works anywhere on the internet - just share it directly!</div>
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="text-red-400 text-sm p-3 bg-red-900/20 rounded-lg">
          Error: {error}
        </div>
      )}

      <div className="text-xs text-gray-500 space-y-1">
        <div>• WebRTC peer-to-peer streaming</div>
        <div>• Works across devices on same network (LAN)</div>
        <div>• Real-time with embedded captions</div>
        <div>• No external streaming service needed</div>
      </div>
    </div>
  );
}