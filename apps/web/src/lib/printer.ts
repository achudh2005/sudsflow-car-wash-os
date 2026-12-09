import type { ThermalPaperWidth } from '@sudsflow/shared';
import { shareOrDownloadTextFile } from './native';

export interface SavedPrinterConfig {
  id: string;
  name: string;
  paperWidth: ThermalPaperWidth;
  pairedAt: string;
}

export interface QueuedPrintJob {
  id: string;
  title: string;
  previewText: string;
  bytesBase64: string;
  createdAt: string;
}

const PRINTER_STORAGE_KEY = 'sudsflow_thermal_printer_v1';
const PRINT_QUEUE_KEY = 'sudsflow_print_queue_v1';

// Common ESC/POS BLE printer service UUIDs
const BLE_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function getSavedPrinter(): SavedPrinterConfig | null {
  try {
    if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return null;
    const raw = localStorage.getItem(PRINTER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedPrinterConfig) : null;
  } catch {
    return null;
  }
}

export function savePrinterConfig(config: SavedPrinterConfig): void {
  if (typeof localStorage === 'undefined' || typeof localStorage.setItem !== 'function') return;
  localStorage.setItem(PRINTER_STORAGE_KEY, JSON.stringify(config));
}

export function clearSavedPrinter(): void {
  if (typeof localStorage === 'undefined' || typeof localStorage.removeItem !== 'function') return;
  localStorage.removeItem(PRINTER_STORAGE_KEY);
}

export function getPrintQueue(): QueuedPrintJob[] {
  try {
    if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') return [];
    const raw = localStorage.getItem(PRINT_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedPrintJob[]) : [];
  } catch {
    return [];
  }
}

export function enqueuePrintJob(title: string, previewText: string, bytes: Uint8Array): QueuedPrintJob {
  const job: QueuedPrintJob = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    previewText,
    bytesBase64: bytesToBase64(bytes),
    createdAt: new Date().toISOString(),
  };
  const next = [...getPrintQueue(), job];
  if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
    localStorage.setItem(PRINT_QUEUE_KEY, JSON.stringify(next));
  }
  return job;
}

export function clearPrintQueue(): void {
  if (typeof localStorage === 'undefined' || typeof localStorage.removeItem !== 'function') return;
  localStorage.removeItem(PRINT_QUEUE_KEY);
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

interface BluetoothNavigator extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<{ id: string; name?: string; gatt?: { connect: () => Promise<{ getPrimaryServices: () => Promise<Array<{ getCharacteristics: () => Promise<Array<{ properties?: { write?: boolean; writeWithoutResponse?: boolean }; writeValue: (v: Uint8Array) => Promise<void> }>> }>> }> } }>;
  };
}

let activeDevice: Awaited<ReturnType<NonNullable<BluetoothNavigator['bluetooth']>['requestDevice']>> | null = null;

export async function scanAndPairBluetoothPrinter(
  paperWidth: ThermalPaperWidth,
): Promise<{ ok: true; config: SavedPrinterConfig } | { ok: false; message: string }> {
  const nav = navigator as BluetoothNavigator;
  if (!nav.bluetooth) {
    return {
      ok: false,
      message:
        'Bluetooth printing is not supported in this browser. Use Android/iOS app or Chrome on desktop/Android, or fall back to PDF share.',
    };
  }
  try {
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_PRINTER_SERVICES,
    });
    activeDevice = device;
    const config: SavedPrinterConfig = {
      id: device.id,
      name: device.name || 'Thermal Printer',
      paperWidth,
      pairedAt: new Date().toISOString(),
    };
    savePrinterConfig(config);
    return { ok: true, config };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Bluetooth pairing cancelled or failed.',
    };
  }
}

async function sendBytesToActiveBleDevice(bytes: Uint8Array): Promise<boolean> {
  if (!activeDevice?.gatt) return false;
  const server = await activeDevice.gatt.connect();
  const services = await server.getPrimaryServices();
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    const writable = chars.find(
      (c) => c.properties?.write || c.properties?.writeWithoutResponse,
    );
    if (writable) {
      // Chunk at 20 bytes for BLE MTU compatibility
      for (let i = 0; i < bytes.length; i += 20) {
        await writable.writeValue(bytes.slice(i, i + 20));
      }
      return true;
    }
  }
  return false;
}

export async function printEscPosOrQueue(input: {
  title: string;
  filename: string;
  previewText: string;
  bytes: Uint8Array;
}): Promise<{ printed: boolean; queued: boolean; message: string }> {
  try {
    const sent = await sendBytesToActiveBleDevice(input.bytes);
    if (sent) {
      return { printed: true, queued: false, message: 'Sent to thermal printer.' };
    }
  } catch {
    // Fall through to queue/fallback
  }

  if (!navigator.onLine) {
    enqueuePrintJob(input.title, input.previewText, input.bytes);
    return {
      printed: false,
      queued: true,
      message: 'Printer unreachable offline — queued for retry.',
    };
  }

  enqueuePrintJob(input.title, input.previewText, input.bytes);
  return {
    printed: false,
    queued: true,
    message: 'No live Bluetooth printer connected. Job queued — use PDF/Share fallback below.',
  };
}

export async function flushPrintQueue(): Promise<{ flushed: number; remaining: number }> {
  const queue = getPrintQueue();
  let flushed = 0;
  const remaining: QueuedPrintJob[] = [];
  for (const job of queue) {
    try {
      const ok = await sendBytesToActiveBleDevice(base64ToBytes(job.bytesBase64));
      if (ok) {
        flushed += 1;
      } else {
        remaining.push(job);
      }
    } catch {
      remaining.push(job);
    }
  }
  if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
    localStorage.setItem(PRINT_QUEUE_KEY, JSON.stringify(remaining));
  }
  return { flushed, remaining: remaining.length };
}

export async function fallbackSharePrintText(filename: string, previewText: string, title: string) {
  await shareOrDownloadTextFile({
    filename,
    content: previewText,
    mimeType: 'text/plain',
    title,
  });
}
