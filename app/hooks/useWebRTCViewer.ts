'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

interface ViewerState {
  isConnecting: boolean;
  isConnected: boolean;
  error: string | null;
  stream: MediaStream | null;
  viewerId: string | null;
}

export function useWebRTCViewer() {
  const [state, setState] = useState<ViewerState>({
    isConnecting: false,
    isConnected: false,
    error: null,
    stream: null,
    viewerId: null,
  });

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const connectToStream = useCallback(async (sessionId: string) => {
    try {
      setState(prev => ({ ...prev, isConnecting: true, error: null }));

      // Join as viewer
      const joinResponse = await fetch(`${window.location.origin}/api/webrtc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'join-as-viewer',
          sessionId,
        }),
      });

      if (!joinResponse.ok) {
        throw new Error('Failed to join stream');
      }

      const { viewerId } = await joinResponse.json();
      
      setState(prev => ({ ...prev, viewerId }));

      // Wait for broadcaster to create offer for us
      const waitForOffer = async (): Promise<RTCSessionDescriptionInit> => {
        for (let attempts = 0; attempts < 30; attempts++) {
          try {
            const response = await fetch(`${window.location.origin}/api/webrtc?action=get-viewer-offer&sessionId=${sessionId}&viewerId=${viewerId}`);
            if (response.ok) {
              const data = await response.json();
              if (data.offer) {
                return data.offer;
              }
            }
          } catch (error) {
            console.error('Error checking for offer:', error);
          }
          
          // Wait 1 second before trying again
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        throw new Error('Timeout waiting for stream offer');
      };

      console.log('⏳ Waiting for broadcaster to create offer...');
      const offer = await waitForOffer();

      // Create peer connection with low-latency settings
      const peerConnection = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        iceCandidatePoolSize: 10,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      });

      peerConnectionRef.current = peerConnection;

      // Handle incoming stream
      peerConnection.ontrack = (event) => {
        console.log('📺 Received remote stream');
        const [remoteStream] = event.streams;
        setState(prev => ({
          ...prev,
          stream: remoteStream,
          isConnected: true,
          isConnecting: false,
        }));
      };

      // Handle connection state changes
      peerConnection.onconnectionstatechange = () => {
        console.log('Connection state:', peerConnection.connectionState);
        if (peerConnection.connectionState === 'failed') {
          setState(prev => ({
            ...prev,
            error: 'Connection failed',
            isConnecting: false,
          }));
        }
      };

      // Handle ICE candidates
      peerConnection.onicecandidate = async (event) => {
        if (event.candidate) {
          await fetch(`${window.location.origin}/api/webrtc`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'add-viewer-ice-candidate',
              sessionId,
              viewerId,
              data: { candidate: event.candidate },
            }),
          });
        }
      };

      // Set remote description (offer from broadcaster)
      await peerConnection.setRemoteDescription(offer);

      // Create and set answer with low-latency settings
      const answer = await peerConnection.createAnswer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await peerConnection.setLocalDescription(answer);

      // Send answer to server
      await fetch(`${window.location.origin}/api/webrtc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set-viewer-answer',
          sessionId,
          viewerId,
          data: { answer },
        }),
      });

      // Get and add any existing broadcaster ICE candidates
      const candidatesResponse = await fetch(`${window.location.origin}/api/webrtc?action=get-viewer-offer&sessionId=${sessionId}&viewerId=${viewerId}`);
      if (candidatesResponse.ok) {
        const { broadcasterIceCandidates } = await candidatesResponse.json();
        for (const candidate of broadcasterIceCandidates || []) {
          await peerConnection.addIceCandidate(candidate);
        }
      }

      console.log(`✅ Connected to WebRTC stream as viewer: ${viewerId}`);

    } catch (error) {
      console.error('❌ Failed to connect to stream:', error);
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Connection failed',
        isConnecting: false,
      }));
    }
  }, []);

  const disconnect = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    setState({
      isConnecting: false,
      isConnected: false,
      error: null,
      stream: null,
      viewerId: null,
    });

    console.log('✅ Disconnected from stream');
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    ...state,
    connectToStream,
    disconnect,
  };
}