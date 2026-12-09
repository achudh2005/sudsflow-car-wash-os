import { useState, type ChangeEvent } from 'react';
import { parseScannedPlateText, type PlateScanCandidate } from '@sudsflow/shared';
import { captureVehiclePhotoDataUrl, isNativeApp } from '../../lib/native';
import { Badge, Button, Input, Modal } from './ui';

export function PlateScannerModal({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (plate: string, photoDataUrl?: string) => void;
}) {
  const [scanning, setScanning] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | undefined>();
  const [ocrText, setOcrText] = useState('');
  const [candidates, setCandidates] = useState<PlateScanCandidate[]>([]);
  const [selectedPlate, setSelectedPlate] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const analyzeOcrText = (text: string) => {
    setOcrText(text);
    const parsed = parseScannedPlateText(text);
    setCandidates(parsed.candidates);
    if (parsed.bestMatch) {
      setSelectedPlate(parsed.bestMatch);
      setStatusMsg(
        parsed.candidates[0]?.valid
          ? `Detected ${parsed.bestMatch} (${Math.round((parsed.candidates[0]?.confidence ?? 0.9) * 100)}% confidence)`
          : 'Low confidence — tap a suggestion or edit before confirming.',
      );
    } else {
      setStatusMsg('Could not isolate a full plate. Enter or edit the text below.');
    }
  };

  const runImageOcr = async (dataUrl: string) => {
    setPhotoPreview(dataUrl);
    setScanning(true);
    setStatusMsg('Reading number plate...');
    try {
      const modName = 'tesseract.js';
      const tesseract = (await import(/* @vite-ignore */ modName)) as {
        recognize?: (img: string, lang: string) => Promise<{ data?: { text?: string } }>;
      };
      if (typeof tesseract.recognize === 'function') {
        const res = await tesseract.recognize(dataUrl, 'eng');
        analyzeOcrText(res.data?.text ?? '');
      } else {
        setStatusMsg('Photo captured. Enter or paste plate text to format & validate.');
      }
    } catch {
      setStatusMsg('On-device OCR unavailable in this browser. Photo saved — enter or confirm plate below.');
    } finally {
      setScanning(false);
    }
  };

  const handleNativeCapture = async () => {
    setScanning(true);
    try {
      const dataUrl = await captureVehiclePhotoDataUrl();
      if (dataUrl) {
        await runImageOcr(dataUrl);
      } else {
        setStatusMsg('Camera permission denied or cancelled.');
      }
    } finally {
      setScanning(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void runImageOcr(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <Modal open={open} onClose={onClose} title="Scan Vehicle Number Plate">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {isNativeApp() ? (
            <Button type="button" loading={scanning} onClick={() => void handleNativeCapture()}>
              Open Camera Scanner
            </Button>
          ) : (
            <label className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-2xl bg-[var(--sf-accent)] text-[var(--sf-accent-contrast)] font-medium text-sm cursor-pointer">
              Capture / Upload Plate Photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          )}
        </div>

        {photoPreview && (
          <img
            src={photoPreview}
            alt="Captured vehicle plate"
            className="w-full max-h-40 object-cover rounded-xl border border-[var(--sf-border)]"
          />
        )}

        <Input
          label="Recognized OCR Text (editable)"
          value={ocrText}
          onChange={(e) => analyzeOcrText(e.target.value)}
          placeholder="e.g. KL 05 AB 1234 or two-line text"
        />

        {statusMsg && <p className="text-xs text-[var(--sf-text-muted)]">{statusMsg}</p>}

        {candidates.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--sf-text-muted)]">
              Tap candidate or O/0 · I/1 · B/8 fix
            </div>
            <div className="flex flex-wrap gap-2">
              {candidates.map((c) => (
                <div key={c.plate} className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPlate(c.formatted)}
                    className={`min-h-[40px] px-3 rounded-xl border font-mono text-xs font-bold cursor-pointer ${
                      selectedPlate === c.formatted
                        ? 'border-[var(--sf-accent)] bg-[var(--sf-aqua-glow)]'
                        : 'border-[var(--sf-border)]'
                    }`}
                  >
                    {c.formatted}{' '}
                    <Badge variant={c.valid ? 'mint' : 'gold'}>
                      {Math.round(c.confidence * 100)}%
                    </Badge>
                  </button>
                  {c.confusionAlternatives.map((alt) => (
                    <button
                      key={alt}
                      type="button"
                      onClick={() => setSelectedPlate(alt)}
                      className="min-h-[40px] px-2.5 rounded-xl border border-dashed border-[var(--sf-border)] font-mono text-xs cursor-pointer"
                    >
                      Try {alt}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        <Input
          label="Confirm Plate Number"
          value={selectedPlate}
          onChange={(e) => setSelectedPlate(e.target.value.toUpperCase())}
          placeholder="KL 05 AB 1234"
        />

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!selectedPlate.trim()}
            onClick={() => {
              onConfirm(selectedPlate.trim(), photoPreview);
              onClose();
            }}
          >
            Use This Plate
          </Button>
        </div>
      </div>
    </Modal>
  );
}
