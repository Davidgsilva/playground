'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

interface TranslatedVoiceState {
  isConnected: boolean;
  isConnecting: boolean;
  isListening: boolean;
  transcript: string;
  partialTranscript: string;
  translatedAudioStream: MediaStream | null;
  error: string | null;
  audioLevel: number;
  currentLanguage: string;
  selectedVoice: string;
}

interface VoiceTranslationOptions {
  sourceLanguage: string;
  targetLanguage: string;
  voice: string;
  enableAudioTranslation: boolean;
}

export function useTranslatedVoice() {
  const [state, setState] = useState<TranslatedVoiceState>({
    isConnected: false,
    isConnecting: false,
    isListening: false,
    transcript: '',
    partialTranscript: '',
    translatedAudioStream: null,
    error: null,
    audioLevel: 0,
    currentLanguage: 'en',
    selectedVoice: 'alloy',
  });

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioLevelInterval = useRef<NodeJS.Timeout | null>(null);
  const translatedAudioContextRef = useRef<AudioContext | null>(null);
  const audioQueueRef = useRef<AudioBuffer[]>([]);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);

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

  const createTranslatedAudioStream = useCallback(() => {
    if (!translatedAudioContextRef.current) {
      translatedAudioContextRef.current = new AudioContext();
    }

    const audioContext = translatedAudioContextRef.current;
    const destination = audioContext.createMediaStreamDestination();
    
    return destination;
  }, []);

  const playTranslatedAudio = useCallback((audioData: ArrayBuffer) => {
    if (!translatedAudioContextRef.current) return;
    
    const audioContext = translatedAudioContextRef.current;
    
    audioContext.decodeAudioData(audioData.slice(0), (audioBuffer) => {
      // Stop any currently playing audio
      if (currentSourceRef.current) {
        try {
          currentSourceRef.current.stop();
        } catch (e) {
          // Ignore if already stopped
        }
      }

      // Create new source and play the translated audio
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      
      // Connect to the destination that feeds our MediaStream
      const destination = audioContext.createMediaStreamDestination();
      source.connect(destination);
      source.connect(audioContext.destination); // Also connect to speakers for monitoring
      
      // Update the translated audio stream
      setState(prev => ({ ...prev, translatedAudioStream: destination.stream }));
      
      currentSourceRef.current = source;
      source.start();
      
      source.onended = () => {
        currentSourceRef.current = null;
      };
    }, (error) => {
      console.error('Error decoding translated audio:', error);
    });
  }, []);

  const createSession = async (options: VoiceTranslationOptions) => {
    try {
      console.log('🔄 Creating translation session with options:', options);
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          sourceLanguage: options.sourceLanguage,
          targetLanguage: options.targetLanguage,
          voice: options.voice,
          enableAudio: options.enableAudioTranslation
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Translation session creation failed:', response.status, errorText);
        throw new Error(`Failed to create translation session: ${response.status} ${errorText}`);
      }

      const data = await response.json();
      console.log('✅ Translation session response:', data);
      
      if (!data.client_secret?.value) {
        throw new Error('No client secret returned from translation session');
      }
      
      return data.client_secret.value;
    } catch (error) {
      console.error('❌ Error creating translation session:', error);
      throw error;
    }
  };

  const connect = useCallback(async (audioStream: MediaStream, options: VoiceTranslationOptions) => {
    console.log('🔄 TRANSLATED VOICE: connect() called with options:', options);
    
    // Check current state before proceeding
    if (state.isConnected || state.isConnecting) {
      console.log('🔄 TRANSLATED VOICE: Already connected or connecting, skipping');
      return;
    }

    console.log('🔄 TRANSLATED VOICE: Setting isConnecting to true');
    setState(prev => ({ 
      ...prev, 
      isConnecting: true, 
      error: null, 
      currentLanguage: options.language,
      selectedVoice: options.voice
    }));

    try {
      console.log('🔄 Starting translated voice connection process...');
      const ephemeralKey = await createSession(options);
      console.log('🔑 Got ephemeral key for translation:', ephemeralKey.substring(0, 10) + '...');
      
      const peerConnection = new RTCPeerConnection();
      peerConnectionRef.current = peerConnection;
      console.log('📡 Created peer connection for translation');

      streamRef.current = audioStream;
      
      // Create translated audio stream destination
      const audioDestination = createTranslatedAudioStream();
      
      audioStream.getTracks().forEach(track => {
        console.log('🎤 Adding track to translation connection:', track.kind, track.label);
        peerConnection.addTrack(track, audioStream);
      });

      const dataChannel = peerConnection.createDataChannel('oai-events');
      dataChannelRef.current = dataChannel;
      console.log('📊 Created data channel for translation');

      dataChannel.addEventListener('open', () => {
        console.log('✅ Translation data channel opened');
        setState(prev => ({ ...prev, isConnected: true, isConnecting: false, isListening: true }));
        audioLevelInterval.current = setInterval(updateAudioLevel, 500);
        
        console.log('✅ Translation data channel connected, session configured for voice translation');
      });

      // Handle incoming translated audio from OpenAI
      peerConnection.ontrack = (event) => {
        console.log('🔊 Received audio track from OpenAI:', event.track.kind, event.track.label);
        if (event.track.kind === 'audio') {
          const [remoteStream] = event.streams;
          console.log('🔊 Setting up translated audio stream:', remoteStream.id);
          
          // Create a new MediaStream with the translated audio
          const translatedStream = new MediaStream([event.track]);
          setState(prev => ({ ...prev, translatedAudioStream: translatedStream }));
          
          // Also play the audio locally so you can hear your translated voice
          const audio = new Audio();
          audio.srcObject = translatedStream;
          audio.play().catch(error => {
            console.log('🔊 Auto-play blocked (normal on first interaction):', error.message);
          });
        }
      };

      dataChannel.addEventListener('message', (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log('📨 Received translation event:', data.type);

          switch (data.type) {
            case 'session.created':
              console.log('✅ Translation session created');
              break;
            case 'session.updated':
              console.log('✅ Translation session updated');
              break;
            case 'input_audio_buffer.speech_started':
              console.log('🎤 Speech started (translation mode)');
              setState(prev => ({ ...prev, partialTranscript: '' }));
              break;
            
            // Handle translated text
            case 'response.text.delta':
              console.log('🌐 Translation text delta:', data.delta);
              console.log('🔍 RAW TRANSLATION DELTA RESPONSE:', JSON.stringify(data));
              if (data.delta) {
                setState(prev => ({ ...prev, partialTranscript: prev.partialTranscript + data.delta }));
              }
              break;
            case 'response.text.done':
              console.log('✅ Translation text completed:', data.text);
              console.log('🔍 RAW TRANSLATION COMPLETED RESPONSE:', JSON.stringify(data));
              if (data.text) {
                setState(prev => ({
                  ...prev,
                  transcript: prev.transcript + data.text + ' ',
                  partialTranscript: '',
                }));
              }
              break;

            // Note: For WebRTC, translated audio comes through the ontrack event, not through data messages
            case 'response.audio.delta':
              console.log('🔊 Received translated audio delta (WebRTC mode - audio comes via track)');
              break;
            case 'response.audio.done':
              console.log('✅ Translated audio completed');
              break;
            case 'response.audio_transcript.delta':
              console.log('🔊📝 Received translated audio transcript delta:', data.delta);
              console.log('🔍 RAW AUDIO TRANSCRIPT DELTA:', JSON.stringify(data));
              if (data.delta) {
                setState(prev => ({ ...prev, partialTranscript: prev.partialTranscript + data.delta }));
              }
              break;
            case 'response.audio_transcript.done':
              console.log('✅ Translated audio transcript completed:', data.transcript);
              console.log('🔍 RAW AUDIO TRANSCRIPT COMPLETED:', JSON.stringify(data));
              if (data.transcript) {
                setState(prev => ({
                  ...prev,
                  transcript: prev.transcript + data.transcript + ' ',
                  partialTranscript: '',
                }));
              }
              break;

            case 'response.done':
              console.log('🎯 Translation response completed');
              setState(prev => ({ ...prev, partialTranscript: '' }));
              break;

            case 'error':
              console.error('Translation API error:', data.error);
              setState(prev => ({ ...prev, error: data.error.message || 'Translation API error' }));
              break;
            default:
              if (data.type.includes('audio') || data.type.includes('response')) {
                console.log('🔍 Unhandled translation event:', data.type, data);
              }
              break;
          }
        } catch (error) {
          console.error('Error parsing translation message:', error);
        }
      });

      dataChannel.addEventListener('error', (event) => {
        console.error('Translation data channel error:', event);
        setState(prev => ({ ...prev, error: 'Translation data channel error' }));
      });

      peerConnection.addEventListener('connectionstatechange', () => {
        console.log('Translation connection state:', peerConnection.connectionState);
        if (peerConnection.connectionState === 'failed') {
          setState(prev => ({ ...prev, error: 'Translation connection failed' }));
        }
      });

      // Debug: Log ICE connection state
      peerConnection.addEventListener('iceconnectionstatechange', () => {
        console.log('Translation ICE connection state:', peerConnection.iceConnectionState);
      });

      // Debug: Log signaling state
      peerConnection.addEventListener('signalingstatechange', () => {
        console.log('Translation signaling state:', peerConnection.signalingState);
      });

      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      audioAnalyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(audioStream);
      source.connect(analyser);

      console.log('📞 Creating offer for translation...');
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      console.log('📞 Set local description for translation');

      const baseUrl = 'https://api.openai.com/v1/realtime';
      const model = 'gpt-4o-realtime-preview-2024-12-17';
      console.log('🌐 Sending SDP to OpenAI for translation...');
      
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
        console.error('❌ Translation SDP exchange failed:', sdpResponse.status, errorText);
        throw new Error(`Failed to exchange translation SDP: ${sdpResponse.status} ${errorText}`);
      }

      const answerSdp = await sdpResponse.text();
      console.log('✅ Got translation SDP answer, setting remote description...');
      
      await peerConnection.setRemoteDescription({
        type: 'answer',
        sdp: answerSdp,
      });
      
      console.log('🎉 Translation WebRTC connection established!');

    } catch (error) {
      console.error('Translation connection error:', error);
      
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Translation connection failed',
        isConnecting: false,
        isListening: false,
      }));
    }
  }, [state.isConnected, state.isConnecting, updateAudioLevel, createTranslatedAudioStream, playTranslatedAudio]);

  const disconnect = useCallback(() => {
    // Clear audio level monitoring
    if (audioLevelInterval.current) {
      clearInterval(audioLevelInterval.current);
      audioLevelInterval.current = null;
    }
    
    // Stop current audio playback
    if (currentSourceRef.current) {
      try {
        currentSourceRef.current.stop();
      } catch (error) {
        // Ignore cleanup errors
      }
      currentSourceRef.current = null;
    }
    
    // Clean up audio context
    if (translatedAudioContextRef.current) {
      try {
        translatedAudioContextRef.current.close();
      } catch (error) {
        // Ignore cleanup errors
      }
      translatedAudioContextRef.current = null;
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
      translatedAudioStream: null,
      error: null,
      audioLevel: 0,
    }));

    console.log('✅ Translation disconnected and cleaned up resources');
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