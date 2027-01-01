import { z } from 'zod';
import { VfsReadPort, ResolvedVfsFile, normalizeToolVfsPath, resolveVfsFileWithFallback, extractFileOutline } from './vfsOutlineHelper';
import { McpToolDefinition } from '../contracts/mcpSchema';

export type { VfsReadPort, ResolvedVfsFile };
export { normalizeToolVfsPath, resolveVfsFileWithFallback, extractFileOutline };

const VfsReadFileArgsSchema = z.object({
  filePath: z.string().trim().min(1),
  outlineOnly: z.boolean().optional().default(false),
  startLine: z.number().int().min(1).optional(),
  endLine: z.number().int().min(1).optional()
});

const VfsListFilesArgsSchema = z.object({
  prefix: z.string().optional(),
  extension: z.string().optional()
});

const VfsSearchFilesArgsSchema = z.object({
  query: z.string().min(1),
  prefix: z.string().optional(),
  caseSensitive: z.boolean().optional().default(false),
  maxMatches: z.number().int().min(1).max(200).optional().default(50)
});

type VfsReadFileArgs = z.infer<typeof VfsReadFileArgsSchema>;
type VfsListFilesArgs = z.infer<typeof VfsListFilesArgsSchema>;
type VfsSearchFilesArgs = z.infer<typeof VfsSearchFilesArgsSchema>;

export interface VfsToolCallResult {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

export const VfsReadAndSearchToolsDefinitions: McpToolDefinition[] = [
  {
    name: 'vfs_read_file',
    description: 'Läser filinnehåll, genererar outline eller returnerar ett specifikt radintervall.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Sökväg till filen' },
        outlineOnly: { type: 'boolean', description: 'Om endast outline ska returneras' },
        startLine: { type: 'integer', minimum: 1, description: 'Startrad' },
        endLine: { type: 'integer', minimum: 1, description: 'Slutrad' }
      },
      required: ['filePath']
    }
  },
  {
    name: 'vfs_list_files',
    description: 'Listar filer i VFS med valfri filtrering på prefix och filändelse.',
    inputSchema: {
      type: 'object',
      properties: {
        prefix: { type: 'string', description: 'Prefix för att filtrera sökvägar' },
        extension: { type: 'string', description: 'Filändelse att filtrera på' }
      }
    }
  },
  {
    name: 'vfs_search_files',
    description: 'Söker efter en sträng i alla eller filtrerade VFS-filer.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Söksträng' },
        prefix: { type: 'string', description: 'Prefix för att begränsa sökningen' },
        caseSensitive: { type: 'boolean', description: 'Skiftlägeskänslig sökning' },
        maxMatches: { type: 'integer', minimum: 1, maximum: 200, description: 'Maximalt antal träffar' }
      },
      required: ['query']
    }
  }
];

export function createVfsReadAndSearchToolHandlers(vfs: VfsReadPort) {
  return {
    vfs_read_file: async (args: Record<string, unknown>): Promise<VfsToolCallResult> => {
      const parseResult = VfsReadFileArgsSchema.safeParse(args);
      if (!parseResult.success) return { content: [{ type: 'text', text: 'OGILTIGT_ARGUMENT' }], isError: true };
      const data = parseResult.data;

      let normalizedPath: string;
      try {
        normalizedPath = normalizeToolVfsPath(data.filePath);
      } catch (e) {
        return { content: [{ type: 'text', text: 'OGILTIG_VFS_SOKVAG' }], isError: true };
      }

      const resolved = resolveVfsFileWithFallback(vfs, normalizedPath);
      if (!resolved) return { content: [{ type: 'text', text: 'FILE_NOT_FOUND' }], isError: true };

      const lines = resolved.content.replace(/\r\n/g, '\n').split('\n');
      const totalLines = lines.length;

      if (data.outlineOnly) {
        const outline = extractFileOutline(resolved.resolvedPath, resolved.content);
        return { content: [{ type: 'text', text: `[OUTLINE ${resolved.resolvedPath} (${totalLines} rader)]\n${outline}` }] };
      }

      if (data.startLine !== undefined && data.endLine !== undefined) {
        if (data.startLine > data.endLine) return { content: [{ type: 'text', text: 'OGILTIGT_RADINTERVALL' }], isError: true };
        return { content: [{ type: 'text', text: lines.slice(data.startLine - 1, data.endLine).join('\n') }] };
      }

      if (data.startLine !== undefined) {
        return { content: [{ type: 'text', text: lines.slice(data.startLine - 1).join('\n') }] };
      }

      if (data.endLine !== undefined) {
        return { content: [{ type: 'text', text: lines.slice(0, data.endLine).join('\n') }] };
      }

      return { content: [{ type: 'text', text: resolved.content }] };
    },

    vfs_list_files: async (args: Record<string, unknown>): Promise<VfsToolCallResult> => {
      const parseResult = VfsListFilesArgsSchema.safeParse(args);
      if (!parseResult.success) return { content: [{ type: 'text', text: 'OGILTIGT_ARGUMENT' }], isError: true };
      const data = parseResult.data;

      let allFiles: string[];
      try {
        allFiles = vfs.listFiles();
      } catch (e) {
        return { content: [{ type: 'text', text: 'LIST_ERROR' }], isError: true };
      }

      let filtered = [...allFiles];

      if (data.prefix !== undefined && data.prefix !== '') {
        let normPrefix: string;
        try {
          normPrefix = normalizeToolVfsPath(data.prefix);
        } catch (e) {
          return { content: [{ type: 'text', text: 'OGILTIG_VFS_SOKVAG' }], isError: true };
        }
        filtered = filtered.filter(f => f === normPrefix || f.startsWith(normPrefix + '/'));
      }

      if (data.extension !== undefined && data.extension !== '') {
        const cleanExt = data.extension.startsWith('.') ? data.extension.toLowerCase() : '.' + data.extension.toLowerCase();
        filtered = filtered.filter(f => f.toLowerCase().endsWith(cleanExt));
      }

      filtered.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      return { content: [{ type: 'text', text: JSON.stringify({ files: filtered, total: filtered.length }, null, 2) }] };
    },

    vfs_search_files: async (args: Record<string, unknown>): Promise<VfsToolCallResult> => {
      const parseResult = VfsSearchFilesArgsSchema.safeParse(args);
      if (!parseResult.success) return { content: [{ type: 'text', text: 'OGILTIGT_ARGUMENT' }], isError: true };
      const data = parseResult.data;

      let allFiles: string[];
      try {
        allFiles = vfs.listFiles();
      } catch (e) {
        return { content: [{ type: 'text', text: 'LIST_ERROR' }], isError: true };
      }

      let filtered = [...allFiles];

      if (data.prefix !== undefined && data.prefix !== '') {
        let normPrefix: string;
        try {
          normPrefix = normalizeToolVfsPath(data.prefix);
        } catch (e) {
          return { content: [{ type: 'text', text: 'OGILTIG_VFS_SOKVAG' }], isError: true };
        }
        filtered = filtered.filter(f => f === normPrefix || f.startsWith(normPrefix + '/'));
      }

      filtered.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

      let truncated = false;
      const matches: Array<{ filePath: string; line: number; text: string }> = [];
      let totalMatches = 0;
      const queryStr = data.caseSensitive ? data.query : data.query.toLowerCase();

      outerLoop: for (const filePath of filtered) {
        const content = vfs.getFile(filePath);
        if (content === undefined) continue;
        const lines = content.replace(/\r\n/g, '\n').split('\n');
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const checkLine = data.caseSensitive ? line : line.toLowerCase();
          if (checkLine.includes(queryStr)) {
            totalMatches++;
            if (matches.length < data.maxMatches) {
              const trimmed = line.trim();
              const capped = trimmed.length > 160 ? trimmed.slice(0, 160) : trimmed;
              matches.push({ filePath, line: i + 1, text: capped });
            } else {
              truncated = true;
              break outerLoop;
            }
          }
        }
      }

      const resultObj = { query: data.query, totalMatches, truncated, matches };
      return { content: [{ type: 'text', text: JSON.stringify(resultObj, null, 2) }] };
    }
  };
}
