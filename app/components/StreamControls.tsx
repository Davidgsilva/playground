'use client';

interface StreamControlsProps {
  isStreaming: boolean;
  isRecording: boolean;
  streamUrl: string | null;
  error: string | null;
  recordedChunks: Blob[];
  onStartStream: (options: {
    includeAudio: boolean;
    recordLocally: boolean;
    streamToRTMP: boolean;
    rtmpUrl?: string;
  }) => void;
  onStopStream: () => void;
  onDownloadRecording: () => void;
  disabled?: boolean;
}

export default function StreamControls({
  isStreaming,
  isRecording,
  streamUrl,
  error,
  recordedChunks,
  onStartStream,
  onStopStream,
  onDownloadRecording,
  disabled = false,
}: StreamControlsProps) {
  const handleStartStream = () => {
    onStartStream({
      includeAudio: true,
      recordLocally: true,
      streamToRTMP: false,
    });
  };

  return (
    <div className="bg-gray-800 rounded-lg p-6 space-y-4">
      <h2 className="text-xl font-bold text-white">Stream Controls</h2>
      
      <div className="flex flex-wrap gap-4">
        {!isStreaming ? (
          <button
            onClick={handleStartStream}
            disabled={disabled}
            className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium text-white transition-colors flex items-center gap-2"
          >
            <div className="w-3 h-3 bg-white rounded-full"></div>
            Start Streaming
          </button>
        ) : (
          <button
            onClick={onStopStream}
            className="px-6 py-3 bg-gray-600 hover:bg-gray-700 rounded-lg font-medium text-white transition-colors flex items-center gap-2"
          >
            <div className="w-3 h-3 bg-white"></div>
            Stop Streaming
          </button>
        )}

        {recordedChunks.length > 0 && (
          <button
            onClick={onDownloadRecording}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium text-white transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Download Recording
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="space-y-2">
          <div className="text-gray-400">Status:</div>
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${isStreaming ? 'bg-red-500' : 'bg-gray-500'}`}></div>
            <span className="text-white">
              {isStreaming ? 'Live' : 'Offline'}
            </span>
          </div>
          
          {isRecording && (
            <div className="flex items-center gap-2 text-red-400">
              <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
              Recording
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="text-gray-400">Stream Viewer:</div>
          {streamUrl ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <a
                  href={`/viewer?stream=${encodeURIComponent(streamUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm text-center transition-colors"
                >
                  Open Viewer Page
                </a>
                <button
                  onClick={() => navigator.clipboard.writeText(`${window.location.origin}/viewer?stream=${encodeURIComponent(streamUrl)}`)}
                  className="px-3 py-2 bg-gray-600 hover:bg-gray-500 rounded text-xs"
                  title="Copy viewer URL"
                >
                  Copy Link
                </button>
              </div>
              <div className="text-xs text-gray-400 font-mono break-all">
                ID: {streamUrl}
              </div>
            </div>
          ) : (
            <div className="text-gray-500">No active stream</div>
          )}
        </div>
      </div>

      {error && (
        <div className="text-red-400 text-sm p-3 bg-red-900/20 rounded-lg">
          Error: {error}
        </div>
      )}

      <div className="text-xs text-gray-500 space-y-1">
        <div>• Stream includes live captions overlaid on video</div>
        <div>• Recording saves locally as WebM file</div>
        <div>• Share the stream URL with viewers to watch live</div>
      </div>
    </div>
  );
}