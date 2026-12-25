export class HistoryStack<T> {
  private readonly past: T[] = [];
  private readonly max: number;

  constructor(max = 30) {
    this.max = max;
  }

  push(snapshot: T): void {
    this.past.push(structuredClone(snapshot));
    if (this.past.length > this.max) {
      this.past.shift();
    }
  }

  pop(): T | undefined {
    return this.past.pop();
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get size(): number {
    return this.past.length;
  }

  clear(): void {
    this.past.length = 0;
  }
}
