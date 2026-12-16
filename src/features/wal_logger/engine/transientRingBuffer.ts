import { TransientDiagnosticEntry } from '../contracts/walSchema';

export class TransientRingBuffer {
  private capacity: number;
  private entries: TransientDiagnosticEntry[] = [];
  private lastUpdatedAt: string;

  constructor(capacity = 5) {
    this.capacity = capacity;
    this.lastUpdatedAt = new Date().toISOString();
  }

  public push(entry: TransientDiagnosticEntry): void {
    if (this.entries.length >= this.capacity) {
      this.entries.shift(); // FIFO: skriv över äldsta händelse
    }
    this.entries.push(entry);
    if (entry.timestamp && entry.timestamp.trim().length > 0) {
      this.lastUpdatedAt = entry.timestamp;
    } else {
      this.lastUpdatedAt = new Date().toISOString();
    }
  }

  public flush(): void {
    this.entries = [];
    this.lastUpdatedAt = new Date().toISOString();
  }

  public getEntries(): TransientDiagnosticEntry[] {
    return [...this.entries];
  }

  public size(): number {
    return this.entries.length;
  }

  public getCapacity(): number {
    return this.capacity;
  }

  public snapshot(overrideTimestamp?: string) {
    if (overrideTimestamp !== undefined && overrideTimestamp.trim().length === 0) {
      throw new Error('Invalid overrideTimestamp: cannot be empty or whitespace');
    }
    return {
      capacity: this.capacity,
      count: this.entries.length,
      timestamp: overrideTimestamp ?? this.lastUpdatedAt,
      entries: this.getEntries(),
    };
  }

  public serializeCrashDump(overrideTimestamp?: string): string {
    return JSON.stringify(this.snapshot(overrideTimestamp), null, 2);
  }

  public writeCrashDump(_customDir?: string, overrideTimestamp?: string): string {
    return this.serializeCrashDump(overrideTimestamp);
  }
}
