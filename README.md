# WebRTC Captions

A universal real-time translation and transcription application that combines live speech-to-speech translation with video streaming. Supports any-to-any language translation with both text captions and synthesized voice output. Stream your webcam with embedded translated captions and audio to multiple viewers via WebRTC or record locally.

## Features

- **Universal Language Translation**: Live speech-to-speech translation between any of 55+ languages using OpenAI's Realtime API
- **Voice Translation**: Real-time synthesis of your voice in target languages with 10 different voice options
- **Real-Time Transcription**: Live speech-to-text transcription in any supported language
- **Dual Language Support**: Independent source language (your speech) and target language (output) selection
- **Live Streaming**: WebRTC-based broadcasting to multiple viewers on local network with translated audio
- **Caption Overlay**: Real-time translated captions embedded directly in video stream
- **Local Recording**: Record captioned video streams with translated audio as WebM files
- **Stream Viewer**: Dedicated viewer page for watching live broadcasts with translated content
- **HTTPS Support**: Built-in HTTPS server with self-signed certificates
- **Translation Modes**: 
  - **Translation Mode**: Different source/target languages (e.g., German → English)
  - **Transcription Mode**: Same source/target language for accessibility captions

## How It Works

### Architecture Overview

The app consists of several key components:

1. **Main Broadcaster (`/`)**: Captures webcam, generates real-time captions, and streams
2. **Stream Viewer (`/viewer`)**: Watches live WebRTC broadcasts from other users
3. **API Endpoints**: Handle WebRTC signaling and OpenAI transcription sessions
4. **Custom Hooks**: Modular functionality for transcription, streaming, and WebRTC

### Key Components

- **WebcamCapture**: Captures video and audio from user's camera/microphone
- **CaptionOverlay**: Displays live transcriptions over the video
- **StreamCompositor**: Combines video and captions into a single stream
- **WebRTCControls**: Manages peer-to-peer streaming to viewers
- **StreamControls**: Handles local recording and stream management

## Setup

### Prerequisites

- Node.js 18+
- OpenAI API key (for transcription)
- HTTPS connection (required for WebRTC and camera access)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd webrtc-captions
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
# Create .env.local file
echo "OPENAI_API_KEY=your_openai_api_key_here" > .env.local
```

### Running the Application

#### Development (HTTPS)
```bash
npm run dev:https
```
This starts an HTTPS server on port 3001 with self-signed certificates.

#### Development (HTTP)
```bash
npm run dev
```
Standard Next.js development server on port 3000 (limited WebRTC functionality).

#### Production
```bash
npm run build
npm start
```

## Usage

### Broadcasting

1. Open `https://localhost:3001` (or your network IP)
2. Allow camera and microphone access
3. Click "Start Transcription" to begin live captions
4. Use "Start Stream" to enable WebRTC broadcasting
5. Share the generated viewer URL with others on your network

### Viewing Streams

1. Navigate to `/viewer` or use a shared viewer URL
2. Enter the WebRTC session URL or select from available streams
3. Click "Watch Stream" to connect to the broadcast

### Recording

1. Start transcription and streaming as above
2. Enable "Record Locally" in stream options
3. Click "Download Recording" when finished to save as WebM

## API Endpoints

- `POST /api/session`: Create OpenAI Realtime API sessions for transcription
- `POST/GET /api/webrtc`: Handle WebRTC signaling between broadcasters and viewers
- `GET /api/stream/[id]`: Stream endpoint (placeholder for future RTMP support)

## Technical Details

### WebRTC Implementation

- **Signaling Server**: In-memory session management with file persistence in development
- **Peer Connections**: Direct browser-to-browser streaming without server relay
- **ICE Handling**: Automatic network traversal for local network connections
- **Session Management**: 30-minute session expiry with automatic cleanup

### Transcription Pipeline

- **Audio Capture**: High-quality PCM16 audio from microphone
- **OpenAI Integration**: Realtime API with server-side voice activity detection
- **Low Latency**: Optimized settings for responsive transcription
- **Error Handling**: Robust connection management and retry logic

### Streaming Architecture

- **Canvas Composition**: Real-time video and text overlay rendering
- **MediaRecorder API**: Local WebM recording with format fallback
- **Stream Management**: Memory-efficient chunk handling and automatic limits

## Network Access

The HTTPS server binds to `0.0.0.0:3001`, making it accessible from:

- **Local**: `https://localhost:3001`
- **Network**: `https://[YOUR_IP]:3001`

Find your IP address:
- **Windows**: `ipconfig`
- **Mac/Linux**: `ifconfig`

## Security Notes

- Self-signed certificates will show browser warnings (click "Advanced" → "Proceed")
- WebRTC connections remain local to your network
- OpenAI API key is only used server-side for transcription
- No external streaming or data relay through servers

## Browser Compatibility

- **Chrome**: Full support for all features
- **Firefox**: WebRTC and recording support
- **Safari**: Limited MediaRecorder support
- **Mobile**: iOS Safari and Chrome mobile supported

## Troubleshooting

### Common Issues

1. **Camera/Mic Access**: Ensure HTTPS connection and grant permissions
2. **WebRTC Connection**: Check that devices are on same network
3. **Transcription**: Verify OpenAI API key is set correctly
4. **Recording**: Some browsers may not support WebM format

### Development

```bash
npm run lint    # Check code style
npm run build   # Build for production
```

## License

This project is private and for personal/educational use.
