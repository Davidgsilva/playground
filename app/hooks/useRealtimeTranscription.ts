'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

interface TranscriptionState {
  isConnected: boolean;
  isConnecting: boolean;
  isListening: boolean;
  transcript: string;
  partialTranscript: string;
  error: string | null;
  audioLevel: number;
  currentLanguage: string;
}

export function useRealtimeTranscription() {
  const [state, setState] = useState<TranscriptionState>({
    isConnected: false,
    isConnecting: false,
    isListening: false,
    transcript: '',
    partialTranscript: '',
    error: null,
    audioLevel: 0,
    currentLanguage: 'en',
  });

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioLevelInterval = useRef<NodeJS.Timeout | null>(null);

  const updateAudioLevel = useCallback(() => {
    if (audioAnalyserRef.current) {
      try {
        const dataArray = new Uint8Array(audioAnalyserRef.current.frequencyBinCount);
        audioAnalyserRef.current.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((sum, value) => sum + value, 0) / dataArray.length;
        setState(prev => ({ ...prev, audioLevel: average / 255 }));
      } catch (error) {
        // Ignore errors during cleanup
      }
    }
  }, []);

  const createSession = async (language: string = 'transcribe') => {
    try {
      console.log('🔄 Creating session with language:', language);
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ language }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Session creation failed:', response.status, errorText);
        throw new Error(`Failed to create session: ${response.status} ${errorText}`);
      }

      const data = await response.json();
      console.log('✅ Session response:', data);
      
      if (!data.client_secret?.value) {
        throw new Error('No client secret returned from session');
      }
      
      return data.client_secret.value;
    } catch (error) {
      console.error('❌ Error creating session:', error);
      throw error;
    }
  };

  const connect = useCallback(async (audioStream: MediaStream, language: string = 'en') => {
    console.log('🔄 TRANSCRIPTION: connect() called with language:', language);
    
    // Check current state before proceeding
    if (state.isConnected || state.isConnecting) {
      console.log('🔄 TRANSCRIPTION: Already connected or connecting, skipping');
      return;
    }

    console.log('🔄 TRANSCRIPTION: Setting isConnecting to true');
    setState(prev => ({ ...prev, isConnecting: true, error: null, currentLanguage: language }));

    try {
      console.log('🔄 Starting connection process...');
      const ephemeralKey = await createSession(language);
      console.log('🔑 Got ephemeral key:', ephemeralKey.substring(0, 10) + '...');
      
      const peerConnection = new RTCPeerConnection();
      peerConnectionRef.current = peerConnection;
      console.log('📡 Created peer connection');

      streamRef.current = audioStream;
      
      audioStream.getTracks().forEach(track => {
        console.log('🎤 Adding track:', track.kind, track.label);
        peerConnection.addTrack(track, audioStream);
      });

      const dataChannel = peerConnection.createDataChannel('oai-events');
      dataChannelRef.current = dataChannel;
      console.log('📊 Created data channel');

      dataChannel.addEventListener('open', () => {
        console.log('✅ Data channel opened');
        setState(prev => ({ ...prev, isConnected: true, isConnecting: false, isListening: true }));
        audioLevelInterval.current = setInterval(updateAudioLevel, 500); // Less frequent updates
        
        // Don't send session updates - the session is already properly configured
        console.log('✅ Data channel connected, session already configured properly');
      });

      dataChannel.addEventListener('message', (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log('📨 Received event:', data.type, data);

          // Log all event types to help debug what we're actually receiving
          if (data.type.includes('text') || data.type.includes('transcript') || data.type.includes('response')) {
            console.log('🔍 TEXT/TRANSCRIPT EVENT:', {
              type: data.type,
              delta: data.delta,
              text: data.text,
              transcript: data.transcript,
              item: data.item,
              content: data.item?.content
            });
          }

          switch (data.type) {
            case 'input_audio_buffer.speech_started':
              console.log('🎤 Speech started');
              setState(prev => ({ ...prev, partialTranscript: '' }));
              break;
            
            // Ignore any transcription events - we're always in translation mode now
            case 'conversation.item.input_audio_transcription.delta':
              console.log('📝 Ignoring transcription delta (using translation mode):', data.delta);
              break;
            case 'conversation.item.input_audio_transcription.completed':
              console.log('✅ Ignoring transcription completed (using translation mode):', data.transcript);
              break;

            // For translation mode (English -> Target language via response)
            case 'response.text.delta':
              console.log('🌐 Translation delta:', data.delta);
              console.log('🔍 RAW DELTA RESPONSE:', JSON.stringify(data));
              if (data.delta) {
                setState(prev => ({ ...prev, partialTranscript: prev.partialTranscript + data.delta }));
              }
              break;
            case 'response.text.done':
              console.log('✅ Translation text completed:', data.text);
              console.log('🔍 RAW COMPLETED RESPONSE:', JSON.stringify(data));
              if (data.text) {
                setState(prev => ({
                  ...prev,
                  transcript: prev.transcript + data.text + ' ',
                  partialTranscript: '',
                }));
              }
              break;
            case 'response.done':
              console.log('🎯 Response completed');
              console.log('🔍 RAW RESPONSE DONE:', JSON.stringify(data));
              setState(prev => ({ ...prev, partialTranscript: '' }));
              break;

            // Legacy/fallback handlers
            case 'conversation.item.created':
              console.log('📋 Item created:', {
                type: data.item?.type, 
                role: data.item?.role,
                content: data.item?.content
              });
              if (data.item && data.item.type === 'message') {
                if (data.item.role === 'user') {
                  const audioContent = data.item.content?.find((c: any) => c.type === 'input_audio');
                  if (audioContent && audioContent.transcript) {
                    console.log('📝 Found English transcript in user item (ignoring - waiting for translation):', audioContent.transcript);
                  }
                } else if (data.item.role === 'assistant') {
                  // Handle assistant response with translated text
                  const textContent = data.item.content?.find((c: any) => c.type === 'text');
                  if (textContent && textContent.text) {
                    console.log('🌐 Found translation in assistant response:', textContent.text);
                    console.log('🔍 RAW ASSISTANT RESPONSE:', JSON.stringify(data.item));
                    setState(prev => ({
                      ...prev,
                      transcript: prev.transcript + textContent.text + ' ',
                      partialTranscript: '',
                    }));
                  }
                }
              }
              break;
            case 'response.audio_transcript.delta':
              if (data.delta) {
                setState(prev => ({ ...prev, partialTranscript: prev.partialTranscript + data.delta }));
              }
              break;
            case 'response.audio_transcript.done':
              if (data.transcript) {
                setState(prev => ({
                  ...prev,
                  transcript: prev.transcript + data.transcript + ' ',
                  partialTranscript: '',
                }));
              }
              break;
            case 'error':
              console.error('API error:', data.error);
              setState(prev => ({ ...prev, error: data.error.message || 'API error' }));
              break;
            default:
              // Log unhandled events to help debug
              if (data.type.includes('text') || data.type.includes('transcript') || data.type.includes('response') || data.type.includes('content')) {
                console.warn('🚨 UNHANDLED EVENT with text/transcript content:', {
                  type: data.type,
                  data: data
                });
              }
              break;
          }
        } catch (error) {
          console.error('Error parsing message:', error);
        }
      });

      dataChannel.addEventListener('error', (event) => {
        console.error('Data channel error:', event);
        setState(prev => ({ ...prev, error: 'Data channel error' }));
      });

      peerConnection.addEventListener('connectionstatechange', () => {
        console.log('Connection state:', peerConnection.connectionState);
        if (peerConnection.connectionState === 'failed') {
          setState(prev => ({ ...prev, error: 'Connection failed' }));
        }
      });

      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      audioAnalyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(audioStream);
      source.connect(analyser);

      console.log('📞 Creating offer...');
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      console.log('📞 Set local description');

      const baseUrl = 'https://api.openai.com/v1/realtime';
      const model = 'gpt-4o-realtime-preview-2024-12-17';
      console.log('🌐 Sending SDP to OpenAI...');
      
      const sdpResponse = await fetch(`${baseUrl}?model=${model}`, {
        method: 'POST',
        body: offer.sdp,
        headers: {
          'Authorization': `Bearer ${ephemeralKey}`,
          'Content-Type': 'application/sdp',
        },
      });

      if (!sdpResponse.ok) {
        const errorText = await sdpResponse.text();
        console.error('❌ SDP exchange failed:', sdpResponse.status, errorText);
        throw new Error(`Failed to exchange SDP: ${sdpResponse.status} ${errorText}`);
      }

      const answerSdp = await sdpResponse.text();
      console.log('✅ Got SDP answer, setting remote description...');
      
      await peerConnection.setRemoteDescription({
        type: 'answer',
        sdp: answerSdp,
      });
      
      console.log('🎉 WebRTC connection established!');

    } catch (error) {
      console.error('Connection error:', error);
      
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Connection failed',
        isConnecting: false,
        isListening: false,
      }));
    }
  }, [state.isConnected, state.isConnecting, updateAudioLevel]);

  const disconnect = useCallback(() => {
    // Clear audio level monitoring
    if (audioLevelInterval.current) {
      clearInterval(audioLevelInterval.current);
      audioLevelInterval.current = null;
    }
    
    // Clean up audio analyzer
    if (audioAnalyserRef.current) {
      try {
        audioAnalyserRef.current.disconnect();
      } catch (error) {
        // Ignore cleanup errors
      }
      audioAnalyserRef.current = null;
    }
    
    // Close data channel
    if (dataChannelRef.current) {
      try {
        dataChannelRef.current.close();
      } catch (error) {
        // Ignore cleanup errors
      }
      dataChannelRef.current = null;
    }

    // Close peer connection
    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.close();
      } catch (error) {
        // Ignore cleanup errors
      }
      peerConnectionRef.current = null;
    }

    // Clear stream reference
    streamRef.current = null;

    setState(prev => ({
      ...prev,
      isConnected: false,
      isConnecting: false,
      isListening: false,
      error: null,
      audioLevel: 0,
    }));

    console.log('✅ Disconnected and cleaned up resources');
  }, []);

  const clearTranscript = useCallback(() => {
    setState(prev => ({
      ...prev,
      transcript: '',
      partialTranscript: '',
    }));
  }, []);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    ...state,
    connect,
    disconnect,
    clearTranscript,
  };
}
