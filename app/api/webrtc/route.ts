import { NextRequest, NextResponse } from 'next/server';

interface ViewerConnection {
  id: string;
  offer?: RTCSessionDescriptionInit;
  answer?: RTCSessionDescriptionInit;
  iceCandidates: RTCIceCandidate[];
  broadcasterIceCandidates: RTCIceCandidate[];
  createdAt: number;
  isActive: boolean;
}

interface StreamSession {
  id: string;
  offer?: RTCSessionDescriptionInit;
  viewers: Map<string, ViewerConnection>;
  pendingViewers: Set<string>;
  createdAt: number;
  isActive: boolean;
}

// In-memory storage (use Redis in production)
// Use global to persist across hot reloads in development
declare global {
  var webrtcSessions: Map<string, StreamSession> | undefined;
  var sessionsInitialized: boolean | undefined;
}

// Function to serialize Map with Sets to JSON
function serializeSession(session: StreamSession): any {
  return {
    ...session,
    viewers: Array.from(session.viewers.entries()).map(([id, viewer]) => [id, {
      ...viewer,
      iceCandidates: [...viewer.iceCandidates],
      broadcasterIceCandidates: [...viewer.broadcasterIceCandidates],
    }]),
    pendingViewers: Array.from(session.pendingViewers),
  };
}

// Function to deserialize JSON back to Map with Sets
function deserializeSession(data: any): StreamSession {
  const session: StreamSession = {
    ...data,
    viewers: new Map(),
    pendingViewers: new Set(data.pendingViewers || []),
  };
  
  if (data.viewers) {
    for (const [id, viewer] of data.viewers) {
      session.viewers.set(id, {
        ...viewer,
        iceCandidates: [...(viewer.iceCandidates || [])],
        broadcasterIceCandidates: [...(viewer.broadcasterIceCandidates || [])],
      });
    }
  }
  
  return session;
}

// Initialize sessions map with persistence
function initializeSessions(): Map<string, StreamSession> {
  if (!globalThis.webrtcSessions || !globalThis.sessionsInitialized) {
    console.log('🔧 Initializing WebRTC sessions with persistence...');
    
    const sessions = new Map<string, StreamSession>();
    
    // Try to load from file in development
    if (process.env.NODE_ENV === 'development') {
      try {
        const fs = require('fs');
        const path = require('path');
        const sessionsFile = path.join(process.cwd(), '.webrtc-sessions.json');
        
        if (fs.existsSync(sessionsFile)) {
          const data = JSON.parse(fs.readFileSync(sessionsFile, 'utf8'));
          const now = Date.now();
          
          // Restore non-expired sessions
          for (const [id, sessionData] of Object.entries(data)) {
            const session = deserializeSession(sessionData);
            if (now - session.createdAt < 30 * 60 * 1000) { // 30 min expiry
              sessions.set(id, session);
            }
          }
          
          console.log(`📂 Restored ${sessions.size} sessions from file`);
        }
      } catch (error) {
        console.warn('⚠️ Failed to load sessions from file:', error);
      }
    }
    
    globalThis.webrtcSessions = sessions;
    globalThis.sessionsInitialized = true;
    
    return sessions;
  } else {
    console.log(`🔧 Using existing WebRTC sessions map with ${globalThis.webrtcSessions.size} sessions`);
    return globalThis.webrtcSessions;
  }
}

const sessions = initializeSessions();

// Function to persist sessions to file
function persistSessions() {
  if (process.env.NODE_ENV === 'development') {
    try {
      const fs = require('fs');
      const path = require('path');
      const sessionsFile = path.join(process.cwd(), '.webrtc-sessions.json');
      
      const data: Record<string, any> = {};
      for (const [id, session] of sessions.entries()) {
        data[id] = serializeSession(session);
      }
      
      fs.writeFileSync(sessionsFile, JSON.stringify(data, null, 2));
    } catch (error) {
      console.warn('⚠️ Failed to persist sessions to file:', error);
    }
  }
}

const CLEANUP_INTERVAL = 30 * 60 * 1000; // 30 minutes

// Cleanup old sessions
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.createdAt > CLEANUP_INTERVAL) {
      sessions.delete(id);
      console.log(`Cleaned up expired session: ${id}`);
    }
  }
}, 60000); // Check every minute

export async function POST(request: NextRequest) {
  try {
    console.log(`📡 WebRTC POST request received, URL: ${request.url}`);
    const body = await request.json();
    console.log(`📡 WebRTC POST body:`, body);
    const { action, sessionId, data, viewerId } = body;
    console.log(`📡 WebRTC POST: ${action}, sessionId: ${sessionId}, viewerId: ${viewerId}, sessions count: ${sessions.size}`);

    switch (action) {
      case 'create-session': {
        const id = `stream-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const session: StreamSession = {
          id,
          viewers: new Map(),
          pendingViewers: new Set(),
          createdAt: Date.now(),
          isActive: true,
        };
        sessions.set(id, session);
        persistSessions();
        
        console.log(`✅ Created new session: ${id}, total sessions: ${sessions.size}`);
        console.log(`✅ Session keys: ${Array.from(sessions.keys()).join(', ')}`);
        return NextResponse.json({ sessionId: id });
      }

      case 'set-offer': {
        const session = sessions.get(sessionId);
        if (!session) {
          return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        
        session.offer = data.offer;
        console.log(`Set offer for session: ${sessionId}`);
        return NextResponse.json({ success: true });
      }

      case 'join-as-viewer': {
        const session = sessions.get(sessionId);
        if (!session || !session.isActive) {
          return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        
        const viewerId = `viewer-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const viewer: ViewerConnection = {
          id: viewerId,
          iceCandidates: [],
          broadcasterIceCandidates: [],
          createdAt: Date.now(),
          isActive: true,
        };
        
        session.viewers.set(viewerId, viewer);
        session.pendingViewers.add(viewerId);
        persistSessions();
        
        console.log(`Viewer ${viewerId} joined session: ${sessionId}`);
        return NextResponse.json({ viewerId, offer: session.offer });
      }

      case 'set-viewer-offer': {
        const session = sessions.get(sessionId);
        if (!session) {
          return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        
        const viewer = session.viewers.get(viewerId);
        if (!viewer) {
          return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
        }
        
        viewer.offer = data.offer;
        console.log(`Set offer for viewer ${viewerId} in session: ${sessionId}`);
        return NextResponse.json({ success: true });
      }

      case 'set-viewer-answer': {
        const session = sessions.get(sessionId);
        if (!session) {
          return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        
        const viewer = session.viewers.get(viewerId);
        if (!viewer) {
          return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
        }
        
        viewer.answer = data.answer;
        session.pendingViewers.delete(viewerId);
        console.log(`Set answer for viewer ${viewerId} in session: ${sessionId}`);
        return NextResponse.json({ success: true });
      }

      case 'add-viewer-ice-candidate': {
        const session = sessions.get(sessionId);
        if (!session) {
          return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        
        const viewer = session.viewers.get(viewerId);
        if (!viewer) {
          return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
        }
        
        viewer.iceCandidates.push(data.candidate);
        console.log(`Added ICE candidate for viewer ${viewerId} in session: ${sessionId}`);
        return NextResponse.json({ success: true });
      }

      case 'add-broadcaster-ice-candidate': {
        const session = sessions.get(sessionId);
        if (!session) {
          return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        
        const viewer = session.viewers.get(viewerId);
        if (!viewer) {
          return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
        }
        
        viewer.broadcasterIceCandidates.push(data.candidate);
        console.log(`Added broadcaster ICE candidate for viewer ${viewerId} in session: ${sessionId}`);
        return NextResponse.json({ success: true });
      }

      case 'get-session': {
        const session = sessions.get(sessionId);
        if (!session) {
          return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }
        
        return NextResponse.json({
          sessionId: session.id,
          offer: session.offer,
          viewerCount: session.viewers.size,
          isActive: session.isActive,
        });
      }

      case 'list-sessions': {
        const activeSessions = Array.from(sessions.values())
          .filter(s => s.isActive && s.offer)
          .map(s => ({
            id: s.id,
            createdAt: s.createdAt,
            hasOffer: !!s.offer,
            viewerCount: s.viewers.size,
          }));
        
        return NextResponse.json({ sessions: activeSessions });
      }

      case 'close-session': {
        const session = sessions.get(sessionId);
        if (session) {
          session.isActive = false;
          console.log(`Closed session: ${sessionId}`);
        }
        return NextResponse.json({ success: true });
      }

      case 'debug-sessions': {
        const allSessions = Array.from(sessions.entries()).map(([id, session]) => ({
          id,
          isActive: session.isActive,
          viewerCount: session.viewers.size,
          pendingViewers: Array.from(session.pendingViewers),
          createdAt: new Date(session.createdAt).toISOString(),
        }));
        
        console.log('🔍 All sessions:', allSessions);
        return NextResponse.json({ 
          sessionCount: sessions.size,
          sessions: allSessions 
        });
      }

      default:
        console.error(`❌ Unknown action: ${action}`);
        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
  } catch (error) {
    console.error('❌ WebRTC API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get('sessionId');
  const action = searchParams.get('action');
  const viewerId = searchParams.get('viewerId');

  console.log(`📡 WebRTC GET: action=${action}, sessionId=${sessionId}, sessions count: ${sessions.size}`);
  console.log(`📡 Available sessions: ${Array.from(sessions.keys()).join(', ')}`);

  if (!sessionId) {
    return NextResponse.json({ error: 'sessionId required' }, { status: 400 });
  }

  const session = sessions.get(sessionId);
  if (!session) {
    console.log(`❌ Session not found: ${sessionId}`);
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  switch (action) {
    case 'get-pending-viewers': {
      const pendingViewers = Array.from(session.pendingViewers);
      return NextResponse.json({ pendingViewers });
    }

    case 'get-viewer-answer': {
      if (!viewerId) {
        return NextResponse.json({ error: 'viewerId required' }, { status: 400 });
      }
      
      const viewer = session.viewers.get(viewerId);
      if (!viewer) {
        return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
      }
      
      return NextResponse.json({
        answer: viewer.answer,
        iceCandidates: viewer.iceCandidates,
      });
    }

    case 'get-viewer-offer': {
      if (!viewerId) {
        return NextResponse.json({ error: 'viewerId required' }, { status: 400 });
      }
      
      const viewer = session.viewers.get(viewerId);
      if (!viewer) {
        return NextResponse.json({ error: 'Viewer not found' }, { status: 404 });
      }
      
      return NextResponse.json({
        offer: viewer.offer,
        broadcasterIceCandidates: viewer.broadcasterIceCandidates,
      });
    }

    default: {
      return NextResponse.json({
        sessionId: session.id,
        offer: session.offer,
        viewerCount: session.viewers.size,
        isActive: session.isActive,
      });
    }
  }
}