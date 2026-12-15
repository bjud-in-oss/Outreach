import type { PathContext, PortResult, FilKrav, CompiledPrompt, CallableFn } from '../contracts/pathSchema';

export type Port = (kontext: PathContext) => Promise<PortResult>;

export interface BaseNode {
  id: string;
  name: string;
  kraft?: 'följa' | 'vända-om' | 'förlikas';
  maxTokens?: number;
}

export interface StepResult {
  success: boolean;
  data?: unknown;
  tokensUsed?: number;
}

export interface StepNode extends BaseNode {
  type: 'STEP';
  execute: (kontext: PathContext) => Promise<StepResult>;
  run?: (kontext: PathContext) => Promise<StepResult>;
}

export interface PortNode extends BaseNode {
  type: 'PORT';
  port: Port;
  run?: Port;
}

export type PathNode = StepNode | PortNode;

export interface PathRecipe {
  id: string;
  name: string;
  description: string;
  nodes: PathNode[];
}

export type Prompter = (fraga: string) => Promise<string>;

export interface TestKorselResultat {
  passerade: boolean;
  exitKod: number;
  felmeddelande?: string;
}

export type TestExekverare = (testFilVag: string) => Promise<TestKorselResultat>;

export interface FilInspektion {
  existerar: boolean;
  antalRader: number;
  exporteradIIndex?: boolean;
}
export type FilInspekterare = (krav: FilKrav, barrelVag?: string) => Promise<FilInspektion>;

export interface BesiktningResultat {
  godkand: boolean;
  felmeddelande?: string;
}
export type BesiktningsInspekterare = (kontext: PathContext) => Promise<BesiktningResultat>;

export type { 
  PathPhase, 
  PromptCompileInput, 
  CompiledPrompt, 
  BidiLiveAdapterConfig, 
  OrchestratorConfig,
  PathContext,
  PortResult,
  FilKrav,
  AvsiktsportOptions,
  ProvningsportOptions,
  KonstruktionsportOptions,
  BesiktningsportOptions,
  CallableFn
} from '../contracts/pathSchema';

export interface SessionAdapter {
  skicka: (prompt: CompiledPrompt) => Promise<{ svar: string; tokensAnvanda?: number }>;
}
