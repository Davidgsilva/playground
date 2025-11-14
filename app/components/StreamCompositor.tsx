'use client';

import { useEffect, useRef, useCallback, useMemo } from 'react';

interface StreamCompositorProps {
  videoElement: HTMLVideoElement | null;
  transcript: string;
  partialTranscript: string;
  isStreaming: boolean;
  onStreamReady?: (stream: MediaStream) => void;
  className?: string;
}

export default function StreamCompositor({
  videoElement,
  transcript,
  partialTranscript,
  isStreaming,
  onStreamReady,
  className = '',
}: StreamCompositorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastTextRef = useRef<string>('');
  const healthCheckRef = useRef<NodeJS.Timeout | null>(null);
  const lastFrameTimeRef = useRef<number>(0);
  const onStreamReadyRef = useRef<((stream: MediaStream) => void) | undefined>(onStreamReady);

  // Update the ref when onStreamReady changes
  useEffect(() => {
    onStreamReadyRef.current = onStreamReady;
  }, [onStreamReady]);

  // Memoize full text to avoid unnecessary rerenders
  const fullText = useMemo(() => transcript + partialTranscript, [transcript, partialTranscript]);

  const drawFrame = useCallback(() => {
    if (!canvasRef.current || !videoElement || !streamRef.current) {
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Optimize canvas sizing - only resize when necessary
    const targetWidth = videoElement.videoWidth || 640;
    const targetHeight = videoElement.videoHeight || 480;
    
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }

    // Use faster composite operation for better performance
    ctx.globalCompositeOperation = 'source-over';
    
    // Clear and draw video in one operation when possible
    try {
      if (videoElement.readyState >= 2 && videoElement.videoWidth > 0) {
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    } catch (error) {
      ctx.fillStyle = 'black';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Only draw captions if we have text (avoid unnecessary operations)
    if (fullText.trim()) {
      drawCaptions(ctx, fullText, canvas.width, canvas.height);
    }

    // Update frame time and continue loop
    lastFrameTimeRef.current = Date.now();

    if (streamRef.current?.active) {
      animationFrameRef.current = requestAnimationFrame(drawFrame);
    }
  }, [videoElement, fullText]);

  const drawCaptions = useCallback((ctx: CanvasRenderingContext2D, text: string, width: number, height: number) => {
    // Optimized caption styling for better performance
    const fontSize = Math.max(16, Math.min(24, width / 30));
    const lineHeight = fontSize * 1.2;
    const padding = 20;
    const maxWidth = width - (padding * 2);
    
    // Set text properties once
    ctx.font = `bold ${fontSize}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    // Simple text wrapping for better performance
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    // Use approximate character width for faster calculation
    const avgCharWidth = fontSize * 0.6;
    const maxCharsPerLine = Math.floor(maxWidth / avgCharWidth);

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      
      if (testLine.length > maxCharsPerLine && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);

    // Only show last 2 lines for better performance
    const displayLines = lines.slice(-2);
    
    // Calculate positions
    const totalHeight = displayLines.length * lineHeight;
    const startY = height - padding - totalHeight + lineHeight;

    // Pre-calculate styles to avoid repeated assignments
    const bgStyle = 'rgba(0, 0, 0, 0.8)';
    const textStyle = 'white';

    // Draw all backgrounds first, then all text (more efficient)
    ctx.fillStyle = bgStyle;
    displayLines.forEach((line, index) => {
      const y = startY + (index * lineHeight);
      const textWidth = line.length * avgCharWidth; // Approximate width
      
      ctx.fillRect(
        (width - textWidth) / 2 - 10, 
        y - fontSize - 5, 
        textWidth + 20, 
        fontSize + 10
      );
    });
    
    // Draw all text
    ctx.fillStyle = textStyle;
    displayLines.forEach((line, index) => {
      const y = startY + (index * lineHeight);
      ctx.fillText(line, width / 2, y);
    });
  }, []);

  const startCompositing = useCallback(() => {
    if (!videoElement || !canvasRef.current || streamRef.current) {
      console.log('🎨 StartCompositing skipped:', {
        hasVideo: !!videoElement,
        hasCanvas: !!canvasRef.current,
        hasStream: !!streamRef.current
      });
      return;
    }

    try {
      const canvas = canvasRef.current;
      
      // Set initial canvas size - wait for video to have dimensions
      const initializeCanvas = () => {
        if (videoElement.videoWidth > 0 && videoElement.videoHeight > 0) {
          canvas.width = videoElement.videoWidth;
          canvas.height = videoElement.videoHeight;
        } else {
          canvas.width = 640;
          canvas.height = 480;
        }
        
        // Create stream from canvas with high frame rate for low latency
        const stream = canvas.captureStream(60); // Increased to 60 FPS for lower latency
        streamRef.current = stream;

        console.log('🎨 Canvas stream details:', {
          id: stream.id,
          active: stream.active,
          tracks: stream.getTracks().map(track => ({
            kind: track.kind,
            enabled: track.enabled,
            muted: track.muted,
            readyState: track.readyState,
            settings: track.getSettings(),
          })),
        });

        // Start drawing loop
        lastFrameTimeRef.current = Date.now();
        drawFrame();

        // Start health check to ensure animation loop doesn't stop
        healthCheckRef.current = setInterval(() => {
          const timeSinceLastFrame = Date.now() - lastFrameTimeRef.current;
          if (timeSinceLastFrame > 500 && streamRef.current?.active) { // Reduced to 500ms for faster recovery
            console.warn('🎨 Animation loop stalled, restarting...');
            if (animationFrameRef.current) {
              cancelAnimationFrame(animationFrameRef.current);
            }
            lastFrameTimeRef.current = Date.now();
            drawFrame(); // Restart the loop
          }
        }, 500); // Check every 500ms for faster detection

        // Use ref to avoid dependency issues
        if (onStreamReadyRef.current) {
          onStreamReadyRef.current(stream);
        }

        console.log('✅ Canvas-based stream compositing started with captions');
      };

      // If video has dimensions, initialize immediately
      if (videoElement.videoWidth > 0 && videoElement.videoHeight > 0) {
        initializeCanvas();
      } else {
        // Wait for video to load metadata
        const handleLoadedMetadata = () => {
          initializeCanvas();
          videoElement.removeEventListener('loadedmetadata', handleLoadedMetadata);
        };
        videoElement.addEventListener('loadedmetadata', handleLoadedMetadata);
        
        // Fallback timeout in case event doesn't fire
        setTimeout(() => {
          if (!streamRef.current) {
            videoElement.removeEventListener('loadedmetadata', handleLoadedMetadata);
            initializeCanvas();
          }
        }, 1000);
      }

    } catch (error) {
      console.error('❌ Failed to start compositing:', error);
    }
  }, [videoElement, drawFrame]); // Removed onStreamReady from deps to prevent restarts

  const stopCompositing = useCallback(() => {
    // Stop health check
    if (healthCheckRef.current) {
      clearInterval(healthCheckRef.current);
      healthCheckRef.current = null;
    }

    // Stop animation frame
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    // Stop stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
      });
      streamRef.current = null;
      console.log('✅ Compositing stopped');
    }
  }, []);

  useEffect(() => {
    // Start compositing as soon as video is ready, regardless of streaming status
    // This ensures the composite stream is always available
    if (videoElement && videoElement.readyState >= 2 && !streamRef.current) {
      console.log('🎨 Video ready, starting compositing...');
      startCompositing();
    }
    // DO NOT add cleanup here - it causes restarts on every render
  }, [videoElement?.readyState, startCompositing]);

  // Only cleanup when component unmounts completely
  useEffect(() => {
    return () => {
      console.log('🎨 StreamCompositor unmounting, cleaning up...');
      if (streamRef.current) {
        stopCompositing();
      }
    };
  }, []); // Empty dependency array - only runs on mount/unmount

  // Trigger redraw when text changes
  useEffect(() => {
    if (fullText !== lastTextRef.current) {
      lastTextRef.current = fullText;
      // Text changed - trigger immediate redraw if we're compositing
      if (streamRef.current?.active && canvasRef.current && videoElement) {
        // Force a frame update by manually calling the canvas captureStream
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Draw current frame immediately
          drawFrame();
          
          // Also request the canvas to capture this frame explicitly
          // This ensures the stream includes the new caption immediately
          try {
            const tracks = streamRef.current.getVideoTracks();
            if (tracks.length > 0) {
              if ('requestFrame' in tracks[0]) {
                (tracks[0] as any).requestFrame();
              }
            }
          } catch (error) {
            console.warn('Could not request frame update:', error);
          }
        }
      }
    }
  }, [fullText, drawFrame, videoElement]);

  return (
    <canvas
      ref={canvasRef}
      className={`hidden ${className}`}
      style={{ display: 'none' }}
    />
  );
}