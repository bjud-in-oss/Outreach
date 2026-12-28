import { BidiLiveAdapterConfig, CompiledPrompt, ThinkingLevel } from '../contracts/pathSchema';

export interface LiveConnectOverride {
  forceBlockingTools?: boolean;
  overrideThinkingLevel?: ThinkingLevel;
}

export function buildLiveConnectOptions(
  config: Partial<BidiLiveAdapterConfig>,
  prompt: CompiledPrompt,
  override?: LiveConnectOverride
) {
  const model = config.model || 'gemini-live-1';
  const modality = config.modality || 'AUDIO';
  const rawThinkingLevel = override?.overrideThinkingLevel ?? prompt?.thinkingLevel ?? config?.thinkingLevel ?? 'MINIMAL';
  const thinkingLevel: ThinkingLevel = rawThinkingLevel as ThinkingLevel;
  const forceBlocking = override?.forceBlockingTools || false;

  const responseModalities = modality === 'TEXT' ? ['TEXT'] : ['AUDIO'];

  let outputAudioTranscription: Record<string, unknown> | undefined = undefined;
  if (modality === 'AUDIO') {
    outputAudioTranscription = {};
  }

  let thinkingConfig: { thinkingLevel: ThinkingLevel } | undefined = undefined;
  if (thinkingLevel !== 'MINIMAL') {
    thinkingConfig = { thinkingLevel };
  }

  const rawInstruction = prompt.systemInstruction || prompt.systemPrompt || prompt.instructions;
  let systemInstructionPayload: { parts: { text: string }[] } | undefined = undefined;
  if (rawInstruction) {
    systemInstructionPayload = {
      parts: [{ text: rawInstruction }],
    };
  }

  let clonedTools: unknown[] | undefined = undefined;
  if (config.tools && Array.isArray(config.tools)) {
    clonedTools = JSON.parse(JSON.stringify(config.tools));
    if (Array.isArray(clonedTools)) {
      for (const tool of clonedTools) {
        if (typeof tool === 'object' && tool !== null && 'functionDeclarations' in tool) {
          const fnDecls = (tool as any).functionDeclarations;
          if (Array.isArray(fnDecls)) {
            for (const decl of fnDecls) {
              if (typeof decl === 'object' && decl !== null) {
                decl.behavior = forceBlocking ? 'BLOCKING' : 'NON_BLOCKING';
              }
            }
          }
        }
      }
    }
  }

  const liveConfig: Record<string, unknown> = {
    responseModalities,
  };

  if (outputAudioTranscription !== undefined) {
    liveConfig.outputAudioTranscription = outputAudioTranscription;
  }
  if (thinkingConfig !== undefined) {
    liveConfig.thinkingConfig = thinkingConfig;
  }
  if (systemInstructionPayload !== undefined) {
    liveConfig.systemInstruction = systemInstructionPayload;
  }
  if (clonedTools !== undefined) {
    liveConfig.tools = clonedTools;
  }

  return {
    model,
    config: liveConfig,
  };
}

export function hasControlTokenInToolCall(toolCall: unknown): boolean {
  const visited = new WeakSet();

  function walk(value: unknown): boolean {
    if (value === null || typeof value !== 'object') {
      if (typeof value === 'string') {
        return /<ctrl\d+>/.test(value);
      }
      return false;
    }

    if (visited.has(value)) {
      return false;
    }
    visited.add(value);

    for (const key of Object.keys(value)) {
      if (walk((value as Record<string, unknown>)[key])) {
        return true;
      }
    }

    return false;
  }

  return walk(toolCall);
}

export function stripLiveControlTags(text: string): string {
  if (!text) {
    return '';
  }
  return text.replace(/<\/?s>|<ctrl\d+>/gi, '');
}

export function extractTextFromServerContent(serverContent: unknown): string {
  if (!serverContent || typeof serverContent !== 'object') {
    return '';
  }

  const obj = serverContent as Record<string, unknown>;

  if (
    obj.outputTranscription &&
    typeof obj.outputTranscription === 'object' &&
    'text' in obj.outputTranscription &&
    typeof (obj.outputTranscription as Record<string, unknown>).text === 'string'
  ) {
    const rawText = (obj.outputTranscription as Record<string, unknown>).text as string;
    const cleaned = stripLiveControlTags(rawText);
    if (cleaned !== '') {
      return cleaned;
    }
  }

  if (
    obj.modelTurn &&
    typeof obj.modelTurn === 'object' &&
    'parts' in obj.modelTurn &&
    Array.isArray((obj.modelTurn as Record<string, unknown>).parts)
  ) {
    const parts = (obj.modelTurn as Record<string, unknown>).parts as unknown[];
    const textSegments: string[] = [];

    for (const part of parts) {
      if (
        part &&
        typeof part === 'object' &&
        'text' in part &&
        typeof (part as Record<string, unknown>).text === 'string' &&
        (part as Record<string, unknown>).thought !== true
      ) {
        const rawPartText = (part as Record<string, unknown>).text as string;
        textSegments.push(stripLiveControlTags(rawPartText));
      }
    }

    return textSegments.join('');
  }

  return '';
}
