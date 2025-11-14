'use client';

import { useState, useRef, useCallback } from 'react';

interface StreamingState {
  isStreaming: boolean;
  isRecording: boolean;
  streamUrl: string | null;
  error: string | null;
  viewers: number;
  recordedChunks: Blob[];
}

export function useStreaming() {
  const [state, setState] = useState<StreamingState>({
    isStreaming: false,
    isRecording: false,
    streamUrl: null,
    error: null,
    viewers: 0,
    recordedChunks: [],
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const maxChunksRef = useRef<number>(100); // Limit chunks to prevent OOM
  const recordingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const startStreaming = useCallback(async (
    compositeStream: MediaStream,
    audioStream: MediaStream,
    options: {
      includeAudio?: boolean;
      recordLocally?: boolean;
      streamToRTMP?: boolean;
      rtmpUrl?: string;
    } = {}
  ) => {
    // Prevent duplicate streaming
    if (state.isStreaming || streamRef.current) {
      console.log('⚠️ Already streaming, ignoring duplicate request');
      return;
    }

    try {
      setState(prev => ({ ...prev, error: null, isStreaming: true }));

      // Combine video from composite and audio from microphone
      const combinedStream = new MediaStream();
      
      // Add video track from composite
      const videoTrack = compositeStream.getVideoTracks()[0];
      if (videoTrack) {
        combinedStream.addTrack(videoTrack);
      }

      // Add audio track if requested
      if (options.includeAudio && audioStream) {
        const audioTrack = audioStream.getAudioTracks()[0];
        if (audioTrack) {
          combinedStream.addTrack(audioTrack);
        }
      }

      streamRef.current = combinedStream;

      // For MediaStream, we'll use a different approach for the URL
      const streamUrl = `stream-${Date.now()}`;
      
      setState(prev => ({
        ...prev,
        streamUrl,
      }));

      // Start recording if requested
      if (options.recordLocally) {
        await startRecording(combinedStream);
      }

      // TODO: Implement RTMP streaming
      if (options.streamToRTMP && options.rtmpUrl) {
        console.log('RTMP streaming not yet implemented');
      }

      console.log('✅ Streaming started');
    } catch (error) {
      console.error('❌ Failed to start streaming:', error);
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to start streaming',
        isStreaming: false,
      }));
    }
  }, [state.isStreaming]); // Add state.isStreaming to deps

  const stopStreaming = useCallback(() => {
    // Stop recording
    if (mediaRecorderRef.current && state.isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }

    // Clear recording timeout
    if (recordingTimeoutRef.current) {
      clearTimeout(recordingTimeoutRef.current);
      recordingTimeoutRef.current = null;
    }

    // Clean up stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    setState(prev => ({
      ...prev,
      isStreaming: false,
      isRecording: false,
      streamUrl: null,
      error: null,
    }));

    console.log('✅ Streaming stopped');
  }, [state.isRecording]);

  const startRecording = useCallback(async (stream: MediaStream) => {
    try {
      const options = {
        mimeType: 'video/webm;codecs=vp9,opus',
      };

      // Fallback to other formats if VP9 not supported
      if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options.mimeType = 'video/webm;codecs=vp8,opus';
        if (!MediaRecorder.isTypeSupported(options.mimeType)) {
          options.mimeType = 'video/webm';
        }
      }

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      recordedChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
          
          // Limit chunks to prevent OOM
          if (recordedChunksRef.current.length > maxChunksRef.current) {
            // Remove oldest chunks
            recordedChunksRef.current = recordedChunksRef.current.slice(-maxChunksRef.current);
            console.log('⚠️  Trimmed recording chunks to prevent memory issues');
          }
        }
      };

      mediaRecorder.onstop = () => {
        setState(prev => ({
          ...prev,
          isRecording: false,
          recordedChunks: [...recordedChunksRef.current],
        }));
      };

      mediaRecorder.start(5000); // Collect data every 5 seconds (less frequent)

      // Auto-stop recording after 10 minutes to prevent OOM
      recordingTimeoutRef.current = setTimeout(() => {
        if (mediaRecorderRef.current) {
          console.log('⚠️  Auto-stopping recording after 10 minutes');
          mediaRecorderRef.current.stop();
        }
      }, 10 * 60 * 1000);

      setState(prev => ({ ...prev, isRecording: true }));
      console.log('✅ Recording started (auto-stop in 10 minutes)');
    } catch (error) {
      console.error('❌ Failed to start recording:', error);
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to start recording',
      }));
    }
  }, []);

  const downloadRecording = useCallback(() => {
    if (recordedChunksRef.current.length === 0) return;

    const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `stream-recording-${new Date().toISOString().slice(0, 19)}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
    URL.revokeObjectURL(url);
  }, []);

  const getStreamStats = useCallback(() => {
    if (!streamRef.current) return null;

    const videoTrack = streamRef.current.getVideoTracks()[0];
    const audioTrack = streamRef.current.getAudioTracks()[0];

    return {
      video: videoTrack ? {
        enabled: videoTrack.enabled,
        muted: videoTrack.muted,
        settings: videoTrack.getSettings(),
      } : null,
      audio: audioTrack ? {
        enabled: audioTrack.enabled,
        muted: audioTrack.muted,
        settings: audioTrack.getSettings(),
      } : null,
    };
  }, []);

  return {
    ...state,
    startStreaming,
    stopStreaming,
    downloadRecording,
    getStreamStats,
  };
}