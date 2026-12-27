import { describe, it, expect } from 'vitest';
import {
  assertFas3NoConfirmedDefect,
  exekveraForseglingsGrind,
} from '../lib/fas3Consolidation.js';

describe('Factory TDD: Fas 3-stoppbroms & förseglingsordning', () => {
  it('1. kastar FAS3_BRIST_STOPP vid bekräftad brist men släpper igenom INGEN', () => {
    expect(() =>
      assertFas3NoConfirmedDefect(
        'outerReconciliation.ts:112 använder includes("ms") i stället för lastErrorSig.',
        'TCK-067A'
      )
    ).toThrow(/FAS3_BRIST_STOPP.*TCK-067A/);

    expect(() => assertFas3NoConfirmedDefect('INGEN', 'TCK-067A')).not.toThrow();
    expect(() => assertFas3NoConfirmedDefect('Falsklarm på rad 77.\n\nINGEN.', 'TCK-067A')).not.toThrow();
  });

  it('2. stoppar VERIFIED och push vid bekräftad Fas 3-brist men loggar kritiken först', async () => {
    const events: string[] = [];
    await expect(
      exekveraForseglingsGrind({
        ticketId: 'TCK-067A',
        kritikText: 'Bekräftad fusk-kod på rad 112.',
        isMaint: false,
        recordCritique: () => events.push('record'),
        markVerified: () => events.push('verified'),
        commitAndPush: () => events.push('push'),
      })
    ).rejects.toThrow(/FAS3_BRIST_STOPP/);
    expect(events).toEqual(['record']);
  });

  it('3. kör MAINT-besiktning före VERIFIED och push, samt stoppar VERIFIED vid avbrott', async () => {
    const okOrder: string[] = [];
    await exekveraForseglingsGrind({
      ticketId: 'TCK-MAINT-092',
      kritikText: 'INGEN',
      isMaint: true,
      runMaintInspection: async () => { okOrder.push('maint'); },
      markVerified: () => okOrder.push('verified'),
      commitAndPush: () => okOrder.push('push'),
    });
    expect(okOrder).toEqual(['maint', 'verified', 'push']);

    const abortOrder: string[] = [];
    await expect(
      exekveraForseglingsGrind({
        ticketId: 'TCK-MAINT-092',
        kritikText: 'INGEN',
        isMaint: true,
        runMaintInspection: async () => {
          abortOrder.push('maint-abort');
          throw new Error('MAINT_AVBRUTEN');
        },
        markVerified: () => abortOrder.push('verified'),
        commitAndPush: () => abortOrder.push('push'),
      })
    ).rejects.toThrow(/MAINT_AVBRUTEN/);
    expect(abortOrder).toEqual(['maint-abort']);
  });
});
