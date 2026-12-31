import { z } from 'zod';

export type CallableFn = (...args: any[]) => any;
export function isCallableFn(val: unknown): val is CallableFn {
  return typeof val === 'function';
}
export const CallableFnSchema = z.custom<CallableFn>(
  isCallableFn,
  'Förväntade en anropsbar funktion'
);

export const PathContextSchema = z.object({
  biljettDatum: z.string().datetime().optional(),
  aktuellFas: z.string().optional(),
  minne: z.record(z.string(), z.unknown()).optional(),
});

export const PortResultSchema = z.object({
  oppnad: z.boolean(),
  orsak: z.string().optional(),
  omvandelseKrav: z.string().optional(),
});

export const AvsiktsportOptionsSchema = z.object({
  prompter: CallableFnSchema,
  beskrivning: z.string(),
  exempel: z.string().optional(),
  biljettText: z.string().optional(),
  isMaint: z.boolean().optional(),
  ticketsIndexText: z.string().optional(),
});

export const ProvningsportOptionsSchema = z.object({
  testFilVag: z.string(),
  forvantatFel: z.string(),
  testExekverare: CallableFnSchema,
  testKod: z.string().optional(),
  virtualFiles: z.record(z.string(), z.string()).optional(),
  allowedMissingModules: z.array(z.string()).optional(),
  minTests: z.number().int().min(1).optional(),
  requiredCalls: z.array(z.string()).optional(),
});

export const FilKravSchema = z.object({
  filVag: z.string(),
  maxRader: z.number().optional(),
  kravsExport: z.boolean().optional(),
});

export const KonstruktionsportOptionsSchema = z.object({
  matris: z.array(FilKravSchema),
  inspekterare: CallableFnSchema,
  barrelVag: z.string().optional(),
  virtualFiles: z.record(z.string(), z.string()).optional(),
  targetFiles: z.array(z.string()).optional(),
  allowedFiles: z.array(z.string()).optional(),
  isMaint: z.boolean().optional(),
  allowedMissingModules: z.array(z.string()).optional(),
  checkUnusedLocals: z.boolean().optional(),
  previousFiles: z.record(z.string(), z.string()).optional(),
  allowModularExpansion: z.boolean().optional(),
  activeDomain: z.string().optional(),
});

export const BesiktningsValSchema = z.enum(['godkann', 'justera', 'angra']);
export type BesiktningsVal = z.infer<typeof BesiktningsValSchema>;

export const BesiktningsportOptionsSchema = z.object({
  inspekterare: CallableFnSchema,
  bevisGranskare: CallableFnSchema.optional(),
  prompter: CallableFnSchema.optional(),
  fragaOmDiff: CallableFnSchema.optional(),
  biljettText: z.string().optional(),
  extraFiler: z.array(z.string()).optional(),
});

export const LeanReceptOptionsSchema = z.object({
  avsikt: CallableFnSchema,
  provning: CallableFnSchema,
  konstruktion: CallableFnSchema,
  besiktning: CallableFnSchema,
});

export const ClassicReceptOptionsSchema = z.object({
  avsikt: CallableFnSchema,
  provning: CallableFnSchema,
  konstruktion: CallableFnSchema,
  besiktning: CallableFnSchema,
  stegExekverare: CallableFnSchema.optional(),
});

export const BaseNodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(['STEP', 'PORT']),
});

export const StepNodeSchema = BaseNodeSchema.extend({
  execute: CallableFnSchema.optional(),
}).passthrough();

export const PortNodeSchema = BaseNodeSchema.extend({
  omvandelseKrav: z.string().min(1).optional(),
}).passthrough();

export const PathRecipeSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  nodes: z.array(z.union([StepNodeSchema, PortNodeSchema])),
});

export const ThinkingLevelSchema = z.enum(['MINIMAL', 'LOW', 'MEDIUM', 'HIGH']);

export const PathPhaseSchema = z.enum(['avsikt', 'provning', 'konstruktion', 'besiktning']);

export const PromptCompileInputSchema = z.object({
  fas: PathPhaseSchema,
  thinkingLevel: ThinkingLevelSchema.optional(),
  stegId: z.string(),
  ticketId: z.string(),
  malDoman: z.string(),
  uppdrag: z.string(),
  biljettText: z.string().optional(),
  kontextMinne: z.array(z.object({
    typ: z.string(),
    innehåll: z.string(),
    kalltidsStamplar: z.string().optional(),
  })).optional(),
});

export const CompiledPromptSchema = z.object({
  templateId: z.string().optional(),
  instructions: z.string().optional(),
  model: z.string().optional(),
  variables: z.record(z.string(), z.any()).optional(),
  renderedContent: z.string().optional(),
  systemInstruction: z.string().optional(),
  userPrompt: z.string().optional(),
  systemPrompt: z.string().optional(),
  thinkingLevel: ThinkingLevelSchema.optional(),
  beraknadeTokensUngefar: z.number().optional(),
});

export type PathPhase = z.infer<typeof PathPhaseSchema>;
export type PromptCompileInput = z.infer<typeof PromptCompileInputSchema>;
export type CompiledPrompt = z.infer<typeof CompiledPromptSchema>;

export type PathContext = z.infer<typeof PathContextSchema>;
export type PortResult = z.infer<typeof PortResultSchema>;
export type FilKrav = z.infer<typeof FilKravSchema>;
export type AvsiktsportOptions = z.infer<typeof AvsiktsportOptionsSchema>;
export type ProvningsportOptions = z.infer<typeof ProvningsportOptionsSchema>;
export type KonstruktionsportOptions = z.infer<typeof KonstruktionsportOptionsSchema>;
export type BesiktningsportOptions = z.infer<typeof BesiktningsportOptionsSchema>;
export type ThinkingLevel = z.infer<typeof ThinkingLevelSchema>;

export const BidiLiveAdapterConfigSchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().default('gemini-live-1'),
  fallbackModel: z.string().default('gemini-4-live'),
  thinkingLevel: ThinkingLevelSchema.default('MINIMAL'),
  systemInstruction: z.string().optional(),
  modality: z.enum(['AUDIO', 'TEXT']).default('AUDIO'),
  maxReconnectAttempts: z.number().default(6),
  baseBackoffMs: z.number().default(1000),
  maxJitterMs: z.number().default(1000),
  eventBus: z.custom<any>().optional(),
  tools: z.array(z.any()).optional(),
  executeTool: CallableFnSchema.optional(),
});

export type BidiLiveAdapterConfig = z.infer<typeof BidiLiveAdapterConfigSchema>;

export const OrchestratorConfigSchema = z.object({
  receptTyp: z.enum(['classic', 'lean']),
  ticketId: z.string(),
  malDoman: z.string(),
  uppdrag: z.string(),
  kontextMinne: z.record(z.string(), z.unknown()).optional(),
  uppdragsTyp: z.enum(['TCK', 'MAINT']).default('TCK'),
  maxYttreOmvandelseForsok: z.number().min(1).max(4).default(4),
});

export type OrchestratorConfig = z.infer<typeof OrchestratorConfigSchema>;

export const MetaKritikBedomningSchema = z.enum(['STOR_SKILLNAD', 'LITEM_BATCH', 'AVVISAD_FELAKTIG', 'MAKULERAD_INAKTUELL']);
export type MetaKritikBedomning = z.infer<typeof MetaKritikBedomningSchema>;

export const MetaKritikResultatSchema = z.object({
  bedomning: MetaKritikBedomningSchema,
  kritikText: z.string(),
  motivering: z.string(),
  forbattringAtgard: z.string().optional(),
  prioritet: z.enum(['HOG', 'MEDEL', 'LAG']).default('MEDEL'),
});

export type MetaKritikResultat = z.infer<typeof MetaKritikResultatSchema>;
