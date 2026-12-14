import { createCombatSoundPlayer } from "../../src/app/combat/live-combat-action-ports";
import { createLegacySynthFacade } from "../../src/audio/legacy-synth";
import { createBrowserAudioContextHandoff } from "../../src/audio/audio-context-handoff";
import { BOSS_PRESENTATION } from "../../src/gameplay/entities/enemy-types/boss-runtime";
import { describe, expect, it, vi } from "vitest";
import { SYNTHESIZED_SFX_CUE_ROUTES, synthesizedSfxRoute } from "../../src/audio/synth-cue-routing";

describe("synthesized SFX cue routing", () => {
  it("keeps the complete authored catalogue on explicit semantic buses", () => {
    expect(Object.keys(SYNTHESIZED_SFX_CUE_ROUTES)).toHaveLength(64);
    expect(new Set(Object.values(SYNTHESIZED_SFX_CUE_ROUTES))).toEqual(
      new Set(["weapons", "enemies", "player", "environment"]),
    );
    expect(SYNTHESIZED_SFX_CUE_ROUTES).toMatchObject({
      swing: "weapons",
      wardenClash: "enemies",
      hurt: "player",
      platformRebuild: "environment",
    });
  });

  it("resolves only declared cue properties", () => {
    expect(synthesizedSfxRoute("parry")).toBe("weapons");
    expect(synthesizedSfxRoute("ui")).toBeUndefined();
    expect(synthesizedSfxRoute("setMusicTheme")).toBeUndefined();
    expect(synthesizedSfxRoute(Symbol("cue"))).toBeUndefined();
  });
});

it("delivers combat contacts and every authored boss cue through the live sound port", () => {
  const sfx = vi.mockObject(createLegacySynthFacade({ audioContextHandoff: createBrowserAudioContextHandoff() }));
  const names = new Set(["launch", "updraft", "parry", "counter", "deflect", "slam"]);
  for (const profile of Object.values(BOSS_PRESENTATION)) {
    for (const event of Object.values(profile)) if (event.cue) names.add(event.cue);
  }
  let weapon = "hammer";
  const play = createCombatSoundPlayer(sfx, () => weapon);
  play("swing", 3200);
  expect(sfx.swing).toHaveBeenCalledWith(3200, expect.objectContaining({ duration: 0.285 }));
  weapon = "chainblade";
  play("swing", 2300);
  expect(sfx.swing).toHaveBeenLastCalledWith(2300, expect.objectContaining({ doublePulse: true }));
  play("hit", true);
  expect(sfx.hit).toHaveBeenCalledWith(true);
  for (const name of names) {
    play(name);
    expect(sfx[name as keyof typeof sfx], name).toHaveBeenCalledOnce();
  }
});
