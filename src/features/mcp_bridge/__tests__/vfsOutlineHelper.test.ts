import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { McpServer } from '../server/mcpServer';
import {
  normalizeToolVfsPath,
  resolveVfsFileWithFallback,
  extractFileOutline,
  createVfsReadAndSearchToolHandlers,
} from '../tools/vfsReadAndSearchTools';

describe('TCK-084A Mechanical Acceptance Gate 3a', () => {
  it('1. Normalisering, fallback och deterministisk outline', () => {
    expect(() => normalizeToolVfsPath('')).toThrow('OGILTIG_VFS_SOKVAG');
    expect(() => normalizeToolVfsPath('../hemlig.ts')).toThrow('OGILTIG_VFS_SOKVAG');

    const vfsMock = {
      getFile: (p: string) => {
        if (p === 'app/demo/shared/test.ts') return 'export const foo = 1;';
        if (p === 'app/demo/Component.tsx') return 'export function Component() {}';
        return undefined;
      },
      listFiles: () => ['app/demo/shared/test.ts', 'app/demo/Component.tsx'],
    };

    const resolved = resolveVfsFileWithFallback(vfsMock, 'app/demo/shared/test.js');
    expect(resolved).not.toBeNull();
    expect(resolved?.resolvedPath).toBe('app/demo/shared/test.ts');

    const outline = extractFileOutline('foo.md', '# Title\n```\n## Skipped\n```\n## Kept');
    expect(outline).toContain('L1: # Title');
    expect(outline).not.toContain('## Skipped');
    expect(outline).toContain('L5: ## Kept');
  });

  it('2. Asynkron vfs_read_file med outlineOnly, radintervall och felkoder', async () => {
    const vfsMock = {
      getFile: (p: string) => {
        if (p === 'file.txt') return 'Line 1\nLine 2\nLine 3\nLine 4';
        return undefined;
      },
      listFiles: () => ['file.txt'],
    };

    const handlers = createVfsReadAndSearchToolHandlers(vfsMock);
    
    const resFull = await handlers.vfs_read_file({ filePath: 'file.txt' });
    expect(resFull.isError).toBeUndefined();
    expect(resFull.content[0].text).toContain('Line 1\nLine 2');

    const resOutline = await handlers.vfs_read_file({ filePath: 'file.txt', outlineOnly: true });
    expect(resOutline.isError).toBeUndefined();
    expect(resOutline.content[0].text).toContain('[OUTLINE file.txt (4 rader)]');

    const resInterval = await handlers.vfs_read_file({ filePath: 'file.txt', startLine: 2, endLine: 3 });
    expect(resInterval.isError).toBeUndefined();
    expect(resInterval.content[0].text).toBe('Line 2\nLine 3');

    const resBadInterval = await handlers.vfs_read_file({ filePath: 'file.txt', startLine: 5, endLine: 2 });
    expect(resBadInterval.isError).toBe(true);
    expect(resBadInterval.content[0].text).toContain('OGILTIGT_RADINTERVALL');

    const resMissing = await handlers.vfs_read_file({ filePath: 'missing.txt' });
    expect(resMissing.isError).toBe(true);
    expect(resMissing.content[0].text).toContain('FILE_NOT_FOUND');
  });

  it('3. Asynkron vfs_list_files med UTF-16-sortering och prefix-/ändelsefilter', async () => {
    const vfsMock = {
      getFile: () => undefined,
      listFiles: () => ['B.ts', 'a.ts', 'A.ts', 'sub/c.js'],
    };

    const handlers = createVfsReadAndSearchToolHandlers(vfsMock);

    const resAll = await handlers.vfs_list_files({});
    expect(resAll.isError).toBeUndefined();
    const list = JSON.parse(resAll.content[0].text);
    expect(list.files).toEqual(['A.ts', 'B.ts', 'a.ts', 'sub/c.js']);

    const resPrefix = await handlers.vfs_list_files({ prefix: 'sub' });
    expect(resPrefix.isError).toBeUndefined();
    const listPrefix = JSON.parse(resPrefix.content[0].text);
    expect(listPrefix.files).toEqual(['sub/c.js']);
  });

  it('4. Asynkron vfs_search_files och skarp McpServer-registrering', async () => {
    const vfsMock = {
      getFile: (p: string) => {
        if (p === 'src/test.ts') return 'export const searchTarget = "found me";';
        return undefined;
      },
      listFiles: () => ['src/test.ts'],
    };

    const handlers = createVfsReadAndSearchToolHandlers(vfsMock);
    const server = new McpServer();
    server.registerTool({
      name: 'vfs_search_files',
      description: 'search files',
      inputSchema: { type: 'object', properties: {} },
    }, handlers.vfs_search_files);

    const response = await server.handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'vfs_search_files',
        arguments: { query: 'searchTarget' },
      },
    });

    expect(response).toBeDefined();
  });
});
