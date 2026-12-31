import { z } from 'zod';

export const CycleIdSchema = z.string().trim().min(1);
export const CykelDiffOptionsSchema = z.object({ excludeTests: z.boolean().optional() });
export type CykelDiffOptions = z.infer<typeof CykelDiffOptionsSchema>;

export const CykelDiffStatusSchema = z.enum(['SKAPAD', 'ANDRAD', 'RADERAD']);
export type CykelDiffStatus = z.infer<typeof CykelDiffStatusSchema>;

export const CykelDiffFilSchema = z.object({
  filVag: z.string().min(1),
  status: CykelDiffStatusSchema,
  fore: z.string().optional(),
  efter: z.string().optional(),
});
export type CykelDiffFil = z.infer<typeof CykelDiffFilSchema>;

export const CykelDiffResultatSchema = z.object({
  cycleId: z.string().min(1),
  andradeFiler: z.array(CykelDiffFilSchema),
  diffText: z.string(),
});
export type CykelDiffResultat = z.infer<typeof CykelDiffResultatSchema>;

export interface VfsCycleSnapshotStore {
  getFile(path: string): string | undefined;
  setFile(path: string, content: string): void;
  hasFile(path: string): boolean;
  deleteFile(path: string): boolean;
  listFiles(): string[];
  getAllFiles(): Record<string, string>;
  getAktivtCycleId(): string | null;
  skapaSnapshot(cycleId: string): void;
  aterstallSnapshot(cycleId: string): void;
  hamtaCykelDiff(cycleId: string, options?: CykelDiffOptions): CykelDiffResultat;
}

export function normalizeVfsPath(rawPath: string): string {
  if (typeof rawPath !== 'string') throw new Error('OGILTIG_VFS_SOKVAG');
  let p = rawPath.replace(/\\/g, '/');
  while (p.length > 0) {
    if (p === '.' || p === '/' || p === './') { p = ''; break; }
    if (p.startsWith('/')) { p = p.slice(1); continue; }
    if (p.startsWith('./')) { p = p.slice(2); continue; }
    if (p.startsWith('../') || p === '..') throw new Error('OGILTIG_VFS_SOKVAG');
    break;
  }
  if (!p) throw new Error('OGILTIG_VFS_SOKVAG');
  const parts = p.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (stack.length === 0) throw new Error('OGILTIG_VFS_SOKVAG');
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  if (stack.length === 0) throw new Error('OGILTIG_VFS_SOKVAG');
  return stack.join('/');
}

export function isProtectedTicketPath(normPath: string): boolean {
  return normPath === 'doc/.TICKETS' || normPath.startsWith('doc/.TICKETS/');
}

function validateCycleId(cycleId: unknown): string {
  const result = CycleIdSchema.safeParse(cycleId);
  if (!result.success) throw new Error('OGILTIG_CYKEL_ROLLBACK');
  return result.data;
}

export function createVfsCycleSnapshotStore(initialFiles?: Record<string, string>): VfsCycleSnapshotStore {
  const currentFiles = new Map<string, string>();
  const snapshots = new Map<string, Map<string, string>>();
  let activeCycleId: string | null = null;

  if (initialFiles) {
    for (const [key, val] of Object.entries(initialFiles)) {
      currentFiles.set(normalizeVfsPath(key), val);
    }
  }

  return {
    getFile(path: string) { return currentFiles.get(normalizeVfsPath(path)); },
    setFile(path: string, content: string) { currentFiles.set(normalizeVfsPath(path), content); },
    hasFile(path: string) { return currentFiles.has(normalizeVfsPath(path)); },
    deleteFile(path: string) { return currentFiles.delete(normalizeVfsPath(path)); },
    listFiles() { return Array.from(currentFiles.keys()).sort(); },
    getAllFiles() {
      const copy: Record<string, string> = {};
      for (const [k, v] of currentFiles.entries()) copy[k] = v;
      return copy;
    },
    getAktivtCycleId() { return activeCycleId; },
    skapaSnapshot(cycleId: string) {
      const validId = validateCycleId(cycleId);
      snapshots.set(validId, new Map(currentFiles));
      activeCycleId = validId;
    },
    aterstallSnapshot(cycleId: string) {
      const validId = validateCycleId(cycleId);
      if (activeCycleId === null || validId !== activeCycleId || !snapshots.has(validId)) {
        throw new Error('OGILTIG_CYKEL_ROLLBACK');
      }
      const snap = snapshots.get(validId)!;
      for (const [path] of Array.from(currentFiles.entries())) {
        if (!isProtectedTicketPath(path) && !snap.has(path)) currentFiles.delete(path);
      }
      for (const [path, origContent] of snap.entries()) {
        if (!isProtectedTicketPath(path)) currentFiles.set(path, origContent);
      }
    },
    hamtaCykelDiff(cycleId: string, options?: CykelDiffOptions): CykelDiffResultat {
      const validId = validateCycleId(cycleId);
      if (activeCycleId === null || validId !== activeCycleId || !snapshots.has(validId)) {
        throw new Error('OGILTIG_CYKEL_ROLLBACK');
      }
      let opts: CykelDiffOptions = {};
      if (options !== undefined) {
        const res = CykelDiffOptionsSchema.safeParse(options);
        if (!res.success) throw new Error('OGILTIG_CYKEL_ROLLBACK');
        opts = res.data;
      }

      const snap = snapshots.get(validId)!;
      const allPaths = new Set([...snap.keys(), ...currentFiles.keys()]);
      const andradeFiler: CykelDiffFil[] = [];

      for (const path of allPaths) {
        if (opts.excludeTests && /(^|\/)__tests__\/|\.(?:test|spec)\.[tj]s$/i.test(path)) continue;
        const snapVal = snap.get(path);
        const currVal = currentFiles.get(path);
        if (snapVal === undefined && currVal !== undefined) {
          andradeFiler.push({ filVag: path, status: 'SKAPAD', efter: currVal });
        } else if (snapVal !== undefined && currVal === undefined) {
          andradeFiler.push({ filVag: path, status: 'RADERAD', fore: snapVal });
        } else if (snapVal !== currVal) {
          andradeFiler.push({ filVag: path, status: 'ANDRAD', fore: snapVal, efter: currVal });
        }
      }

      andradeFiler.sort((a, b) => a.filVag.localeCompare(b.filVag));

      const diffLines: string[] = [];
      for (const item of andradeFiler) {
        diffLines.push(`--- ${item.filVag} (${item.status})`);
        if (item.fore !== undefined) {
          item.fore.split(/\r?\n/).forEach(l => diffLines.push(`- ${l}`));
        }
        if (item.efter !== undefined) {
          item.efter.split(/\r?\n/).forEach(l => diffLines.push(`+ ${l}`));
        }
      }

      return CykelDiffResultatSchema.parse({
        cycleId: validId,
        andradeFiler,
        diffText: diffLines.join('\n'),
      });
    }
  };
}
