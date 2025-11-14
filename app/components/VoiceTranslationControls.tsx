'use client';

interface VoiceTranslationControlsProps {
  enableVoiceTranslation: boolean;
  selectedVoice: string;
  selectedSourceLanguage: string;
  selectedTargetLanguage: string;
  onEnableVoiceTranslation: (enabled: boolean) => void;
  onVoiceChange: (voice: string) => void;
  disabled?: boolean;
}

const voices = [
  { code: 'alloy', name: 'Alloy (Neutral)' },
  { code: 'ash', name: 'Ash' },
  { code: 'ballad', name: 'Ballad' },
  { code: 'coral', name: 'Coral' },
  { code: 'echo', name: 'Echo' },
  { code: 'sage', name: 'Sage' },
  { code: 'shimmer', name: 'Shimmer' },
  { code: 'verse', name: 'Verse' },
  { code: 'marin', name: 'Marin' },
  { code: 'cedar', name: 'Cedar' },
];

export default function VoiceTranslationControls({ 
  enableVoiceTranslation,
  selectedVoice,
  selectedSourceLanguage,
  selectedTargetLanguage,
  onEnableVoiceTranslation,
  onVoiceChange,
  disabled = false
}: VoiceTranslationControlsProps) {
  const showVoiceOptions = enableVoiceTranslation && selectedSourceLanguage !== selectedTargetLanguage;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="flex items-center space-x-2">
          <input
            type="checkbox"
            checked={enableVoiceTranslation}
            onChange={(e) => onEnableVoiceTranslation(e.target.checked)}
            disabled={disabled}
            className="rounded border-gray-600 bg-gray-800 text-blue-500 focus:ring-blue-500 disabled:opacity-50"
          />
          <span className="text-sm font-medium text-gray-300">
            Enable Voice Translation
          </span>
        </label>
        <p className="text-xs text-gray-400">
          {enableVoiceTranslation 
            ? "Your voice will be translated with synthesized speech in the target language" 
            : "Only captions will be translated, original audio will be used"}
        </p>
      </div>

      {showVoiceOptions && (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-300">
            Voice Style
          </label>
          <select
            value={selectedVoice}
            onChange={(e) => onVoiceChange(e.target.value)}
            disabled={disabled}
            className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {voices.map((voice) => (
              <option key={voice.code} value={voice.code}>
                {voice.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-400">
            Choose the voice style for translated speech
          </p>
        </div>
      )}

      {enableVoiceTranslation && selectedSourceLanguage !== selectedTargetLanguage && (
        <div className="p-3 bg-blue-900/20 border border-blue-700/30 rounded-lg">
          <div className="flex items-start space-x-2">
            <div className="text-blue-400 text-sm mt-0.5">🎤</div>
            <div className="text-xs text-blue-300">
              <strong>Voice Translation Active:</strong><br/>
              • You'll hear your translated voice locally<br/>
              • Viewers will receive the translated audio<br/>
              • Captions will show translated text
            </div>
          </div>
        </div>
      )}

      {!enableVoiceTranslation && (
        <div className="p-3 bg-gray-800/50 border border-gray-600 rounded-lg">
          <div className="flex items-start space-x-2">
            <div className="text-gray-400 text-sm mt-0.5">📝</div>
            <div className="text-xs text-gray-400">
              <strong>Caption-Only Mode:</strong><br/>
              • Only text captions will be translated<br/>
              • Your original voice will be streamed<br/>
              • Viewers hear your original audio
            </div>
          </div>
        </div>
      )}
    </div>
  );
}