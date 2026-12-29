export function normalizeTicketId(rawId: string): string {
  let cleaned = rawId.trim();
  if (cleaned.toLowerCase().endsWith('.md')) {
    cleaned = cleaned.slice(0, -3);
  }
  return cleaned.toUpperCase();
}

export function parseRequiredFiles(ticketText: string): { files: string[]; testExtension: 'ts' | 'tsx' } {
  const lines = ticketText.split('\n');
  const files: string[] = [];
  let inFilesSection = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^[#* \t]*Målfiler[:\s]*/i.test(trimmed)) {
      inFilesSection = true;
      for (const match of trimmed.matchAll(/(?:`|'|")?([a-zA-Z0-9_\-./]+\.(?:tsx|ts))\b/g)) {
        const cleanPath = match[1].replace(/[`'"]/g, '');
        if (!files.includes(cleanPath)) files.push(cleanPath);
      }
      if (files.length > 0) { inFilesSection = false; break; }
      continue;
    }

    if (inFilesSection) {
      if (trimmed === '') { inFilesSection = false; continue; }
      if (/^#{1,6}\s+/.test(trimmed) || /^\*\*/.test(trimmed)) { inFilesSection = false; break; }
      for (const match of trimmed.matchAll(/(?:`|'|")?([a-zA-Z0-9_\-./]+\.(?:tsx|ts))\b/g)) {
        const cleanPath = match[1].replace(/[`'"]/g, '');
        if (!files.includes(cleanPath)) files.push(cleanPath);
      }
    }
  }

  return { files, testExtension: files.some((f) => f.endsWith('.tsx')) ? 'tsx' : 'ts' };
}

export function parseAcceptanceSection(ticketText: string): {
  acceptanceCount: number;
  requiredCalls: string[];
  warning?: string;
} {
  const lines = ticketText.split('\n');
  let inAcceptanceSection = false;
  let acceptanceSectionLines: string[] = [];
  const banned = new Set(['expect','vi','fs','path','z','async','await','describe','it','test','if','for','while','switch','catch','return','typeof','new','require','tobe','toequal','tobetruthy','tobefalsy','tonothavebeencalledwith','status','verified','set']);
  const common = new Set(['anropa', 'for', 'för', 'att', 'starta', 'och', 'fortsatta', 'fortsätta', 'vi', 'forvantar', 'förväntar', 'oss', 'har', 'här', 'ignoreras', 'rubriker', 'exempel', 'konstruktorer']);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^(?:\*\*|#{1,4}\s+)[^\r\n]*Mekanis(?:k|kt) Acceptans[^\r\n]*/i.test(trimmed)) {
      inAcceptanceSection = true;
      acceptanceSectionLines.push(line);
      continue;
    }

    if (inAcceptanceSection) {
      if (trimmed !== '' && /^#{1,6}\s+/.test(trimmed)) { break; }
      acceptanceSectionLines.push(line);
    }
  }

  const sectionText = acceptanceSectionLines.join('\n').trim();
  if (!inAcceptanceSection || sectionText === '') {
    return {
      acceptanceCount: 0,
      requiredCalls: [],
      warning: 'Mekanisk Acceptans-sektion saknas eller är tom.',
    };
  }

  const linesInSec = sectionText.split('\n');
  let acceptanceCount = 0;
  const requiredCallsMap = new Set<string>();

  for (const line of linesInSec) {
    if (/^\s*\d+\.\s+/.test(line)) { acceptanceCount++; }

    const matches = line.matchAll(/\b([a-z][a-zA-Z0-9_$]*)(?:\s*\()?/gi);
    for (const match of matches) {
      const funcName = match[1];
      const lowerName = funcName.toLowerCase();
      if (!banned.has(lowerName) && !common.has(lowerName)) {
        requiredCallsMap.add(funcName);
      }
    }
  }

  if (acceptanceCount === 0) {
    return {
      acceptanceCount: 0,
      requiredCalls: Array.from(requiredCallsMap),
      warning: 'Mekanisk Acceptans-sektion innehåller inga numrerade punkter.',
    };
  }

  return { acceptanceCount, requiredCalls: Array.from(requiredCallsMap) };
}

export function parseTicketStatuses(ticketsMd: string): Record<string, 'VERIFIED' | 'READY' | 'SUPERSEDED'> {
  const lines = ticketsMd.split('\n');
  const statuses: Record<string, 'VERIFIED' | 'READY' | 'SUPERSEDED'> = {};

  for (const line of lines) {
    const trimmed = line.trim();
    const ticketMatch = trimmed.match(/(?:[-*]|\d+\.)\s+(?:\[([ xX])\]\s+)?(\*\*|`)?(TCK-(?:MAINT-)?\d+[A-Z0-9-]*)\2?/i);
    if (ticketMatch && ticketMatch[3]) {
      const ticketId = ticketMatch[3].toUpperCase();
      const isChecked = ticketMatch[1] !== undefined && ticketMatch[1].toLowerCase() === 'x';
      const isSuperseded = /\bsuperseded\b/i.test(trimmed);

      if (isSuperseded) {
        statuses[ticketId] = 'SUPERSEDED';
      } else if (isChecked) {
        statuses[ticketId] = 'VERIFIED';
      } else {
        statuses[ticketId] = 'READY';
      }
    }
  }

  return statuses;
}

export function checkPrerequisites(ticketText: string, ticketsMd: string): { satisfied: boolean; missing: string[] } {
  const lines = ticketText.split('\n');
  const requiredPrereqs: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#*\s*Förutsättning/i.test(trimmed) || /^\*\*Förutsättning/i.test(trimmed)) {
      const parts = trimmed.split(/Förutsättning[:\s]*/i);
      const rest = parts[1] || trimmed;
      const matches = rest.match(/(TCK-(?:MAINT-)?\d+[A-Z0-9-]*)/gi);
      if (matches) {
        for (const m of matches) { requiredPrereqs.push(m.toUpperCase()); }
      }
    }
  }

  const statuses = parseTicketStatuses(ticketsMd);
  const missing: string[] = [];

  for (const prereq of requiredPrereqs) {
    if (statuses[prereq] !== 'VERIFIED') { missing.push(prereq); }
  }

  return { satisfied: missing.length === 0, missing };
}

export function extractPublicExportSignatures(sourceCode: string): string[] {
  const lines = sourceCode.split('\n');
  const signatures: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed.startsWith('export ')) continue;
    const clean = trimmed.replace(/^export\s+/, '');
    const validPrefixes = ['function ', 'async function ', 'const ', 'let ', 'var ', 'type ', 'interface ', 'enum '];
    if (!validPrefixes.some(p => clean.startsWith(p))) continue;

    let depth = (clean.match(/\(/g) || []).length - (clean.match(/\)/g) || []).length;
    let sig = clean;

    if ((clean.startsWith('function ') || clean.startsWith('async function ')) && depth >= 0) {
      const parts = [clean];
      let added = 0;
      while (depth > 0 && added < 15 && i + 1 < lines.length) {
        i++;
        added++;
        const next = lines[i].trim();
        if (next === '' || next.startsWith('//')) continue;
        parts.push(next);
        depth += (next.match(/\(/g) || []).length - (next.match(/\)/g) || []).length;
      }
      sig = parts.join(' ');
    }

    if (sig.endsWith('{')) {
      sig = sig.slice(0, -1).trim() + ' { ... }';
    } else if (sig.endsWith('{}')) {
      sig = sig.slice(0, -2).trim() + ' { ... }';
    }
    signatures.push(sig);
  }

  return signatures;
}
