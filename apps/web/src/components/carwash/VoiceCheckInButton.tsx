import { useState } from 'react';
import { parseVoiceWashCommand } from '@sudsflow/shared';
import { Button } from './ui';

interface VoiceCheckInButtonProps {
  onParsed: (result: ReturnType<typeof parseVoiceWashCommand>, rawTranscript: string) => void;
}

export function VoiceCheckInButton({ onParsed }: VoiceCheckInButtonProps) {
  const [listening, setListening] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [transcript, setTranscript] = useState('');

  const startVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };

    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      setManualOpen((v) => !v);
      return;
    }

    const recognition = new Recognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setListening(true);

    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? '';
      setTranscript(text);
      onParsed(parseVoiceWashCommand(text), text);
    };
    recognition.onerror = () => {
      setListening(false);
      setManualOpen(true);
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognition.start();
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        data-testid="voice-checkin-btn"
        onClick={startVoice}
        disabled={listening}
      >
        {listening ? 'Listening...' : 'Voice Check-In'}
      </Button>

      {manualOpen && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-700/60 bg-slate-900/70 p-2">
          <input
            type="text"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Say or type: Check in KL 05 AB 1234"
            className="flex-1 rounded bg-slate-950/60 px-2 py-1 text-xs text-slate-100 outline-none"
          />
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (!transcript.trim()) return;
              onParsed(parseVoiceWashCommand(transcript), transcript);
              setManualOpen(false);
            }}
          >
            Apply
          </Button>
        </div>
      )}
    </div>
  );
}
