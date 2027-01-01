import { z } from 'zod';
import {
  McpToolDefinition,
  ApplyCodePatchSchema,
  SaveCodeArgsSchema,
  CodeWriteScopePolicySchema,
  CodeWriteScopePolicyInput,
} from '../contracts/mcpSchema.ts';
import { IMcpWalEngine, IMcpDriveStore } from '../../../shared/contracts/mcpToolContracts.ts';
import { EventEnvelope } from '../../../shared/contracts/envelope.ts';
import { validateCodeWriteScope, isNoOpPatch } from './codeWriteGuard.ts';

export { ApplyCodePatchSchema, SaveCodeArgsSchema, CodeWriteScopePolicySchema };
export type { CodeWriteScopePolicyInput };
export type { CodeWriteScopePolicy } from '../contracts/mcpSchema.ts';

export interface VfsCodeWritePort extends IMcpDriveStore {
  getFile?: (filePath: string) => string | undefined;
  hasFile?: (filePath: string) => boolean;
  setFile?: (filePath: string, content: string) => void;
}

export interface CodeToolCallResult {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

export const CodePatchToolsDefinitions: McpToolDefinition[] = [
  {
    name: 'apply_code_patch',
    description: 'Utför en kirurgisk O(N) search/replace patch på en fil i VFS Staging.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string' },
        searchBlock: { type: 'string' },
        replaceBlock: { type: 'string' },
      },
      required: ['filePath', 'searchBlock', 'replaceBlock'],
    },
  },
  {
    name: 'save_code',
    description: 'Skapar en helt ny fil i VFS Staging med webbläsarren kod.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string' },
        code: { type: 'string' },
      },
      required: ['filePath', 'code'],
    },
  },
];

const fallbackWalEngine: IMcpWalEngine = {
  getWalHistory: () => [],
  appendWalEntry: async () => ({ sequenceNumber: 1 }),
  commitWalEntry: async () => {},
  failWalEntry: async () => {},
};

const fallbackDriveStore: VfsCodeWritePort = {
  applyPatch: (_path, _search, replace) => replace,
};

function handleScopeViolation(decision: { code?: string; reason?: string }, counter: { count: number }, max: number) {
  if (decision.code === 'ADR_019_TEST_LOCKED') {
    counter.count++;
    if (counter.count >= max) return { text: 'ADR_019_TEST_LOCKED ADR_019_ESCALATION_REQUIRED', isError: true as const };
  }
  return { text: `${decision.code || 'ERR'}: ${decision.reason || 'Fel'}`, isError: true as const };
}

async function executePatch(args: Record<string, unknown>, wal: IMcpWalEngine, ds: VfsCodeWritePort, policyData?: CodeWriteScopePolicyInput, counter: { count: number } = { count: 0 }): Promise<CodeToolCallResult> {
  const parsedPolicy = policyData ? CodeWriteScopePolicySchema.parse(policyData) : undefined;
  const maxAttempts = parsedPolicy?.maxAdr019Attempts ?? 2;
  const parseResult = ApplyCodePatchSchema.safeParse(args);
  if (!parseResult.success) return { content: [{ type: 'text', text: 'OGILTIGT_ARGUMENT' }], isError: true };
  const { filePath: rawPath, searchBlock, replaceBlock } = parseResult.data;
  const fileExists = ds.hasFile ? ds.hasFile(rawPath) : (ds.getFile ? ds.getFile(rawPath) !== undefined : true);
  const decision = validateCodeWriteScope(rawPath, 'apply_code_patch', fileExists, parsedPolicy);
  const normalizedPath = decision.normalizedPath || rawPath;
  if (!decision.allowed) {
    const err = handleScopeViolation(decision, counter, maxAttempts);
    return { content: [{ type: 'text', text: err.text }], isError: true };
  }
  if (isNoOpPatch(searchBlock, replaceBlock)) return { content: [{ type: 'text', text: 'NO_OP_PATCH' }], isError: true };
  const beforeContent = ds.getFile ? ds.getFile(normalizedPath) : undefined;
  const envelope: EventEnvelope<{ filePath: string; searchLen: number; replaceLen: number }> = {
    id: `patch-${Date.now()}-${Math.random().toString(36).substring(7)}`,
    source: 'mcp/code_patch',
    type: 'code.patch.applied',
    time: new Date().toISOString(),
    specversion: '1.0',
    datacontenttype: 'application/json',
    data: { filePath: normalizedPath, searchLen: searchBlock.length, replaceLen: replaceBlock.length },
  };
  const walEntry = await wal.appendWalEntry(envelope);
  try {
    const updated = ds.applyPatch(normalizedPath, searchBlock, replaceBlock);
    if (beforeContent !== undefined && updated === beforeContent) throw new Error('NO_OP_PATCH');
    await wal.commitWalEntry(walEntry.sequenceNumber);
    return { content: [{ type: 'text', text: `[MCP:apply_code_patch] Patch applicerad på "${normalizedPath}". WAL seq #${walEntry.sequenceNumber} COMMITTED.` }] };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    await wal.failWalEntry(walEntry.sequenceNumber, errMsg);
    return { content: [{ type: 'text', text: errMsg }], isError: true };
  }
}

async function executeSave(args: Record<string, unknown>, wal: IMcpWalEngine, ds: VfsCodeWritePort, policyData?: CodeWriteScopePolicyInput, counter: { count: number } = { count: 0 }): Promise<CodeToolCallResult> {
  const parsedPolicy = policyData ? CodeWriteScopePolicySchema.parse(policyData) : undefined;
  const maxAttempts = parsedPolicy?.maxAdr019Attempts ?? 2;
  const parseResult = SaveCodeArgsSchema.safeParse(args);
  if (!parseResult.success) return { content: [{ type: 'text', text: 'OGILTIGT_ARGUMENT' }], isError: true };
  if (typeof ds.setFile !== 'function') return { content: [{ type: 'text', text: 'WRITE_PORT_UNAVAILABLE' }], isError: true };
  const { filePath: rawPath, code } = parseResult.data;
  const fileExists = ds.hasFile ? ds.hasFile(rawPath) : (ds.getFile ? ds.getFile(rawPath) !== undefined : false);
  const decision = validateCodeWriteScope(rawPath, 'save_code', fileExists, parsedPolicy);
  const normalizedPath = decision.normalizedPath || rawPath;
  if (!decision.allowed) {
    const err = handleScopeViolation(decision, counter, maxAttempts);
    return { content: [{ type: 'text', text: err.text }], isError: true };
  }
  const envelope: EventEnvelope<{ filePath: string; codeLen: number }> = {
    id: `save-${Date.now()}-${Math.random().toString(36).substring(7)}`,
    source: 'mcp/code_save',
    type: 'code.save.applied',
    time: new Date().toISOString(),
    specversion: '1.0',
    datacontenttype: 'application/json',
    data: { filePath: normalizedPath, codeLen: code.length },
  };
  const walEntry = await wal.appendWalEntry(envelope);
  try {
    ds.setFile(normalizedPath, code);
    await wal.commitWalEntry(walEntry.sequenceNumber);
    return { content: [{ type: 'text', text: `[MCP:save_code] Fil sparad till "${normalizedPath}". WAL seq #${walEntry.sequenceNumber} COMMITTED.` }] };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    await wal.failWalEntry(walEntry.sequenceNumber, errMsg);
    return { content: [{ type: 'text', text: errMsg }], isError: true };
  }
}

export function createCodePatchToolHandlers(walEngine?: IMcpWalEngine, driveStoreInstance?: VfsCodeWritePort, scopePolicy?: CodeWriteScopePolicyInput) {
  const wal = walEngine || fallbackWalEngine;
  const ds = driveStoreInstance || fallbackDriveStore;
  const counter = { count: 0 };
  return {
    apply_code_patch: (args: Record<string, unknown>) => executePatch(args, wal, ds, scopePolicy, counter),
    save_code: (args: Record<string, unknown>) => executeSave(args, wal, ds, scopePolicy, counter),
  };
}

