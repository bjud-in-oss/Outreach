import * as fs from 'fs';
import * as path from 'path';

export function parseTargetFilesFromHeader(ticketPrompt) {
  const text = String(ticketPrompt || '');
  const m = text.match(/\*\*Målfiler:\*\*[ \t]*([^\n]*)(?:\n([\s\S]*))?/);
  if (!m) return [];
  const lines = [];
  const sameLine = (m[1] || '').trim();
  if (sameLine) {
    lines.push(sameLine);
  } else if (m[2]) {
    for (const line of m[2].split('\n')) {
      const bm = line.match(/^\s*[-*]\s+(.+)/);
      if (!bm) break;
      lines.push(bm[1]);
    }
  }
  const out = [];
  const clean = (x) => x.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  for (const line of lines) {
    const bts = [...line.matchAll(/`([^`]+)`/g)].map((x) => clean(x[1])).filter((x) => /^[a-zA-Z0-9_.\/-]+\.[a-zA-Z][a-zA-Z0-9_-]{0,14}$/.test(x));
    if (bts.length > 0) { out.push(...bts); continue; }
    for (const hit of line.matchAll(/(?:^|[\s,(])([a-zA-Z0-9_.\/-]+\.[a-zA-Z][a-zA-Z0-9_-]{1,14})(?=[\s,);]|$)/g)) {
      out.push(clean(hit[1]));
    }
  }
  return Array.from(new Set(out));
}
export function assertFas2WriteScope(
  filePath, 
  isMaint, 
  targetDomain, 
  ticketPath, 
  allowPreFailFirstTransient = false, 
  rootDir = process.cwd()
) {
  if (!filePath) {
    throw new Error("KONTRAKTSBROTT: Ingen filväg angavs för skrivoperation.");
  }

  const normPath = path.normalize(filePath).replace(/\\/g, '/');
  const fullPath = path.resolve(rootDir, normPath);
  const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');

  if (relPath.startsWith('..') || path.isAbsolute(relPath) || relPath === '..') {
    throw new Error(`KONTRAKTSBROTT: Försök att skriva utanför rotkatalogen: ${relPath}`);
  }

  const forbiddenSegments = ['.git', 'node_modules', '.agents', '.env'];
  const pathSegments = relPath.split('/');
  
  for (const segment of pathSegments) {
    if (forbiddenSegments.includes(segment) || segment.startsWith('.env.')) {
      throw new Error(`KONTRAKTSBROTT: Otillåten sökväg innehåller skyddat segment '${segment}'.`);
    }
  }

  const isTestFile = /__tests__|\.(test|spec|legacy)\./.test(relPath);

  if (!isMaint) {
    const ticketId = path.basename(ticketPath, '.md').replace(/^TCK-/, '');
    const transientTestRegex = new RegExp(`^src/__tests__/transient_.*\\.test\\.(ts|tsx)$`);

    if (isTestFile) {
      if (allowPreFailFirstTransient && transientTestRegex.test(relPath)) {
        return relPath;
      }
      throw new Error(`ADR-019: Direkt skrivning till testfiler är otillåten utanför transient Fail-First-kontext. Försökte skriva till: ${relPath}`);
    }

    if (!relPath.startsWith(`src/features/${targetDomain}/`)) {
      throw new Error(`KONTRAKTSBROTT: Icke-MAINT agent måste hålla sig inom 'src/features/${targetDomain}/'. Försökte skriva till: ${relPath}`);
    }
  } else {
    if (relPath.startsWith('src/features/') || relPath.startsWith('src/__tests__/')) {
      throw new Error(`KONTRAKTSBROTT: MAINT agent får inte modifiera 'src/features/' eller 'src/__tests__/'. Försökte skriva till: ${relPath}`);
    }

    const allowedMaintPrefixes = ['scripts/', 'doc/', 'src/shared/', 'package.json', 'vite.config.ts', 'src/App.tsx', 'public/', 'motesbryggan.html', 'src/motesbryggan-main.tsx', 'src/motesbryggan-shell.ts'];
    const isAllowed = allowedMaintPrefixes.some(item => {
      if (item.endsWith('/')) {
        return relPath.startsWith(item);
      }
      return relPath === item;
    });

    if (!isAllowed) {
       throw new Error(`KONTRAKTSBROTT: MAINT agent försökte skriva till oskyddad/otillåten fil: ${relPath}`);
    }
  }

  if (fs.existsSync(ticketPath)) {
    const ticketPrompt = fs.readFileSync(ticketPath, 'utf-8');
    const allowedFiles = parseTargetFilesFromHeader(ticketPrompt);
    if (allowedFiles.length > 0 && !allowedFiles.includes(relPath)) {
      throw new Error(`KONTRAKTSBROTT: Filen '${relPath}' finns inte med i biljettens **Målfiler:**.`);
    }
  }

  return relPath;
}
