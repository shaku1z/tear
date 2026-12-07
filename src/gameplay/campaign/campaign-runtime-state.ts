import type { FinaleController, FinaleState } from "./finale-controller";

export interface CinematicProtectionState {
  active: boolean;
  lastMode: string | null;
}

/** Mutable ownership boundary for the Adventure finale, which spans many frames (cinematics PR 8 moves it to ticks). */
export class CampaignRuntimeState {
  finale: FinaleState | null = null;
  cinemaProtectionActive = false;
  lastCinemaPlayerMode: string | null = null;
  finaleController: FinaleController;

  readonly #createFinale: () => FinaleController;

  constructor(createFinale: () => FinaleController) {
    this.#createFinale = createFinale;
    this.finaleController = createFinale();
  }

  reset(): void {
    this.finale = null;
    this.cinemaProtectionActive = false;
    this.lastCinemaPlayerMode = null;
    this.finaleController = this.#createFinale();
  }

  resetFinale(): void {
    this.finale = null;
    this.finaleController = this.#createFinale();
  }

  syncFinale(): FinaleState | null {
    this.finale = this.finaleController.state;
    return this.finale;
  }

  protection(): CinematicProtectionState {
    return { active: this.cinemaProtectionActive, lastMode: this.lastCinemaPlayerMode };
  }

  applyProtection(next: CinematicProtectionState): void {
    this.cinemaProtectionActive = next.active;
    this.lastCinemaPlayerMode = next.lastMode;
  }
}
