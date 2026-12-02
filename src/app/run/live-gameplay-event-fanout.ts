import type { TearGameplayEventBus } from "../../gameplay/runtime/gameplay-events";
import { executeEnvironmentTelemetryIntents } from "../../gameplay/progression/environment-telemetry";
import { verdantTelemetryIntents } from "../../gameplay/progression/verdant-telemetry";
import { paleTelemetryIntents } from "../../gameplay/progression/pale-telemetry";
import type { ProfileStatsPersistence } from "../progress/profile-stats-persistence";

export interface LiveGameplayEventFanOutOptions {
  readonly events: TearGameplayEventBus;
  /** Whether the event may advance persistent biome telemetry. */
  readonly recordsTelemetry: () => boolean;
  readonly profileStats: ProfileStatsPersistence;
}

/** Installs the live runtime's gameplay-event subscription for persistent biome telemetry. */
export function subscribeLiveGameplayEventFanOut(options: LiveGameplayEventFanOutOptions): void {
  options.events.subscribe((event) => {
    if (options.recordsTelemetry()) {
      executeEnvironmentTelemetryIntents(
        [...verdantTelemetryIntents(event), ...paleTelemetryIntents(event)],
        options.profileStats,
      );
    }
  });
}
