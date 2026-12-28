// bidiLiveModelPolicy.ts
import { stripLiveControlTags } from './bidiLiveSessionHelper';

let stickyExhaustedPrimary = false;
let stickyExhaustedFallback = false;

export function isQuota1011Error(err: unknown): boolean {
  if (!err) return false;
  const errStr = String(err);
  const code = (err as any)?.code;
  if (code === 1011 || code === '1011') return true;
  return /\b1011\b|quota|resource[_ ]exhausted/i.test(errStr);
}

export function activateStickyFallback(
  failedModel: string,
  primaryModel = 'gemini-live-1',
  fallbackModel = 'gemini-4-live'
): string | null {
  if (failedModel === primaryModel) {
    stickyExhaustedPrimary = true;
  } else if (failedModel === fallbackModel) {
    stickyExhaustedFallback = true;
  } else {
    stickyExhaustedFallback = true;
  }

  if (stickyExhaustedPrimary && stickyExhaustedFallback) {
    return null;
  }

  if (failedModel === primaryModel) {
    return !stickyExhaustedFallback ? fallbackModel : null;
  } else {
    return !stickyExhaustedPrimary ? primaryModel : null;
  }
}

export function getEffectiveLiveModel(
  requestedModel: string,
  primaryModel = 'gemini-live-1',
  fallbackModel = 'gemini-4-live'
): string {
  if (stickyExhaustedPrimary && stickyExhaustedFallback) {
    return fallbackModel;
  }

  if (requestedModel === primaryModel) {
    if (stickyExhaustedPrimary) {
      return !stickyExhaustedFallback ? fallbackModel : primaryModel;
    }
  } else if (requestedModel === fallbackModel) {
    if (stickyExhaustedFallback) {
      return !stickyExhaustedPrimary ? primaryModel : fallbackModel;
    }
  } else {
    if (stickyExhaustedPrimary && !stickyExhaustedFallback) {
      return fallbackModel;
    }
  }
  return requestedModel;
}

export function resetLiveModelFallback(): void {
  stickyExhaustedPrimary = false;
  stickyExhaustedFallback = false;
}

export function shouldResetIdleTimer(msg: any, delta?: string): boolean {
  if (!msg) return false;
  
  if (msg.setupComplete || (msg.parts && msg.parts.length === 1 && msg.parts[0].inlineData)) {
    return false;
  }
  if (msg.serverContent && msg.serverContent.setupComplete) {
    return false;
  }

  if (delta !== undefined) {
    const cleanedDelta = stripLiveControlTags(delta);
    if (cleanedDelta.trim().length > 0) {
      return true;
    }
  }

  const sc = msg.serverContent;
  if (sc) {
    if (sc.outputTranscription && sc.outputTranscription.text) {
      const cleanedTrans = stripLiveControlTags(String(sc.outputTranscription.text));
      if (cleanedTrans.trim().length > 0) {
        return true;
      }
    }
    if (sc.modelTurn && Array.isArray(sc.modelTurn.parts)) {
      for (const part of sc.modelTurn.parts) {
        if (part.text && part.thought !== true) {
          const cleanedPart = stripLiveControlTags(String(part.text));
          if (cleanedPart.trim().length > 0) {
            return true;
          }
        }
      }
    }
    if (sc.generationComplete === true) {
      return true;
    }
  }

  return false;
}
