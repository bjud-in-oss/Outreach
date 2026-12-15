import { describe, it, expect } from 'vitest';
import { WalEntrySchema } from '../contracts/walSchema';
import { TransientRingBuffer } from '../engine/transientRingBuffer';

describe('TCK-070: TransientRingBuffer and WalEntrySchema', () => {
  describe('WalEntrySchema Extensions', () => {
    it('should accept valid parent_seq and portRelation', () => {
      const validEntry = {
        sequenceNumber: 1,
        entryHash: 'hash1',
        previousHash: 'prev0',
        timestamp: new Date().toISOString(),
        status: 'COMMITTED',
        envelope: {
          eventId: 'evt-1',
          eventType: 'TEST_EVENT',
          timestamp: new Date().toISOString(),
          origin: { nodeId: 'node-1', channelId: 'chan-1' },
          payload: {},
        },
        parent_seq: 42,
        portRelation: 'child-of-42',
      };

      const result = WalEntrySchema.safeParse(validEntry);
      expect(result.success).toBe(true);
    });

    it('should reject invalid parent_seq (negative or float)', () => {
      const baseEntry = {
        sequenceNumber: 1,
        entryHash: 'hash1',
        previousHash: 'prev0',
        timestamp: new Date().toISOString(),
        status: 'COMMITTED',
        envelope: {
          eventId: 'evt-1',
          eventType: 'TEST_EVENT',
          timestamp: new Date().toISOString(),
          origin: { nodeId: 'node-1', channelId: 'chan-1' },
          payload: {},
        },
      };

      const resultNegative = WalEntrySchema.safeParse({ ...baseEntry, parent_seq: -1 });
      expect(resultNegative.success).toBe(false);

      const resultFloat = WalEntrySchema.safeParse({ ...baseEntry, parent_seq: 1.5 });
      expect(resultFloat.success).toBe(false);
    });
  });

  describe('TransientRingBuffer Crash Dump Serialization', () => {
    it('should serialize crash dump to JSON string without filesystem I/O', () => {
      const buffer = new TransientRingBuffer(3);
      
      const diagEntry = {
        id: 'diag-1',
        type: 'DIAGNOSTIC_LOG',
        timestamp: new Date().toISOString(),
        data: { message: 'test diagnostic' },
      };
      
      buffer.push(diagEntry);

      const serialized = buffer.serializeCrashDump();
      expect(typeof serialized).toBe('string');
      
      const parsed = JSON.parse(serialized);
      expect(parsed.count).toBe(1);
      expect(parsed.entries[0].id).toBe('diag-1');

      const writeResult = buffer.writeCrashDump();
      expect(writeResult).toBe(serialized);
    });
  });
});
