'use client';

import { useState, useRef, useCallback } from 'react';

interface BroadcastState {
  sessionId: string | null;
  isStreaming: boolean;
  viewerCount: number;
  error: string | null;
  streamUrl: string | null;
}

export function useWebRTCBroadcaster() {
  const [state, setState] = useState<BroadcastState>({
    sessionId: null,
    isStreaming: false,
    viewerCount: 0,
    error: null,
    streamUrl: null,
  });

  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const streamRef = useRef<MediaStream | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const startBroadcast = useCallback(async (stream: MediaStream) => {
    try {
      setState(prev => ({ ...prev, error: null }));

      // Create session
      const apiUrl = `${window.location.origin}/api/webrtc`;
      console.log(`🔧 Creating session via: ${apiUrl}`);
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create-session' }),
      });

      if (!response.ok) {
        throw new Error('Failed to create session');
      }

      const { sessionId } = await response.json();
      streamRef.current = stream;

      // Create offer for the session (viewers will create their own peer connections)
      const tempPeerConnection = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        iceCandidatePoolSize: 10,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      });

      // Add stream tracks to create offer with low-latency settings
      stream.getTracks().forEach(track => {
        const sender = tempPeerConnection.addTrack(track, stream);
        if (track.kind === 'video') {
          const params = sender.getParameters();
          if (params.encodings && params.encodings.length > 0) {
            params.encodings[0].maxBitrate = 2500000; // 2.5 Mbps
            params.encodings[0].maxFramerate = 60;
            sender.setParameters(params);
          }
        }
      });

      // Create and set offer
      const offer = await tempPeerConnection.createOffer();
      await tempPeerConnection.setLocalDescription(offer);

      // Send offer to server
      await fetch(`${window.location.origin}/api/webrtc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set-offer',
          sessionId,
          data: { offer },
        }),
      });

      // Close temp connection - we'll create new ones for each viewer
      tempPeerConnection.close();

      // Generate shareable URLs
      const isNgrok = window.location.hostname.includes('.ngrok.io') || window.location.hostname.includes('.ngrok-free.app');
      const streamUrl = isNgrok 
        ? `${window.location.origin}/viewer?webrtc=${sessionId}`
        : `https://${window.location.hostname}:3001/viewer?webrtc=${sessionId}`;
      const localUrl = `${window.location.origin}/viewer?webrtc=${sessionId}`;

      setState(prev => ({
        ...prev,
        sessionId,
        isStreaming: true,
        streamUrl,
      }));

      console.log(`✅ WebRTC broadcast started: ${sessionId}`);
      console.log(`🔗 LAN Share URL: ${streamUrl}`);
      console.log(`🔗 Local URL: ${localUrl}`);
      
      // Test session immediately after creation
      setTimeout(async () => {
        try {
          const testResponse = await fetch(`${window.location.origin}/api/webrtc?sessionId=${sessionId}`);
          console.log(`🧪 Session test response: ${testResponse.status}`);
          if (testResponse.ok) {
            const data = await testResponse.json();
            console.log(`🧪 Session data:`, data);
          }
        } catch (error) {
          console.error(`🧪 Session test failed:`, error);
        }
      }, 1000);

      // Start polling for new viewer connections
      pollingIntervalRef.current = setInterval(async () => {
        try {
          console.log(`🔍 Polling for viewers on session: ${sessionId}`);
          const apiUrl = `${window.location.origin}/api/webrtc?action=get-pending-viewers&sessionId=${sessionId}`;
          console.log(`🔍 Polling URL: ${apiUrl}`);
          const response = await fetch(apiUrl);
          if (response.ok) {
            const { pendingViewers } = await response.json();
            console.log(`🔍 Found ${pendingViewers.length} pending viewers:`, pendingViewers);
            
            // Create peer connections for new viewers
            for (const viewerId of pendingViewers) {
              if (!peerConnectionsRef.current.has(viewerId)) {
                console.log(`🔗 Creating peer connection for new viewer: ${viewerId}`);
                await createPeerConnectionForViewer(sessionId, viewerId, stream);
              } else {
                console.log(`🔍 Already have peer connection for viewer: ${viewerId}`);
              }
            }
            
            setState(prev => ({ ...prev, viewerCount: peerConnectionsRef.current.size }));
          } else {
            console.error(`❌ Failed to get pending viewers: ${response.status}`);
          }
        } catch (error) {
          console.error('Polling error:', error);
        }
      }, 1000);

    } catch (error) {
      console.error('❌ Failed to start broadcast:', error);
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to start broadcast',
      }));
    }
  }, []);

  const createPeerConnectionForViewer = async (sessionId: string, viewerId: string, stream: MediaStream) => {
    try {
      console.log(`🔧 Creating peer connection for viewer ${viewerId}...`);
      
      const peerConnection = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        iceCandidatePoolSize: 10,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      });

      // Add stream tracks with low-latency settings
      console.log(`🔧 Adding ${stream.getTracks().length} tracks to peer connection`);
      stream.getTracks().forEach(track => {
        console.log(`🔧 Adding track: ${track.kind} (${track.label})`);
        const sender = peerConnection.addTrack(track, stream);
        if (track.kind === 'video') {
          const params = sender.getParameters();
          if (params.encodings && params.encodings.length > 0) {
            params.encodings[0].maxBitrate = 2500000; // 2.5 Mbps
            params.encodings[0].maxFramerate = 60;
            sender.setParameters(params);
          }
        }
      });

      // Handle ICE candidates
      peerConnection.onicecandidate = async (event) => {
        if (event.candidate) {
          console.log(`🧊 Sending ICE candidate for viewer ${viewerId}`);
          const apiUrl = `${window.location.origin}/api/webrtc`;
          console.log(`🧊 ICE API URL: ${apiUrl}`);
          await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'add-broadcaster-ice-candidate',
              sessionId,
              viewerId,
              data: { candidate: event.candidate },
            }),
          });
        }
      };

      // Create offer for this specific viewer
      console.log(`🔧 Creating offer for viewer ${viewerId}...`);
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      console.log(`🔧 Offer created and set as local description`);

      // Send offer to server for this viewer
      console.log(`🔧 Sending offer to server for viewer ${viewerId}...`);
      const apiUrl = `${window.location.origin}/api/webrtc`;
      console.log(`🔧 Offer API URL: ${apiUrl}`);
      const requestBody = {
        action: 'set-viewer-offer',
        sessionId,
        viewerId,
        data: { offer },
      };
      console.log(`🔧 Request body:`, requestBody);
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new Error(`Failed to set viewer offer: ${response.status}`);
      }

      console.log(`✅ Offer sent successfully for viewer ${viewerId}`);

      peerConnectionsRef.current.set(viewerId, peerConnection);
      console.log(`✅ Created peer connection for viewer: ${viewerId}`);

      // Wait for answer and set it
      const checkForAnswer = async () => {
        try {
          const apiUrl = `${window.location.origin}/api/webrtc?action=get-viewer-answer&sessionId=${sessionId}&viewerId=${viewerId}`;
          const response = await fetch(apiUrl);
          if (response.ok) {
            const { answer, iceCandidates } = await response.json();
            if (answer) {
              await peerConnection.setRemoteDescription(answer);
              
              // Add any ICE candidates
              for (const candidate of iceCandidates || []) {
                await peerConnection.addIceCandidate(candidate);
              }
              
              console.log(`✅ Set answer for viewer: ${viewerId}`);
              return;
            }
          }
        } catch (error) {
          console.error(`Error checking answer for ${viewerId}:`, error);
        }
        
        // Retry after 1 second
        setTimeout(checkForAnswer, 1000);
      };
      
      checkForAnswer();

    } catch (error) {
      console.error(`Error creating peer connection for viewer ${viewerId}:`, error);
    }
  };

  const stopBroadcast = useCallback(async () => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }

    // Close all peer connections
    peerConnectionsRef.current.forEach(pc => pc.close());
    peerConnectionsRef.current.clear();

    // Stop stream tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    // Close session on server
    if (state.sessionId) {
      try {
        await fetch(`${window.location.origin}/api/webrtc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'close-session',
            sessionId: state.sessionId,
          }),
        });
      } catch (error) {
        console.error('Error closing session:', error);
      }
    }

    setState({
      sessionId: null,
      isStreaming: false,
      viewerCount: 0,
      error: null,
      streamUrl: null,
    });

    console.log('✅ WebRTC broadcast stopped');
  }, [state.sessionId]);

  const getShareableURL = useCallback(() => {
    if (!state.sessionId) return null;
    return `${window.location.origin}/viewer?webrtc=${state.sessionId}`;
  }, [state.sessionId]);

  const getLocalNetworkURLs = useCallback(() => {
    if (!state.sessionId) return [];
    
    const isNgrok = window.location.hostname.includes('.ngrok.io') || window.location.hostname.includes('.ngrok-free.app');
    
    if (isNgrok) {
      return [
        `${window.location.origin}/viewer?webrtc=${state.sessionId}`,
      ];
    }
    
    return [
      `https://${window.location.hostname}:3001/viewer?webrtc=${state.sessionId}`,
      `${window.location.origin}/viewer?webrtc=${state.sessionId}`, // localhost fallback
    ];
  }, [state.sessionId]);

  return {
    ...state,
    startBroadcast,
    stopBroadcast,
    getShareableURL,
    getLocalNetworkURLs,
  };
}