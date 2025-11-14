'use client';

import { useState, useRef, useCallback } from 'react';
import WebcamCapture from './components/WebcamCapture';
import CaptionOverlay from './components/CaptionOverlay';
import StreamCompositor from './components/StreamCompositor';
import StreamControls from './components/StreamControls';
import StreamPreview from './components/StreamPreview';
import WebRTCControls from './components/WebRTCControls';
import SecurityNotice from './components/SecurityNotice';
import LanguageSelector from './components/LanguageSelector';
import VoiceTranslationControls from './components/VoiceTranslationControls';
import { useRealtimeTranscription } from './hooks/useRealtimeTranscription';
import { useTranslatedVoice } from './hooks/useTranslatedVoice';
import { useStreaming } from './hooks/useStreaming';
import { useWebRTCBroadcaster } from './hooks/useWebRTCBroadcaster';

export default function Home() {
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  const [currentStream, setCurrentStream] = useState<MediaStream | null>(null);
  const [selectedSourceLanguage, setSelectedSourceLanguage] = useState<string>('en');
  const [selectedTargetLanguage, setSelectedTargetLanguage] = useState<string>('es');
  const [selectedVoice, setSelectedVoice] = useState<string>('alloy');
  const [enableVoiceTranslation, setEnableVoiceTranslation] = useState<boolean>(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  
  const {
    isConnected,
    isConnecting,
    isListening,
    transcript,
    partialTranscript,
    error,
    connect,
    disconnect,
    clearTranscript,
  } = useRealtimeTranscription();

  const {
    isConnected: isVoiceConnected,
    isConnecting: isVoiceConnecting,
    translatedAudioStream,
    transcript: voiceTranscript,
    partialTranscript: voicePartialTranscript,
    error: voiceError,
    connect: connectVoice,
    disconnect: disconnectVoice,
    clearTranscript: clearVoiceTranscript,
  } = useTranslatedVoice();

  const {
    isStreaming,
    isRecording,
    streamUrl,
    error: streamError,
    recordedChunks,
    startStreaming,
    stopStreaming,
    downloadRecording,
  } = useStreaming();

  const {
    isStreaming: isWebRTCStreaming,
  } = useWebRTCBroadcaster();

  const handleAudioCapture = (stream: MediaStream, videoElement: HTMLVideoElement) => {
    setAudioStream(stream);
    videoRef.current = videoElement;
  };

  const handleStreamReady = useCallback((compositeStream: MediaStream) => {
    console.log('🎨 Composite stream ready:', compositeStream.id);
    setCurrentStream(compositeStream);
    // Don't auto-start streaming here - let user control when to start
  }, []);

  const handleStartStreamWithOptions = useCallback((options: {
    includeAudio: boolean;
    recordLocally: boolean;
    streamToRTMP: boolean;
    rtmpUrl?: string;
  }) => {
    console.log('🎬 Starting stream with options:', options);
    console.log('🎬 Current stream exists:', !!currentStream);
    console.log('🎬 Audio stream exists:', !!audioStream);
    console.log('🎬 Translated audio stream exists:', !!translatedAudioStream);
    console.log('🎬 Already streaming:', isStreaming);
    
    // Use translated audio if voice translation is active, otherwise use original audio
    const audioToUse = (enableVoiceTranslation && translatedAudioStream) ? translatedAudioStream : audioStream;
    
    if (currentStream && audioToUse && !isStreaming) {
      console.log('🎬 All conditions met, starting stream with audio type:', 
        enableVoiceTranslation && translatedAudioStream ? 'translated' : 'original');
      startStreaming(currentStream, audioToUse, options);
    } else if (!currentStream) {
      console.warn('⚠️ No composite stream available. Video may not be ready yet.');
      // Wait a moment and retry
      setTimeout(() => {
        const retryAudioToUse = (enableVoiceTranslation && translatedAudioStream) ? translatedAudioStream : audioStream;
        if (currentStream && retryAudioToUse && !isStreaming) {
          console.log('🎬 Retrying stream start...');
          startStreaming(currentStream, retryAudioToUse, options);
        }
      }, 1000);
    } else if (!audioToUse) {
      console.warn('⚠️ No audio stream available. Make sure camera/microphone access is granted and translation is active if enabled.');
    } else if (isStreaming) {
      console.warn('⚠️ Already streaming.');
    }
  }, [currentStream, audioStream, translatedAudioStream, enableVoiceTranslation, isStreaming, startStreaming]);


  const handleStartTranscription = async () => {
    console.log('🔍 PAGE: Start transcription clicked');
    console.log('🔍 PAGE: Source language:', selectedSourceLanguage);
    console.log('🔍 PAGE: Target language:', selectedTargetLanguage);
    console.log('🔍 PAGE: Voice translation enabled:', enableVoiceTranslation);
    console.log('🔍 PAGE: Audio stream exists:', !!audioStream);
    console.log('🔍 PAGE: Audio stream tracks:', audioStream?.getTracks().length);
    
    if (audioStream) {
      if (enableVoiceTranslation && selectedSourceLanguage !== selectedTargetLanguage) {
        console.log('🔍 PAGE: Calling voice translation connect...');
        await connectVoice(audioStream, {
          sourceLanguage: selectedSourceLanguage,
          targetLanguage: selectedTargetLanguage,
          voice: selectedVoice,
          enableAudioTranslation: true,
        });
      } else {
        console.log('🔍 PAGE: Calling standard transcription connect...');
        await connect(audioStream, selectedSourceLanguage);
      }
    } else {
      console.log('🔍 PAGE: No audio stream available');
    }
  };

  const handleStopTranscription = () => {
    disconnect();
    disconnectVoice();
  };

  const handleStopStream = () => {
    setCurrentStream(null);
    stopStreaming();
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold text-center mb-8">
          Real-Time Closed Captions & Streaming
        </h1>
        
        <SecurityNotice />
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2">
            <div className="relative rounded-lg overflow-hidden aspect-video mb-4">
              <WebcamCapture
                onAudioCapture={handleAudioCapture}
                className="w-full h-full"
              />
              
              <CaptionOverlay
                transcript={enableVoiceTranslation && isVoiceConnected ? voiceTranscript : transcript}
                partialTranscript={enableVoiceTranslation && isVoiceConnected ? voicePartialTranscript : partialTranscript}
                isListening={isListening || isVoiceConnected}
              />
            </div>
            
            <StreamCompositor
              videoElement={videoRef.current}
              transcript={enableVoiceTranslation && isVoiceConnected ? voiceTranscript : transcript}
              partialTranscript={enableVoiceTranslation && isVoiceConnected ? voicePartialTranscript : partialTranscript}
              isStreaming={isStreaming || isWebRTCStreaming}
              onStreamReady={handleStreamReady}
            />
          </div>
          
          <div className="space-y-4">
            <LanguageSelector
              selectedSourceLanguage={selectedSourceLanguage}
              selectedTargetLanguage={selectedTargetLanguage}
              onSourceLanguageChange={setSelectedSourceLanguage}
              onTargetLanguageChange={setSelectedTargetLanguage}
              disabled={isConnected || isConnecting || isVoiceConnected || isVoiceConnecting}
            />
            
            <VoiceTranslationControls
              enableVoiceTranslation={enableVoiceTranslation}
              selectedVoice={selectedVoice}
              selectedSourceLanguage={selectedSourceLanguage}
              selectedTargetLanguage={selectedTargetLanguage}
              onEnableVoiceTranslation={setEnableVoiceTranslation}
              onVoiceChange={setSelectedVoice}
              disabled={isConnected || isConnecting || isVoiceConnected || isVoiceConnecting}
            />
            
            <StreamControls
              isStreaming={isStreaming}
              isRecording={isRecording}
              streamUrl={streamUrl}
              error={streamError}
              recordedChunks={recordedChunks}
              onStartStream={handleStartStreamWithOptions}
              onStopStream={handleStopStream}
              onDownloadRecording={downloadRecording}
              disabled={!audioStream || !videoRef.current}
            />
            
            <WebRTCControls 
              stream={currentStream}
              disabled={!audioStream || !videoRef.current}
            />
            
            <div>
              <h3 className="text-lg font-semibold mb-2">Stream Preview</h3>
              <StreamPreview 
                stream={currentStream} 
                className="aspect-video"
              />
            </div>
          </div>
        </div>
        
        <div className="flex flex-col gap-4 items-center">
          <div className="flex gap-4">
            {!isConnected && !isConnecting && !isVoiceConnected && !isVoiceConnecting && (
              <button
                onClick={handleStartTranscription}
                disabled={!audioStream}
                className="px-6 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium transition-colors"
              >
                {enableVoiceTranslation && selectedSourceLanguage !== selectedTargetLanguage ? 'Start Voice Translation' : 'Start Transcription'}
              </button>
            )}
            
            {(isConnecting || isVoiceConnecting) && (
              <button
                disabled
                className="px-6 py-3 bg-yellow-600 rounded-lg font-medium"
              >
                {enableVoiceTranslation && selectedSourceLanguage !== selectedTargetLanguage ? 'Connecting Voice Translation...' : 'Connecting...'}
              </button>
            )}
            
            {(isConnected || isVoiceConnected) && (
              <button
                onClick={handleStopTranscription}
                className="px-6 py-3 bg-red-600 hover:bg-red-700 rounded-lg font-medium transition-colors"
              >
                {enableVoiceTranslation && selectedSourceLanguage !== selectedTargetLanguage ? 'Stop Voice Translation' : 'Stop Transcription'}
              </button>
            )}
            
            <button
              onClick={() => {
                clearTranscript();
                clearVoiceTranscript();
              }}
              disabled={!transcript && !voiceTranscript}
              className="px-6 py-3 bg-gray-600 hover:bg-gray-700 disabled:bg-gray-800 disabled:cursor-not-allowed rounded-lg font-medium transition-colors"
            >
              Clear Captions
            </button>
          </div>
          
          {(error || voiceError) && (
            <div className="text-red-400 text-center p-4 bg-red-900/20 rounded-lg">
              Error: {error || voiceError}
            </div>
          )}
          
          <div className="text-center text-sm text-gray-400">
            {audioStream ? '✓ Camera and microphone active' : '⚠️ Waiting for camera/microphone access'}
            {isVoiceConnected && translatedAudioStream && (
              <div className="text-blue-400 mt-1">
                🔊 Voice translation active - translated audio stream ready
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
