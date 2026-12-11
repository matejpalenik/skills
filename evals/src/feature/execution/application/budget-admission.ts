import type { Budget, Reservation } from "../domain/budget.js";

export class BudgetAdmission {
  readonly #budget: Budget;
  readonly #waiters = new Set<() => void>();

  public constructor(budget: Budget) {
    this.#budget = budget;
  }

  public get status(): Budget["status"] {
    return this.#budget.status;
  }

  public async reserve(
    kind: Reservation["kind"],
    signal: AbortSignal,
    trial?: string,
  ): Promise<Reservation | undefined> {
    while (!signal.aborted) {
      const reservation = this.#budget.reserve(kind, trial);
      if (reservation || !this.#budget.mayBecomeAvailable(kind, trial))
        return reservation;
      await new Promise<void>((resolve) => {
        const wake = () => {
          signal.removeEventListener("abort", wake);
          this.#waiters.delete(wake);
          resolve();
        };
        this.#waiters.add(wake);
        signal.addEventListener("abort", wake, { once: true });
        if (signal.aborted) wake();
      });
    }
    return undefined;
  }

  public reconcile(reservation: Reservation, measured: number | null): void {
    this.#budget.reconcile(reservation, measured);
    for (const wake of this.#waiters) wake();
  }

  public restore(
    kind: Reservation["kind"],
    measured: number | null,
    trial?: string,
  ): void {
    this.#budget.restore(kind, measured, trial);
  }

  public releaseUnused(): void {
    this.#budget.releaseUnused();
  }
}
