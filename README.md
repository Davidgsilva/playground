# WebRTC Live Translation Setup Guide

## Quick Start

### Prerequisites
- Node.js 18 or higher
- OpenAI API key (for speech translation)
- Modern web browser (Chrome, Firefox, or Safari)
- HTTPS connection (required for camera/microphone access)

### Installation Steps

1. **Clone or receive the project files**
   ```bash
   cd webrtc-captions
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up your OpenAI API key**

   Create a `.env.local` file in the project root:
   ```bash
   echo "OPENAI_API_KEY=your_openai_api_key_here" > .env.local
   ```

   Replace `your_openai_api_key_here` with your actual OpenAI API key.

4. **Run the development server**

   **Option A: HTTPS server (Recommended for WebRTC)**
   ```bash
   npm run dev:https
   ```
   This starts the server on `https://localhost:3001`

   **Option B: Standard HTTP server**
   ```bash
   npm run dev
   ```
   This starts the server on `http://localhost:3000` (limited WebRTC functionality)

5. **Access the application**

   Open your browser to:
   - Local access: `https://localhost:3001`
   - Network access: `https://[YOUR_IP_ADDRESS]:3001`

   Find your IP address:
   - Windows: Run `ipconfig` in terminal
   - Mac/Linux: Run `ifconfig` in terminal

6. **Accept the security warning**

   Since the HTTPS server uses self-signed certificates, your browser will show a security warning. Click "Advanced" → "Proceed to localhost" (or similar).

### First Use

1. **Grant permissions**: Allow camera and microphone access when prompted
2. **Select languages**: Choose your source language (what you speak) and target language (translation output)
3. **Start transcription**: Click "Start Transcription" to begin
4. **Enable streaming**: Click "Start Stream" to broadcast to viewers on your network
5. **Share the URL**: Copy the viewer URL and share with others to watch your stream

---

## How Voice Translation Works

### System Architecture Overview

The application uses a combination of WebRTC and OpenAI's Realtime API to provide live speech-to-speech translation with the following flow:

```
Your Microphone → OpenAI Realtime API → Translated Audio + Text → Viewers
                        ↓
                  Live Captions → Composited Video Stream
```

### Technical Implementation

#### 1. **Audio Capture**
- Captures audio from your microphone using the Web Audio API
- Audio is processed as PCM16 format at 24kHz sample rate
- Real-time audio level monitoring provides visual feedback

#### 2. **OpenAI Realtime API Connection**
The app uses OpenAI's Realtime API in **WebRTC mode** for ultra-low latency:

**Session Creation** (`/api/session` endpoint):
- Creates an ephemeral session token for OpenAI
- Configures the session with:
  - Source language (what you speak, e.g., German)
  - Target language (translation output, e.g., English)
  - Voice style (10 options: alloy, ash, ballad, coral, echo, sage, shimmer, verse, marin, cedar)
  - Translation instructions via system prompt

**WebRTC Peer Connection** (`useRealtimeTranscription.ts` and `useTranslatedVoice.ts`):
- Establishes a WebRTC peer connection directly to OpenAI's servers
- Sends your audio via RTP (Real-time Transport Protocol)
- Receives translated audio back through the same connection
- Uses a data channel for receiving transcription events

#### 3. **Two Translation Modes**

**Caption-Only Mode** (Voice Translation disabled):
- Your original audio is streamed to viewers unchanged
- Only the captions are translated in real-time
- Faster processing, lower latency
- Good for accessibility or when you want viewers to hear your actual voice

**Voice Translation Mode** (Voice Translation enabled):
- Your speech is translated to synthesized speech in the target language
- Both translated audio AND translated captions are generated
- You hear the translated voice locally (monitoring)
- Viewers receive the translated audio stream
- Higher latency (~500ms-1s) due to speech synthesis

#### 4. **Translation Pipeline**

When you speak, the following happens:

1. **Speech Detection**: OpenAI's server-side VAD (Voice Activity Detection) detects when you start/stop speaking

2. **Transcription**: Your speech is transcribed in the source language

3. **Translation**: The system sends your transcription to GPT-4 with instructions like:
   ```
   Translate the following German text to English:
   [Your German speech transcription]
   ```

4. **Response Generation**:
   - **Text Mode**: Receives `response.text.delta` events with translated text chunks
   - **Voice Mode**: Also receives synthesized audio via WebRTC audio track (`ontrack` event)

5. **Real-time Streaming**:
   - Text appears as live captions on your video
   - Audio (original or translated) is mixed into the stream

#### 5. **Caption Overlay System**

**Canvas Composition** (`StreamCompositor.tsx`):
- Creates an HTML5 canvas that draws:
  - Your webcam video feed (background)
  - Live caption text overlay (bottom third)
- Renders at 30 FPS for smooth playback
- Generates a new MediaStream from the canvas

**Caption Display** (`CaptionOverlay.tsx`):
- Shows both completed transcript and partial (in-progress) text
- Word-wrapping and styling for readability
- Auto-scrolling as new text arrives

#### 6. **WebRTC Broadcasting**

**Broadcaster** (`useWebRTCBroadcaster.ts`):
- Creates offers for viewers to connect
- Manages ICE candidates for NAT traversal
- Sends the composited video+audio stream to multiple viewers simultaneously
- Uses in-memory session management (persisted to `.webrtc-sessions.json` in dev)

**Viewer** (`useWebRTCViewer.ts`):
- Connects to broadcaster's stream
- Receives and displays the video with embedded captions
- Plays the audio (original or translated voice)

#### 7. **Data Flow Example**

**Example: German → English Translation with Voice**

```
1. You speak: "Guten Morgen, wie geht es Ihnen?"
   ↓
2. Audio sent to OpenAI via WebRTC data channel
   ↓
3. OpenAI detects speech, transcribes: "Guten Morgen, wie geht es Ihnen?"
   ↓
4. GPT-4 translates: "Good morning, how are you?"
   ↓
5. Two things happen simultaneously:
   a) Text delta events → Caption overlay: "Good morning, how are you?"
   b) Audio synthesis → Translated voice speaks: "Good morning, how are you?"
   ↓
6. Canvas compositor combines:
   - Your video feed
   - Caption overlay with "Good morning, how are you?"
   ↓
7. WebRTC sends to viewers:
   - Composited video stream
   - Translated audio stream (English voice)
```

### Key Technical Components

#### `useRealtimeTranscription.ts`
- Manages connection to OpenAI for text transcription/translation
- Handles WebRTC peer connection lifecycle
- Processes incoming text delta events
- Returns: `transcript`, `partialTranscript`, `isConnected`, etc.

#### `useTranslatedVoice.ts`
- Extends transcription with voice synthesis
- Receives translated audio via WebRTC `ontrack` event
- Creates MediaStream from translated audio
- Plays audio locally for monitoring
- Returns: `translatedAudioStream` for streaming to viewers

#### `/api/session` Endpoint
- Server-side only (protects API key)
- Creates OpenAI ephemeral session tokens
- Configures session with:
  ```javascript
  {
    modalities: ['text', 'audio'],  // or just ['text'] for caption-only
    input_audio_format: 'pcm16',
    output_audio_format: 'pcm16',
    voice: 'alloy',  // or other voice options
    instructions: "Translate [source] to [target]...",
    turn_detection: { type: 'server_vad' }
  }
  ```

### Performance Characteristics

**Latency**:
- Caption-only mode: ~200-500ms from speech to caption
- Voice translation mode: ~500ms-1.5s from speech to translated audio
- WebRTC streaming: ~50-100ms local network, ~200-500ms over internet

**Quality**:
- Supports 55+ languages (any-to-any translation)
- Natural-sounding voices with prosody and emotion
- Context-aware translation (not word-for-word)

**Limitations**:
- Requires constant internet connection
- OpenAI API costs per audio minute
- Self-signed certs require browser security exceptions
- WebRTC may require port forwarding for external viewers

---

## Troubleshooting

### Common Issues

**"Permission denied" errors**:
- Ensure you're accessing via HTTPS (not HTTP)
- Check browser permissions for camera/microphone
- Try a different browser if blocked

**"Failed to create session" errors**:
- Verify your `.env.local` file contains a valid OpenAI API key
- Check that the key has access to the Realtime API
- Restart the dev server after adding the key

**Viewers can't connect**:
- Ensure both broadcaster and viewers are on the same network
- Check firewall settings (allow port 3001)
- Try using IP address instead of localhost

**No translated audio**:
- Ensure "Enable Voice Translation" is checked
- Verify source and target languages are different
- Check browser console for WebRTC errors
- Try refreshing the page

---

## Additional Resources

- **OpenAI Realtime API Docs**: https://platform.openai.com/docs/guides/realtime
- **WebRTC Documentation**: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
- **Next.js Documentation**: https://nextjs.org/docs

---

## Project Structure

```
webrtc-captions/
├── app/
│   ├── api/
│   │   ├── session/route.ts        # OpenAI session creation
│   │   ├── webrtc/route.ts         # WebRTC signaling server
│   │   └── stream/[id]/route.ts    # Stream endpoint
│   ├── components/
│   │   ├── WebcamCapture.tsx       # Camera/mic capture
│   │   ├── CaptionOverlay.tsx      # Caption display
│   │   ├── StreamCompositor.tsx    # Video + caption composition
│   │   ├── WebRTCControls.tsx      # Broadcasting controls
│   │   ├── LanguageSelector.tsx    # Language selection UI
│   │   └── VoiceTranslationControls.tsx  # Voice options
│   ├── hooks/
│   │   ├── useRealtimeTranscription.ts   # OpenAI transcription
│   │   ├── useTranslatedVoice.ts         # Voice synthesis
│   │   ├── useWebRTCBroadcaster.ts       # Broadcasting
│   │   └── useWebRTCViewer.ts            # Viewing streams
│   ├── page.tsx                    # Main broadcaster page
│   └── viewer/page.tsx             # Viewer page
├── server.js                       # HTTPS development server
├── package.json                    # Dependencies
└── .env.local                      # Your OpenAI API key (create this)
```

---

**Questions?** Check the browser console for detailed logs - all major events are logged with emoji prefixes for easy filtering.
