import { describe, it, expect } from 'vitest';
import { TransientRingBuffer } from '../engine/transientRingBuffer';
import { TransientDiagnosticEntry } from '../contracts/walSchema';

describe('TransientRingBuffer TCK-070B Determinism', () => {
  const sampleEntry: TransientDiagnosticEntry = {
    id: 'test-entry-1',
    type: 'diagnostic',
    timestamp: new Date().toISOString(),
    data: { message: 'Test message' },
  };

  it('should initialize with a valid ISO timestamp', () => {
    const buffer = new TransientRingBuffer(5);
    const snap = buffer.snapshot();
    expect(snap.timestamp).toBeTypeOf('string');
    // Verify it is a valid ISO string
    expect(new Date(snap.timestamp).getTime()).not.toBeNaN();
  });

  it('should maintain deterministic timestamp across reads without mutation', async () => {
    const buffer = new TransientRingBuffer(5);
    buffer.push(sampleEntry);
    
    const initialSnap = buffer.snapshot();
    const initialSerialized = buffer.serializeCrashDump();
    const initialWritten = buffer.writeCrashDump();

    expect(initialSnap.timestamp).toBe(sampleEntry.timestamp);
    expect(initialSerialized).toContain(sampleEntry.timestamp);
    expect(initialWritten).toBe(initialSerialized);

    // Wait to simulate passage of time
    await new Promise((resolve) => setTimeout(resolve, 25));

    const laterSnap = buffer.snapshot();
    const laterSerialized = buffer.serializeCrashDump();

    // Must be identical despite time passing
    expect(laterSnap.timestamp).toBe(initialSnap.timestamp);
    expect(laterSerialized).toBe(initialSerialized);
  });

  it('should respect overrideTimestamp and throw error on empty/whitespace override', () => {
    const buffer = new TransientRingBuffer(5);
    const customTime = new Date(Date.now() - 100000).toISOString();

    const snapWithOverride = buffer.snapshot(customTime);
    expect(snapWithOverride.timestamp).toBe(customTime);

    expect(() => buffer.snapshot('')).toThrow();
    expect(() => buffer.snapshot('   ')).toThrow();
    expect(() => buffer.serializeCrashDump('')).toThrow();
    expect(() => buffer.writeCrashDump(undefined, '   ')).toThrow();
  });

  it('should update timestamp on flush', async () => {
    const buffer = new TransientRingBuffer(5);
    buffer.push(sampleEntry);
    const snapBefore = buffer.snapshot();
    
    await new Promise((resolve) => setTimeout(resolve, 20));
    buffer.flush();

    const snapAfter = buffer.snapshot();
    expect(snapAfter.entries.length).toBe(0);
    expect(snapAfter.timestamp).not.toBe(snapBefore.timestamp);
    expect(new Date(snapAfter.timestamp).getTime()).toBeGreaterThan(new Date(snapBefore.timestamp).getTime());
  });
});
