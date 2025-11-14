import { NextRequest, NextResponse } from 'next/server';

interface StreamData {
  id: string;
  chunks: Uint8Array[];
  headers: Record<string, string>;
  lastUpdate: number;
  isActive: boolean;
}

// In-memory storage for stream chunks (use Redis in production)
const activeStreams = new Map<string, StreamData>();
const STREAM_TIMEOUT = 30000; // 30 seconds

// Cleanup inactive streams
setInterval(() => {
  const now = Date.now();
  for (const [id, stream] of activeStreams.entries()) {
    if (now - stream.lastUpdate > STREAM_TIMEOUT) {
      activeStreams.delete(id);
      console.log(`🧹 Cleaned up inactive stream: ${id}`);
    }
  }
}, 10000);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: streamId } = await params;
  const stream = activeStreams.get(streamId);

  if (!stream || !stream.isActive) {
    return NextResponse.json({ error: 'Stream not found' }, { status: 404 });
  }

  // For HLS streaming, return the playlist or chunks
  const url = new URL(request.url);
  const segmentParam = url.searchParams.get('segment');

  if (segmentParam) {
    // Return specific segment
    const segmentIndex = parseInt(segmentParam);
    if (segmentIndex < stream.chunks.length) {
      const chunk = stream.chunks[segmentIndex];
      return new NextResponse(chunk, {
        headers: {
          'Content-Type': 'video/mp4',
          'Cache-Control': 'no-cache',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }
    return NextResponse.json({ error: 'Segment not found' }, { status: 404 });
  }

  // Return M3U8 playlist for HLS
  const playlist = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:10
#EXT-X-MEDIA-SEQUENCE:0
${stream.chunks.map((_, index) => 
  `#EXTINF:10.0,\n${url.origin}/api/stream/${streamId}?segment=${index}`
).join('\n')}
#EXT-X-ENDLIST`;

  return new NextResponse(playlist, {
    headers: {
      'Content-Type': 'application/vnd.apple.mpegurl',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: streamId } = await params;
  
  try {
    const data = await request.arrayBuffer();
    const chunk = new Uint8Array(data);
    
    let stream = activeStreams.get(streamId);
    
    if (!stream) {
      stream = {
        id: streamId,
        chunks: [],
        headers: {},
        lastUpdate: Date.now(),
        isActive: true,
      };
      activeStreams.set(streamId, stream);
      console.log(`📡 Created new stream: ${streamId}`);
    }
    
    // Add chunk to stream
    stream.chunks.push(chunk);
    stream.lastUpdate = Date.now();
    
    // Keep only last 10 chunks to prevent memory issues
    if (stream.chunks.length > 10) {
      stream.chunks = stream.chunks.slice(-10);
    }
    
    console.log(`📦 Added chunk to stream ${streamId}, total chunks: ${stream.chunks.length}`);
    
    return NextResponse.json({ 
      success: true, 
      chunkCount: stream.chunks.length 
    });
    
  } catch (error) {
    console.error('Error processing stream chunk:', error);
    return NextResponse.json(
      { error: 'Failed to process stream data' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: streamId } = await params;
  
  if (activeStreams.has(streamId)) {
    activeStreams.delete(streamId);
    console.log(`🛑 Stopped stream: ${streamId}`);
  }
  
  return NextResponse.json({ success: true });
}