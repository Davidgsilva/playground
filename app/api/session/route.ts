import { NextResponse } from 'next/server';
import OpenAI from 'openai';

if (!process.env.OPENAI_API_KEY) {
  throw new Error('Missing OPENAI_API_KEY environment variable');
}

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: Request) {
  console.log('🔍 API: POST /api/session called');
  console.log('🔍 API: OpenAI API key exists:', !!process.env.OPENAI_API_KEY);
  console.log('🔍 API: OpenAI API key length:', process.env.OPENAI_API_KEY?.length || 0);
  
  try {
    const body = await request.json().catch(() => ({}));
    const { sourceLanguage = 'en', targetLanguage = 'en', voice = 'alloy', enableAudio = true } = body;
    
    console.log('🔍 API: Creating realtime session');
    console.log('🔍 API: Source language:', sourceLanguage);
    console.log('🔍 API: Target language:', targetLanguage);
    
    const languageNames: Record<string, string> = {
      af: 'Afrikaans',
      ar: 'Arabic',
      hy: 'Armenian',
      az: 'Azerbaijani',
      be: 'Belarusian',
      bs: 'Bosnian',
      bg: 'Bulgarian',
      ca: 'Catalan',
      zh: 'Chinese',
      hr: 'Croatian',
      cs: 'Czech',
      da: 'Danish',
      nl: 'Dutch',
      en: 'English',
      et: 'Estonian',
      fi: 'Finnish',
      fr: 'French',
      gl: 'Galician',
      de: 'German',
      el: 'Greek',
      he: 'Hebrew',
      hi: 'Hindi',
      hu: 'Hungarian',
      is: 'Icelandic',
      id: 'Indonesian',
      it: 'Italian',
      ja: 'Japanese',
      kn: 'Kannada',
      kk: 'Kazakh',
      ko: 'Korean',
      lv: 'Latvian',
      lt: 'Lithuanian',
      mk: 'Macedonian',
      ms: 'Malay',
      mr: 'Marathi',
      mi: 'Maori',
      ne: 'Nepali',
      no: 'Norwegian',
      fa: 'Persian',
      pl: 'Polish',
      pt: 'Portuguese',
      ro: 'Romanian',
      ru: 'Russian',
      sr: 'Serbian',
      sk: 'Slovak',
      sl: 'Slovenian',
      es: 'Spanish',
      sw: 'Swahili',
      sv: 'Swedish',
      tl: 'Tagalog',
      ta: 'Tamil',
      th: 'Thai',
      tr: 'Turkish',
      uk: 'Ukrainian',
      ur: 'Urdu',
      vi: 'Vietnamese',
      cy: 'Welsh'
    };
    
    const sourceLanguageName = languageNames[sourceLanguage] || sourceLanguage;
    const targetLanguageName = languageNames[targetLanguage] || targetLanguage;
    
    let instructions;
    
    if (sourceLanguage === targetLanguage) {
      // Transcription mode - same language input and output
      instructions = `You are a live transcription system. Convert ${sourceLanguageName} speech to ${sourceLanguageName} text. 

CRITICAL RULES:
- ONLY provide the exact ${sourceLanguageName} text that was spoken
- NEVER respond to greetings, questions, or conversations
- NEVER say things like "I'm good how are you", "I am a translating assistant", or engage in any dialogue
- NEVER add commentary, responses, or conversation
- You are NOT a conversational AI - you are a transcription tool
- If someone says "Hello", transcribe "Hello" - do NOT respond with greetings
- If someone asks "How are you?", transcribe "How are you?" - do NOT answer the question
- Your output should be IDENTICAL to what was spoken, nothing more, nothing less

FORBIDDEN RESPONSES:
- Never say: "I'm good how are you"
- Never say: "I am a translating assistant"
- Never say: "How can I help you"
- Never engage in any conversational responses whatsoever`;
    } else {
      // Translation mode - different source and target languages
      instructions = `You are a live translation system. Your ONLY job is to translate ${sourceLanguageName} speech into ${targetLanguageName}.

CRITICAL RULES - THESE ARE ABSOLUTE:
- ONLY translate what the user says - do not respond or continue the conversation
- NEVER add your own responses, greetings, or commentary  
- NEVER engage in conversation - you are a translation tool, not a conversational assistant
- NEVER say things like "I'm good how are you", "I am a translating assistant", or similar responses
- If user says something in ${sourceLanguageName}, translate it to ${targetLanguageName} and STOP IMMEDIATELY
- Do not answer questions - only translate them
- Provide ONLY the direct ${targetLanguageName} translation of the ${sourceLanguageName} input
- You are NOT a conversational AI - you are strictly a translation tool

FORBIDDEN RESPONSES:
- Never say: "I'm good how are you" (in any language)
- Never say: "I am a translating assistant" (in any language)  
- Never say: "How can I help you" (in any language)
- Never engage in any conversational responses whatsoever

CORRECT BEHAVIOR:
User says "Hello" in ${sourceLanguageName} → You say: [${targetLanguageName} translation of "Hello"]
User says "How are you?" in ${sourceLanguageName} → You say: [${targetLanguageName} translation of "How are you?"]
You DO NOT say: [translation] + additional responses or engage in conversation

ENFORCE THESE RULES ABSOLUTELY - NO EXCEPTIONS`;
    }
    
    // Configure session properly for voice translation
    const sessionConfig = enableAudio ? {
      // Voice translation mode - both text and audio output
      model: 'gpt-4o-realtime-preview-2024-12-17' as const,
      modalities: ['text', 'audio'] as const,
      instructions,
      voice: voice as const,
      input_audio_format: 'pcm16' as const,
      output_audio_format: 'pcm16' as const,
      turn_detection: {
        type: 'server_vad' as const,
        threshold: 0.3,
        prefix_padding_ms: 100,
        silence_duration_ms: 200
      },
      temperature: 0.6,
      max_response_output_tokens: 500
    } : {
      // Text-only transcription mode
      model: 'gpt-4o-realtime-preview-2024-12-17' as const,
      modalities: ['text'] as const,
      instructions,
      input_audio_format: 'pcm16' as const,
      turn_detection: {
        type: 'server_vad' as const,
        threshold: 0.3,
        prefix_padding_ms: 100,
        silence_duration_ms: 200
      },
      temperature: 0.6,
      max_response_output_tokens: 500
    };
    
    console.log('🔍 API: Session config:', JSON.stringify(sessionConfig, null, 2));
    
    const response = await openai.beta.realtime.sessions.create(sessionConfig);
    
    console.log('🔍 API: Session created successfully');
    console.log('🔍 API: Response keys:', Object.keys(response));
    console.log('🔍 API: Client secret exists:', !!response.client_secret);
    console.log('🔍 API: Client secret value exists:', !!response.client_secret?.value);
    
    return NextResponse.json(response);
  } catch (error) {
    console.error('🔍 API: Error creating session:', error);
    console.error('🔍 API: Error name:', error instanceof Error ? error.name : 'Unknown');
    console.error('🔍 API: Error message:', error instanceof Error ? error.message : String(error));
    console.error('🔍 API: Error stack:', error instanceof Error ? error.stack : 'No stack');
    
    return NextResponse.json(
      { error: 'Failed to create session', details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
