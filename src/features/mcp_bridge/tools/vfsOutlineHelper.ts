export interface VfsReadPort {
  getFile(path: string): string | undefined;
  listFiles(): string[];
}

export interface ResolvedVfsFile {
  resolvedPath: string;
  content: string;
}

export function normalizeToolVfsPath(rawPath: string): string {
  if (typeof rawPath !== 'string') {
    throw new Error('OGILTIG_VFS_SOKVAG');
  }
  const normalized = rawPath.replace(/\\/g, '/');
  const segments = normalized.split('/');
  const stack: string[] = [];

  for (const seg of segments) {
    if (seg === '' || seg === '.') {
      continue;
    }
    if (seg === '..') {
      if (stack.length === 0) {
        throw new Error('OGILTIG_VFS_SOKVAG');
      }
      stack.pop();
    } else {
      stack.push(seg);
    }
  }

  if (stack.length === 0) {
    throw new Error('OGILTIG_VFS_SOKVAG');
  }

  return stack.join('/');
}

export function resolveVfsFileWithFallback(vfs: VfsReadPort, normalizedPath: string): ResolvedVfsFile | null {
  const direct = vfs.getFile(normalizedPath);
  if (direct !== undefined) {
    return { resolvedPath: normalizedPath, content: direct };
  }

  if (normalizedPath.endsWith('.js')) {
    const base = normalizedPath.slice(0, -3);
    const tsPath = base + '.ts';
    const ts = vfs.getFile(tsPath);
    if (ts !== undefined) {
      return { resolvedPath: tsPath, content: ts };
    }
    const tsxPath = base + '.tsx';
    const tsx = vfs.getFile(tsxPath);
    if (tsx !== undefined) {
      return { resolvedPath: tsxPath, content: tsx };
    }
  } else if (normalizedPath.endsWith('.jsx')) {
    const base = normalizedPath.slice(0, -4);
    const tsxPath = base + '.tsx';
    const tsx = vfs.getFile(tsxPath);
    if (tsx !== undefined) {
      return { resolvedPath: tsxPath, content: tsx };
    }
  }

  return null;
}

export function extractFileOutline(filePath: string, content: string): string {
  const isMarkdown = filePath.endsWith('.md') || filePath.endsWith('.markdown');
  const isJsOrTs = /\.(?:ts|tsx|js|jsx|mts|mjs)$/.test(filePath);

  if (!isMarkdown && !isJsOrTs) {
    return "";
  }

  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const results: string[] = [];
  let inCodeFence = false;
  let openingFenceStr = '';

  const tsExportRegex = /^export\s+(?:default\s+)?(?:(?:async\s+)?function\b|const\b|let\b|var\b|class\b|interface\b|type\b|enum\b|\{|\*\s)/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const lineNum = i + 1;

    if (isMarkdown) {
      if (inCodeFence) {
        if (trimmed.startsWith(openingFenceStr)) {
          inCodeFence = false;
        }
      } else {
        if (trimmed.startsWith('```') || trimmed.startsWith('~~~~')) {
          inCodeFence = true;
          openingFenceStr = trimmed.startsWith('```') ? '```' : '~~~~';
        } else {
          if (/^#{1,6}\s+\S/.test(trimmed)) {
            results.push(`L${lineNum}: ${trimmed}`);
          }
        }
      }
    } else if (isJsOrTs) {
      if (tsExportRegex.test(line)) {
        const capped = trimmed.slice(0, 120);
        results.push(`L${lineNum}: ${capped}`);
      }
    }
  }

  return results.join('\n');
}
