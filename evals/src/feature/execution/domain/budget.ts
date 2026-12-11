interface EstimatedLimit {
  readonly unit: "tokens" | "usd-micros";
  readonly limit: number;
  readonly perOperation: number;
}

export interface Reservation {
  readonly kind: "agent" | "judge";
  readonly units: number;
}

export class Budget {
  readonly #maxAttempts: number;
  readonly #estimate: EstimatedLimit | undefined;
  readonly #active = new Set<Reservation>();
  readonly #mates = new Map<string, string>();
  readonly #started = new Set<string>();
  readonly #held = new Set<string>();
  #attempts = 0;
  #spent = 0;
  #reserved = 0;

  public constructor(
    maxAttempts: number,
    estimate?: EstimatedLimit,
    pairs: readonly (readonly [string, string])[] = [],
  ) {
    this.#maxAttempts = maxAttempts;
    this.#estimate = estimate;
    for (const [left, right] of pairs) {
      this.#mates.set(left, right);
      this.#mates.set(right, left);
    }
  }

  public reserve(
    kind: Reservation["kind"],
    trial?: string,
  ): Reservation | undefined {
    const units = this.#estimate?.perOperation ?? 0;
    const agent = kind === "agent";
    const held = agent && trial !== undefined && this.#held.has(trial);
    const mate = agent ? this.#unstartedMate(trial) : undefined;
    const slots = mate === undefined ? 1 : 2;
    if (!held && !this.#fits(kind, slots, this.#reserved)) return undefined;
    if (agent) this.#start(trial, mate);
    const reservation = Object.freeze({ kind, units });
    this.#reserved += units;
    this.#active.add(reservation);
    return reservation;
  }

  public mayBecomeAvailable(
    kind: Reservation["kind"],
    trial?: string,
  ): boolean {
    const slots =
      kind === "agent" && this.#unstartedMate(trial) !== undefined ? 2 : 1;
    // Queued counterparts cannot release resources while the current trial is grading.
    return (
      this.#estimate !== undefined &&
      this.#reserved > 0 &&
      this.#fits(kind, slots, 0)
    );
  }

  public reconcile(reservation: Reservation, measured: number | null): void {
    if (!this.#active.delete(reservation))
      throw new RangeError("Unknown budget reservation");
    this.#reserved -= reservation.units;
    this.#spent += this.#estimate ? (measured ?? reservation.units) : 0;
  }

  public restore(
    kind: Reservation["kind"],
    measured: number | null,
    trial?: string,
  ): void {
    // Durable attempt starts reconstruct initial paired admission during recovery.
    if (kind === "agent") this.#start(trial, this.#unstartedMate(trial));
    this.#spent += this.#estimate
      ? (measured ?? this.#estimate.perOperation)
      : 0;
  }

  public releaseUnused(): void {
    this.#held.clear();
  }

  public get status(): {
    readonly attempts: number;
    readonly spent: number;
    readonly reserved: number;
    readonly overshoot: number;
  } {
    return {
      attempts: this.#attempts,
      spent: this.#spent,
      reserved: this.#reserved + this.#heldUnits(),
      overshoot: Math.max(0, this.#spent - (this.#estimate?.limit ?? 0)),
    };
  }

  #unstartedMate(trial: string | undefined): string | undefined {
    if (trial === undefined || this.#started.has(trial)) return undefined;
    const mate = this.#mates.get(trial);
    return mate !== undefined && !this.#started.has(mate) ? mate : undefined;
  }

  #start(trial: string | undefined, mate: string | undefined): void {
    this.#attempts += 1;
    if (trial === undefined) return;
    this.#started.add(trial);
    this.#held.delete(trial);
    if (mate !== undefined) this.#held.add(mate);
  }

  #fits(
    kind: Reservation["kind"],
    slots: number,
    activeUnits: number,
  ): boolean {
    return (
      (kind !== "agent" ||
        this.#attempts + this.#held.size + slots <= this.#maxAttempts) &&
      (this.#estimate === undefined ||
        this.#spent +
          activeUnits +
          this.#heldUnits() +
          slots * this.#estimate.perOperation <=
          this.#estimate.limit)
    );
  }

  #heldUnits(): number {
    return this.#held.size * (this.#estimate?.perOperation ?? 0);
  }
}
