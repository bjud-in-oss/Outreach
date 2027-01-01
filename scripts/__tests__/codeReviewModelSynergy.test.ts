import { describe, it, expect } from 'vitest';
import { resolveCodeReviewModel } from '../lib/liveModelPolicy.js';
import { createPreLockReviewSessionConfig } from '../lib/fas2TestReview.js';
import { createBroadFas3ReviewSessionConfig } from '../lib/fas3Review.js';
import { resolveDiagnosticsChannelModels } from '../lib/channelRunner.js';

describe('Synergi: 5-rolls modellrouting (kvotsnål chat + bindande code-slutdom)', () => {
  it('1. resolveCodeReviewModel ger chat för fas3_narrow/pre_lock/five_why_ch1 och code för five_why_ch2/fas3_broad', () => {
    const defaults = {};
    expect(resolveCodeReviewModel('fas3_narrow', defaults)).toBe('gemini-4-live');
    expect(resolveCodeReviewModel('pre_lock', defaults)).toBe('gemini-4-live');
    expect(resolveCodeReviewModel('five_why_ch1', defaults)).toBe('gemini-4-live');
    expect(resolveCodeReviewModel('five_why_ch2', defaults)).toBe('gemini-live-1');
    expect(resolveCodeReviewModel('fas3_broad', defaults)).toBe('gemini-live-1');

    const custom = { LIVE_MODEL_CHAT: 'custom-chat', LIVE_MODEL: 'custom-code' };
    expect(resolveCodeReviewModel('pre_lock', custom)).toBe('custom-chat');
    expect(resolveCodeReviewModel('five_why_ch1', custom)).toBe('custom-chat');
    expect(resolveCodeReviewModel('five_why_ch2', custom)).toBe('custom-code');
    expect(resolveCodeReviewModel('fas3_broad', custom)).toBe('custom-code');
  });

  it('2. Pre-Lock, Fas 3 Steg 2 och 5-Varför (Kanal 1 & 2) delar samma SSOT-policy', () => {
    const env = { LIVE_MODEL_CHAT: 'chat-x', LIVE_MODEL: 'code-y' };
    const preLockCfg = createPreLockReviewSessionConfig({}, env);
    const broadCfg = createBroadFas3ReviewSessionConfig({}, env);
    const diagModels = resolveDiagnosticsChannelModels(env);

    expect(preLockCfg.model).toBe('chat-x');
    expect(preLockCfg.thinkingLevel).toBe('MINIMAL');
    expect(broadCfg.model).toBe('code-y');
    expect(broadCfg.thinkingLevel).toBe('MINIMAL');
    expect(diagModels).toEqual({ ch1Model: 'chat-x', ch2Model: 'code-y' });
  });
});
