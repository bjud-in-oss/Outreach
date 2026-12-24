import { BidiLiveAdapterConfig, ThinkingLevel } from '../contracts/pathSchema';
import { CompiledPrompt } from '../contracts/pathSchema';

export function buildLiveConnectOptions(
  config: BidiLiveAdapterConfig,
  prompt: CompiledPrompt,
  override?: {
    forceBlockingTools?: boolean;
    overrideThinkingLevel?: ThinkingLevel;
  }
) {
  const model = config.model || 'gemini-live-1';
  const effectiveThinkingLevel = override?.overrideThinkingLevel ?? config.thinkingLevel ?? 'MINIMAL';
  const instructionText = config.systemInstruction || prompt.systemPrompt || prompt.systemInstruction || prompt.renderedContent || prompt.instructions || '';

  const configObj: Record<string, any> = {
    responseModalities: config.modality === 'TEXT' ? ['TEXT'] : ['AUDIO', 'TEXT'],
  };

  if (config.modality !== 'TEXT') {
    configObj.outputAudioTranscription = { enabled: true };
  }

  const copyTool = (tool: any) => {
    const cloned = JSON.parse(JSON.stringify(tool));
    const isSnake = cloned && Array.isArray(cloned.function_declarations);
    const targetDecls = isSnake ? cloned.function_declarations : (cloned?.functionDeclarations || []);
    
    if (cloned && Array.isArray(targetDecls)) {
      let behavior: string | undefined = undefined;
      if (override?.forceBlockingTools) {
        behavior = 'BLOCKING';
      } else if (effectiveThinkingLevel !== 'MINIMAL') {
        behavior = 'NON_BLOCKING';
      }

      const updated = targetDecls.map((decl: any) => {
        const d = { ...decl };
        if (behavior !== undefined) {
          d.behavior = behavior;
        } else {
          delete d.behavior;
        }
        return d;
      });
      if (isSnake) {
        cloned.function_declarations = updated;
      } else {
        cloned.functionDeclarations = updated;
      }
    }
    return cloned;
  };

  if (effectiveThinkingLevel !== 'MINIMAL') {
    configObj.thinkingConfig = {
      thinkingLevel: effectiveThinkingLevel,
    };
  }

  if (config.tools && Array.isArray(config.tools)) {
    configObj.tools = config.tools.map(copyTool);
  }

  if (instructionText.trim()) {
    configObj.systemInstruction = {
      parts: [{ text: instructionText.trim() }],
    };
  }

  return {
    model,
    httpOptions: {
      apiVersion: 'v1beta',
    },
    config: configObj,
  };
}
