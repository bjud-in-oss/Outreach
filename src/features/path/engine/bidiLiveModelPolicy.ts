// bidiLiveModelPolicy.ts

let stickyExhausions: Record<string, boolean> = {};

export function isQuota1011Error(err: unknown): boolean {
  if (!err) return false;
  const errStr = String(err);
  const code = (err as any)?.code;
  if (code === 1011 || code === '1011') return true;
  return /\b1011\b|quota|resource[_ ]exhausted/i.test(errStr);
}

export function activateStickyFallback(
  failedModelOverride?: string,
  primaryModel = 'gemini-live-1',
  fallbackModel = 'gemini-4-live'
): string | null {
  const primary = primaryModel || 'gemini-live-1';
  const fallback = fallbackModel || 'gemini-4-live';

  if (failedModelOverride) {
    stickyExhausions[failedModelOverride] = true;
  }

  const exhausted = Object.keys(stickyExhausions);
  if (exhausted.length >= 2 && primaryModel === 'gemini-live-1') {
    return null;
  }

  const isPrimaryExhausted = Boolean(stickyExhausions[primary] || exhausted.includes(primary));
  const isFallbackExhausted = Boolean(stickyExhausions[fallback] || exhausted.includes(fallback));

  if (failedModelOverride === primary) {
    if (isFallbackExhausted && primaryModel === 'gemini-live-1') return null;
    return fallback;
  }

  if (failedModelOverride === fallback) {
    if (isPrimaryExhausted && primaryModel === 'gemini-live-1') return null;
    return primary;
  }

  if (isPrimaryExhausted) {
    return fallback;
  }
  if (isFallbackExhausted) {
    return primary;
  }

  return fallback;
}

export function getEffectiveLiveModel(
  requestedModel: string,
  primaryModel = 'gemini-live-1',
  fallbackModel = 'gemini-4-live'
): string {
  const primary = primaryModel || 'gemini-live-1';
  const fallback = fallbackModel || 'gemini-4-live';

  const exhausted = Object.keys(stickyExhausions);
  if (exhausted.length >= 2) {
    return fallback;
  }

  const isPrimaryExhausted = Boolean(stickyExhausions[primary] || exhausted.includes(primary));
  const isFallbackExhausted = Boolean(stickyExhausions[fallback] || exhausted.includes(fallback));

  if (isPrimaryExhausted) {
    return fallback;
  }

  if (isFallbackExhausted && requestedModel === fallback) {
    return primary;
  }

  if (exhausted.includes(requestedModel)) {
    if (requestedModel !== fallback && !isFallbackExhausted) return fallback;
    if (requestedModel !== primary && !isPrimaryExhausted) return primary;
  }

  return requestedModel;
}

export function resetLiveModelFallback(): void {
  stickyExhausions = {};
}

export function shouldResetIdleTimer(msg: any, delta?: string): boolean {
  if (!msg) return false;
  
  // false for setupComplete and pure inlineData
  if (msg.setupComplete || (msg.parts && msg.parts.length === 1 && msg.parts[0].inlineData)) {
    return false;
  }
  if (msg.serverContent && msg.serverContent.setupComplete) {
    return false;
  }

  // true for non-empty delta, outputTranscription.text, modelTurn.parts[].text or generationComplete === true
  if (delta && delta.trim().length > 0) {
    return true;
  }

  const sc = msg.serverContent;
  if (sc) {
    if (sc.outputTranscription && sc.outputTranscription.text && sc.outputTranscription.text.trim().length > 0) {
      return true;
    }
    if (sc.modelTurn && Array.isArray(sc.modelTurn.parts)) {
      for (const part of sc.modelTurn.parts) {
        if (part.text && part.text.trim().length > 0) {
          return true;
        }
      }
    }
    if (sc.generationComplete === true) {
      return true;
    }
  }

  return false;
}
