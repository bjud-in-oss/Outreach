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
  const thinkingLevel = override?.overrideThinkingLevel || config.thinkingLevel || 'MINIMAL';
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
