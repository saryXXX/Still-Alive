/** What was taken from the world as it was made. Everything else follows from the seed, so only this has to be kept. */
export class Changes {
  private readonly gone = new Map<string, Set<string>>();

  take(sector: string, thing: string): void {
    const there = this.gone.get(sector);
    if (there) there.add(thing); else this.gone.set(sector, new Set([thing]));
  }
  isGone(sector: string, thing: string): boolean { return this.gone.get(sector)?.has(thing) ?? false; }
  save(): Record<string, string[]> { return Object.fromEntries([...this.gone].map(([id, things]) => [id, [...things].sort()])); }
  restore(saved: Record<string, readonly string[]>): void { this.gone.clear(); for (const [id, things] of Object.entries(saved)) this.gone.set(id, new Set(things)); }
}
