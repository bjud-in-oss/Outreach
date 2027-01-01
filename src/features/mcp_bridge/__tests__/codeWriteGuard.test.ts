import { describe, it, expect } from 'vitest';
import {
  ApplyCodePatchSchema, SaveCodeArgsSchema, CodeWriteErrorCodeSchema,
  CodeWriteScopePolicySchema, McpToolDefinitionSchema,
} from '../contracts/mcpSchema';
import {
  validateCodeWriteScope, isNoOpPatch, isTestFilePath,
} from '../tools/codeWriteGuard';
import {
  createCodePatchToolHandlers, CodePatchToolsDefinitions,
} from '../tools/codePatchTools';
import { createStandardMcpServer } from '../server/mcpServer';
import { IMcpWalEngine, IMcpDriveStore } from '../../../shared/contracts/mcpToolContracts';
import { EventEnvelope } from '../../../shared/contracts/envelope';

interface WalLogEntry {
  status: string;
  sequenceNumber?: number;
  envelope?: EventEnvelope<unknown>;
  error?: string;
  [key: string]: unknown;
}

interface MockWalEngine extends IMcpWalEngine {
  walLog: WalLogEntry[];
}

interface ExtendedDriveStore extends IMcpDriveStore {
  map: Map<string, string>;
  hasFile?: (path: string) => boolean;
  getFile?: (path: string) => string | undefined;
  setFile?: (path: string, content: string) => void;
}

describe('TCK-084B Mekanisk Acceptans', () => {

  it('1. Zod-kontrakt och vaktlogik', () => {
    expect(ApplyCodePatchSchema.safeParse({ filePath: '', searchBlock: '', replaceBlock: '' }).success).toBe(false);
    expect(ApplyCodePatchSchema.safeParse({ filePath: 'src/features/mcp_bridge/test.ts' }).success).toBe(false);

    const defaultPolicy = CodeWriteScopePolicySchema.parse({});
    expect(defaultPolicy.allowTestWritesOnly).toBe(false);
    expect(defaultPolicy.isMaint).toBe(false);
    expect(defaultPolicy.maxAdr019Attempts).toBe(2);

    expect(isNoOpPatch('const a = 1;\r\n', 'const a = 1;\n')).toBe(true);
    expect(isNoOpPatch('const a = 1;', 'const a = 2;')).toBe(false);

    const decTraversal = validateCodeWriteScope('../outside.ts', 'apply_code_patch', true);
    expect(decTraversal.allowed).toBe(false);
    expect(decTraversal.code).toBe('OGILTIG_VFS_SOKVAG');

    expect(validateCodeWriteScope('C:\\Windows', 'apply_code_patch', true).code).toBe('OGILTIG_VFS_SOKVAG');
    expect(validateCodeWriteScope('src/features/mcp_bridge/file.ts\0', 'apply_code_patch', true).code).toBe('OGILTIG_VFS_SOKVAG');

    const policyWithDomain = { targetDomain: 'mcp_bridge' };
    expect(validateCodeWriteScope('doc/README.md', 'save_code', false, policyWithDomain).code).toBe('UTANFOR_OMFANG');
    expect(validateCodeWriteScope('scripts/build.js', 'save_code', false, policyWithDomain).code).toBe('UTANFOR_OMFANG');
    expect(validateCodeWriteScope('src/features/other_domain/model.ts', 'save_code', false, policyWithDomain).code).toBe('UTANFOR_OMFANG');

    const policyWithFiles = { targetDomain: 'mcp_bridge', allowedExistingFiles: ['src/features/mcp_bridge/valid.ts'] };
    expect(validateCodeWriteScope('src/features/mcp_bridge/granne.ts', 'apply_code_patch', true, policyWithFiles).code).toBe('UTANFOR_MALFILER');
    expect(validateCodeWriteScope('src/features/mcp_bridge/ny_fil.ts', 'save_code', false, policyWithFiles).allowed).toBe(true);
    expect(validateCodeWriteScope('src/features/mcp_bridge/valid.ts', 'save_code', true, policyWithFiles).code).toBe('FILE_ALREADY_EXISTS');

    const policyTestOnly = { allowTestWritesOnly: true };
    expect(validateCodeWriteScope('src/features/mcp_bridge/prod.ts', 'save_code', false, policyTestOnly).code).toBe('ADR_019_TEST_ONLY_MODE');
    expect(validateCodeWriteScope('src/__tests__/transient_test.ts', 'save_code', false, policyTestOnly).allowed).toBe(true);
    expect(validateCodeWriteScope('src/__tests__/other_test.ts', 'apply_code_patch', true, { isMaint: false }).code).toBe('ADR_019_TEST_LOCKED');

    const policyRelative = { allowedExistingFiles: ['./src/features/mcp_bridge/target.ts'] };
    expect(validateCodeWriteScope('src/features/mcp_bridge/target.ts', 'apply_code_patch', true, policyRelative).allowed).toBe(true);
    expect(validateCodeWriteScope('../outside.ts', 'apply_code_patch', true, { allowedExistingFiles: ['../outside.ts'] }).code).toBe('OGILTIG_VFS_SOKVAG');
  });

  it('2. Asynkron save_code med VFS-port och WAL', async () => {
    const memoryMap = new Map<string, string>();
    const walEngine: MockWalEngine = {
      walLog: [],
      getWalHistory() { return this.walLog; },
      async appendWalEntry(envelope: EventEnvelope<unknown>) {
        const seq = this.walLog.length + 1;
        this.walLog.push({ status: 'APPENDED', sequenceNumber: seq, envelope });
        return { sequenceNumber: seq };
      },
      async commitWalEntry(sequenceNumber: number) {
        const entry = this.walLog.find(e => e.sequenceNumber === sequenceNumber);
        if (entry) entry.status = 'COMMITTED';
      },
      async failWalEntry(sequenceNumber: number, error?: string) {
        const entry = this.walLog.find(e => e.sequenceNumber === sequenceNumber);
        if (entry) { entry.status = 'FAILED'; entry.error = error; }
      }
    };

    const driveStore: ExtendedDriveStore = {
      map: memoryMap,
      applyPatch(path: string, search: string, replace: string) {
        const content = this.map.get(path) || '';
        if (!content.includes(search)) throw new Error('Search block not found');
        const updated = content.replace(search, replace);
        this.map.set(path, updated);
        return updated;
      },
      hasFile(path: string) { return this.map.has(path); },
      getFile(path: string) { return this.map.get(path); },
      setFile(path: string, content: string) { this.map.set(path, content); }
    };

    const handlers = createCodePatchToolHandlers(walEngine, driveStore);
    const res1 = await handlers.save_code({
      filePath: 'src/features/mcp_bridge/./folder/../newFile.ts',
      code: 'console.log("hello");'
    });

    expect(res1.isError).toBeUndefined();
    expect(memoryMap.has('src/features/mcp_bridge/newFile.ts')).toBe(true);
    expect(walEngine.walLog.length).toBe(1);
    expect(walEngine.walLog[0].status).toBe('COMMITTED');

    const res2 = await handlers.save_code({
      filePath: 'src/features/mcp_bridge/newFile.ts',
      code: 'console.log("world");'
    });
    expect(res2.isError).toBe(true);
    expect(res2.content[0].text).toContain('FILE_ALREADY_EXISTS');
    expect(walEngine.walLog.length).toBe(1);

    const handlersMinimal = createCodePatchToolHandlers(walEngine, { applyPatch: () => '' });
    const resMinimal = await handlersMinimal.save_code({ filePath: 'src/features/mcp_bridge/minimal.ts', code: 'test' });
    expect(resMinimal.isError).toBe(true);
    expect(resMinimal.content[0].text).toContain('WRITE_PORT_UNAVAILABLE');
  });

  it('3. Asynkron apply_code_patch med NO_OP_PATCH och ärlig felpropagering', async () => {
    const memoryMap = new Map<string, string>();
    memoryMap.set('src/features/mcp_bridge/target.ts', 'const x = 1;\r\nconst y = 2;');
    const walLog: WalLogEntry[] = [];
    const walEngine: MockWalEngine = {
      walLog,
      getWalHistory() { return this.walLog; },
      async appendWalEntry(envelope: EventEnvelope<unknown>) {
        const seq = this.walLog.length + 1;
        this.walLog.push({ status: 'APPENDED', sequenceNumber: seq, envelope });
        return { sequenceNumber: seq };
      },
      async commitWalEntry(seq: number) {
        const entry = this.walLog.find(e => e.sequenceNumber === seq);
        if (entry) entry.status = 'COMMITTED';
      },
      async failWalEntry(seq: number, error?: string) {
        const entry = this.walLog.find(e => e.sequenceNumber === seq);
        if (entry) { entry.status = 'FAILED'; entry.error = error; }
      }
    };

    const driveStore: ExtendedDriveStore = {
      map: memoryMap,
      applyPatch(path: string, s: string, r: string) {
        const content = this.map.get(path);
        if (content === undefined) throw new Error('File not found');
        if (!content.includes(s)) throw new Error('Search block not found');
        const updated = content.replace(s, r);
        this.map.set(path, updated);
        return updated;
      }
    };

    const scopePolicy = { allowedExistingFiles: ['src/features/mcp_bridge/target.ts'] };
    const handlers = createCodePatchToolHandlers(walEngine, driveStore, scopePolicy);

    const resNoOp = await handlers.apply_code_patch({
      filePath: 'src/features/mcp_bridge/target.ts',
      searchBlock: 'const x = 1;\r\n',
      replaceBlock: 'const x = 1;\n'
    });
    expect(resNoOp.isError).toBe(true);
    expect(resNoOp.content[0].text).toContain('NO_OP_PATCH');
    expect(walLog.length).toBe(0);

    const handlersBroken = createCodePatchToolHandlers(
      walEngine,
      { applyPatch: () => { throw new Error('Custom fatal error'); } },
      scopePolicy
    );
    const resError = await handlersBroken.apply_code_patch({
      filePath: 'src/features/mcp_bridge/target.ts',
      searchBlock: 'const x = 1;',
      replaceBlock: 'const x = 99;'
    });
    expect(resError.isError).toBe(true);
    expect(resError.content[0].text).toContain('Custom fatal error');
    expect(walLog[0].status).toBe('FAILED');
    expect(walLog[0].error).toBe('Custom fatal error');

    const legacyMap = new Map([['legacy.ts', 'old']]);
    const legacyDriveStore: ExtendedDriveStore = {
      map: legacyMap,
      applyPatch(p: string, s: string, r: string) {
        const c = this.map.get(p);
        const u = c!.replace(s, r);
        this.map.set(p, u);
        return u;
      }
    };
    const legacyHandlers = createCodePatchToolHandlers(walEngine, legacyDriveStore);
    const resLegacy = await legacyHandlers.apply_code_patch({ filePath: 'legacy.ts', searchBlock: 'old', replaceBlock: 'new' });
    expect(resLegacy.isError).toBeUndefined();
  });

  it('4. Inre ADR-019-eskalering och JSON-RPC mot McpServer', async () => {
    expect(CodePatchToolsDefinitions.some(t => t.name === 'apply_code_patch')).toBe(true);
    expect(CodePatchToolsDefinitions.some(t => t.name === 'save_code')).toBe(true);
    CodePatchToolsDefinitions.forEach(def => expect(() => McpToolDefinitionSchema.parse(def)).not.toThrow());

    const memoryMap = new Map([
      ['src/features/mcp_bridge/protected.ts', 'let secret = 123;'],
      ['src/features/mcp_bridge/allowed.ts', 'let normal = 456;']
    ]);
    const walLog: WalLogEntry[] = [];
    const walEngine: MockWalEngine = {
      walLog,
      getWalHistory() { return this.walLog; },
      async appendWalEntry(env: EventEnvelope<unknown>) {
        const seq = this.walLog.length + 1;
        this.walLog.push({ status: 'APPENDED', sequenceNumber: seq, envelope: env });
        return { sequenceNumber: seq };
      },
      async commitWalEntry(seq: number) {
        const e = this.walLog.find(x => x.sequenceNumber === seq);
        if (e) e.status = 'COMMITTED';
      },
      async failWalEntry(seq: number, err?: string) {
        const e = this.walLog.find(x => x.sequenceNumber === seq);
        if (e) { e.status = 'FAILED'; e.error = err; }
      }
    };

    const driveStore: ExtendedDriveStore = {
      map: memoryMap,
      applyPatch(p: string, s: string, r: string) {
        const c = this.map.get(p);
        if (!c || !c.includes(s)) throw new Error('Not found');
        const u = c.replace(s, r);
        this.map.set(p, u);
        return u;
      },
      hasFile(p: string) { return this.map.has(p); },
      getFile(p: string) { return this.map.get(p); },
      setFile(p: string, c: string) { this.map.set(p, c); }
    };

    const scopePolicy = {
      targetDomain: 'mcp_bridge',
      allowedExistingFiles: ['src/features/mcp_bridge/allowed.ts'],
      protectedTestFiles: ['src/features/mcp_bridge/protected.ts'],
      maxAdr019Attempts: 2,
      allowTestWritesOnly: false,
      isMaint: false
    };

    const toolHandlers = createCodePatchToolHandlers(walEngine, driveStore, scopePolicy);
    const server = createStandardMcpServer();
    CodePatchToolsDefinitions.forEach(def => server.registerTool(def, toolHandlers[def.name as keyof typeof toolHandlers]));

    const req = {
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: {
        name: 'apply_code_patch',
        arguments: { filePath: 'src/features/mcp_bridge/protected.ts', searchBlock: 'secret = 123;', replaceBlock: 'secret = 999;' }
      }
    };

    const resp1 = await server.handleJsonRpcRequest(req);
    const err1 = resp1.result?.isError ? resp1.result.content?.[0]?.text : undefined;
    expect(err1).toContain('ADR_019_TEST_LOCKED');
    expect(err1).not.toContain('ADR_019_ESCALATION_REQUIRED');

    const resp2 = await server.handleJsonRpcRequest(req);
    const err2 = resp2.result?.isError ? resp2.result.content?.[0]?.text : undefined;
    expect(err2).toContain('ADR_019_TEST_LOCKED');
    expect(err2).toContain('ADR_019_ESCALATION_REQUIRED');

    const resp3 = await server.handleJsonRpcRequest({
      jsonrpc: '2.0', id: 3, method: 'tools/call', params: {
        name: 'apply_code_patch',
        arguments: { filePath: 'src/features/mcp_bridge/allowed.ts', searchBlock: 'normal = 456;', replaceBlock: 'normal = 789;' }
      }
    });
    expect(resp3.result?.isError).toBeUndefined();
    expect(memoryMap.get('src/features/mcp_bridge/allowed.ts')).toBe('let normal = 789;');
  });

});
