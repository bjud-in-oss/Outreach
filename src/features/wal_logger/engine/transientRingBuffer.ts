import { TransientDiagnosticEntry } from '../contracts/walSchema';

export class TransientRingBuffer {
  private capacity: number;
  private entries: TransientDiagnosticEntry[] = [];

  constructor(capacity = 5) {
    this.capacity = capacity;
  }

  public push(entry: TransientDiagnosticEntry): void {
    if (this.entries.length >= this.capacity) {
      this.entries.shift(); // FIFO: skriv över äldsta händelse
    }
    this.entries.push(entry);
  }

  public flush(): void {
    this.entries = [];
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

  public snapshot() {
    return {
      capacity: this.capacity,
      count: this.entries.length,
      timestamp: new Date().toISOString(),
      entries: this.getEntries(),
    };
  }

  public serializeCrashDump(): string {
    return JSON.stringify(this.snapshot(), null, 2);
  }

  public writeCrashDump(_customDir?: string): string {
    return this.serializeCrashDump();
  }
}
