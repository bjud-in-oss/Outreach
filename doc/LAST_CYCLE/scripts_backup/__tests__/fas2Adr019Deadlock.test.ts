import { describe, it, expect } from 'vitest';
import { createAdr019DeadlockTracker } from '../lib/fas2Loop.js';

describe('createAdr019DeadlockTracker', () => {
  it('(a) should throw ADR-019_DEADLOCK when ADR-019 error occurs and no code mutation happens', () => {
    const failingTool = (name: string, args: any) => {
      throw new Error('Some error mentioning ADR-019 rejection');
    };
    const tracker = createAdr019DeadlockTracker(failingTool);
    tracker.resetRound();
    expect(() => tracker.wrappedExecuteTool('some_tool', {})).toThrow('Some error mentioning ADR-019 rejection');
    expect(() => tracker.assertNoDeadlock()).toThrow('ADR-019_DEADLOCK');
  });

  it('(b) should not throw when ADR-019 error is followed by a successful apply_patch', () => {
    let callCount = 0;
    const alternatingTool = (name: string, args: any) => {
      if (callCount === 0) {
        callCount++;
        throw new Error('ADR-019 restricted access');
      }
      return 'success';
    };
    const tracker = createAdr019DeadlockTracker(alternatingTool);
    tracker.resetRound();
    expect(() => tracker.wrappedExecuteTool('save_code', { file_path: 'test.ts' })).toThrow('ADR-019 restricted access');
    const res = tracker.wrappedExecuteTool('apply_patch', { file_path: 'test.ts' });
    expect(res).toBe('success');
    expect(() => tracker.assertNoDeadlock()).not.toThrow();
  });

  it('(c) should clear ADR-019 status when resetRound is called', () => {
    const failingTool = (name: string, args: any) => {
      throw new Error('ADR-019 error');
    };
    const tracker = createAdr019DeadlockTracker(failingTool);
    tracker.resetRound();
    expect(() => tracker.wrappedExecuteTool('some_tool', {})).toThrow('ADR-019 error');
    expect(() => tracker.assertNoDeadlock()).toThrow('ADR-019_DEADLOCK');

    tracker.resetRound();
    expect(() => tracker.assertNoDeadlock()).not.toThrow();
  });
});
