const exhaustedModels = new Set<string>();

export function resolvePhaseModel(
  phase: 'chat' | 'code',
  env: Record<string, string | undefined> = process.env
): string {
  if (phase === 'chat') {
    return env.LIVE_MODEL_CHAT || 'gemini-4-live';
  } else {
    return env.LIVE_MODEL || 'gemini-live-1';
  }
}

export function getFallbackLiveModel(model: string): string | null {
  if (model === 'gemini-live-1') return 'gemini-4-live';
  if (model === 'gemini-4-live') return 'gemini-live-1';
  return null;
}

export function isQuota1011Close(code: unknown, reasonOrMsg = ''): boolean {
  return Number(code) === 1011 || /\b1011\b|quota|resource[_ ]exhausted/i.test(String(reasonOrMsg));
}

export function activateStickyFallback(failedModel: string): string | null {
  exhaustedModels.add(failedModel);
  const fallback = getFallbackLiveModel(failedModel);
  if (fallback && !exhaustedModels.has(fallback)) {
    return fallback;
  }
  return null;
}

export function getEffectiveLiveModel(requestedModel: string): string {
  if (exhaustedModels.has(requestedModel)) {
    const fallback = getFallbackLiveModel(requestedModel);
    if (fallback && !exhaustedModels.has(fallback)) {
      return fallback;
    }
  }
  return requestedModel;
}

export function resetLiveModelFallback(): void {
  exhaustedModels.clear();
}

const hasRealText = (t: unknown) => stripLiveControlTags(typeof t === 'string' ? t : '').trim().length > 0;
export function shouldResetIdleTimer(msg: any, delta = ''): boolean {
  if (hasRealText(delta)) return true;
  if (hasRealText(msg?.serverContent?.outputTranscription?.text)) return true;
  if (Boolean(msg?.serverContent?.modelTurn?.parts?.some((p: any) => hasRealText(p?.text)))) return true;
  if (msg?.serverContent?.generationComplete === true) return true;
  return false;
}

export function shouldResetReconnectAttempts(msg: any, delta = ''): boolean {
  if (shouldResetIdleTimer(msg, delta)) return true;
  if (Boolean(msg?.toolCall?.functionCalls?.length)) return true;
  return false;
}

export function stripLiveControlTags(text: string): string {
  return (text || '').replace(/<\/?s>|<ctrl\d+>/gi, '');
}

export type CodeReviewModelRole = 'fas3_narrow' | 'pre_lock' | 'five_why_ch1' | 'five_why_ch2' | 'fas3_broad';

export function resolveCodeReviewModel(
  role: CodeReviewModelRole,
  env: Record<string, string | undefined> = process.env
): string {
  const isCodeRole = role === 'five_why_ch2' || role === 'fas3_broad';
  return resolvePhaseModel(isCodeRole ? 'code' : 'chat', env);
}
