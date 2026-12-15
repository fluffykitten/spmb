import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';

interface MinimalSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface MinimalSpeechRecognitionErrorEvent {
  error: string;
}

interface MinimalSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: MinimalSpeechRecognitionEvent) => void) | null;
  onerror: ((event: MinimalSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => MinimalSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface VoiceInputButtonProps {
  onTranscript: (spokenText: string) => void;
  size?: 'xs' | 'sm';
}

export const VoiceInputButton: React.FC<VoiceInputButtonProps> = ({
  onTranscript,
  size = 'xs',
}) => {
  const Ctor = getSpeechRecognitionCtor();
  const [listening, setListening] = useState(false);
  const [errorTip, setErrorTip] = useState<string | null>(null);
  const recognitionRef = useRef<MinimalSpeechRecognition | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  if (!Ctor) {
    return null;
  }

  const toggleListening = () => {
    setErrorTip(null);

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setListening(false);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'id-ID';
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal && item[0]?.transcript) {
            combined += ` ${item[0].transcript}`;
          }
        }
        const cleaned = combined.trim();
        if (cleaned) {
          onTranscriptRef.current(cleaned);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed') {
          setErrorTip('Izin mikrofon ditolak');
        } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
          setErrorTip('Dikte terhenti');
        }
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch {
      setErrorTip('Gagal memulai mikrofon');
      setListening(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggleListening}
        title={listening ? 'Hentikan dikte suara' : 'Isi catatan dengan suara (Bahasa Indonesia)'}
        className={`inline-flex items-center gap-1.5 rounded-md border font-medium transition-colors ${
          size === 'xs' ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
        } ${
          listening
            ? 'border-red-300 bg-red-50 text-red-700'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        {listening ? (
          <>
            <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse" />
            <Square className="h-3 w-3 fill-current" />
            <span>Stop Rekam</span>
          </>
        ) : (
          <>
            <Mic className="h-3 w-3" />
            <span>Dikte Suara</span>
          </>
        )}
      </button>
      {errorTip && <span className="text-[11px] text-red-600">{errorTip}</span>}
    </div>
  );
};
