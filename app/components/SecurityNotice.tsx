'use client';

import { useEffect, useState } from 'react';

export default function SecurityNotice() {
  const [showNotice, setShowNotice] = useState(false);
  const [isHttps, setIsHttps] = useState(true);
  const [isLocalhost, setIsLocalhost] = useState(true);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const protocol = window.location.protocol;
      const hostname = window.location.hostname;
      
      setIsHttps(protocol === 'https:');
      setIsLocalhost(hostname === 'localhost' || hostname === '127.0.0.1');
      
      // Show notice if not HTTPS and not localhost
      setShowNotice(!isHttps && !isLocalhost);
    }
  }, [isHttps, isLocalhost]);

  if (!showNotice) return null;

  return (
    <div className="bg-yellow-900/50 border border-yellow-700 rounded-lg p-4 mb-6">
      <div className="flex items-start gap-3">
        <div className="text-yellow-400 text-xl">⚠️</div>
        <div className="flex-1">
          <h3 className="text-yellow-300 font-semibold mb-2">
            Camera/Microphone Access Restricted
          </h3>
          <div className="text-yellow-200 text-sm space-y-2">
            <p>
              Your browser requires HTTPS for camera and microphone access when accessing via IP address.
            </p>
            <div className="bg-yellow-900/30 p-3 rounded border border-yellow-700">
              <div className="font-semibold mb-2">🔧 Quick Fix - Enable HTTPS:</div>
              <div className="bg-gray-900 p-2 rounded font-mono text-xs mb-2">
                <div className="text-green-400"># Stop current server (Ctrl+C)</div>
                <div className="text-white">npm run dev:https</div>
              </div>
              <div className="text-xs space-y-1">
                <div>• This will start HTTPS server on port 3001</div>
                <div>• Browser will show security warning - click "Advanced" → "Proceed"</div>
                <div>• Then access: <code className="bg-gray-800 px-1 rounded">https://localhost:3001</code></div>
                <div>• Share with coworkers: <code className="bg-gray-800 px-1 rounded">https://[YOUR_IP]:3001</code></div>
              </div>
            </div>
            <div className="text-xs bg-blue-900/20 p-2 rounded border border-blue-700">
              <div className="font-semibold text-blue-300 mb-1">💡 Why HTTPS is needed:</div>
              <div>Browsers block camera/mic access on HTTP when not localhost for security reasons.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}