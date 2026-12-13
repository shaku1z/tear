import { afterEach, describe, expect, it, vi } from "vitest";
import { createLayerCache, releaseLayers } from "../../src/presentation/layer-cache";

/** A stand-in offscreen canvas: a 2D context that records nothing, and a size that can be released. */
class FakeOffscreen {
  constructor(
    public width: number,
    public height: number,
  ) {}
  getContext() {
    return { scale: vi.fn(), translate: vi.fn() };
  }
}

const target = () =>
  ({
    drawImage: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
  }) as unknown as CanvasRenderingContext2D & {
    drawImage: ReturnType<typeof vi.fn>;
    translate: ReturnType<typeof vi.fn>;
  };

const box = { x: 10, y: 20, w: 100, h: 50 };

describe("layer cache: paint once, copy each frame", () => {
  afterEach(() => {
    releaseLayers();
    vi.unstubAllGlobals();
  });

  it("paints a layer once and copies it on every later frame", () => {
    vi.stubGlobal("OffscreenCanvas", FakeOffscreen);
    const cache = createLayerCache(4),
      screen = target(),
      paint = vi.fn();
    for (let frame = 0; frame < 5; frame += 1) cache.draw(screen, "cover:a", box, 2, paint, 6);
    expect(paint).toHaveBeenCalledTimes(1);
    expect(paint).toHaveBeenCalledWith(expect.anything(), 100, 50);
    expect(screen.drawImage).toHaveBeenCalledTimes(5);
    // The pad grows the copy around the box: the layer is 112 x 62 CSS px at twice the pixels.
    const [layer, x, y, w, h] = screen.drawImage.mock.calls[0] as [FakeOffscreen, number, number, number, number];
    expect([x, y, w, h]).toEqual([4, 14, 112, 62]);
    expect([layer.width, layer.height]).toEqual([224, 124]);
  });

  it("paints again for a new key or a new size", () => {
    vi.stubGlobal("OffscreenCanvas", FakeOffscreen);
    const cache = createLayerCache(4),
      paint = vi.fn();
    cache.draw(target(), "cover:a", box, 1, paint);
    cache.draw(target(), "cover:b", box, 1, paint);
    cache.draw(target(), "cover:a", { ...box, w: 120 }, 1, paint);
    expect(paint).toHaveBeenCalledTimes(3);
  });

  it("holds at most its limit, dropping the layer used longest ago", () => {
    vi.stubGlobal("OffscreenCanvas", FakeOffscreen);
    const cache = createLayerCache(2),
      paint = vi.fn();
    cache.draw(target(), "a", box, 1, paint);
    cache.draw(target(), "b", box, 1, paint);
    cache.draw(target(), "a", box, 1, paint); // a is used again, so b is now the oldest
    cache.draw(target(), "c", box, 1, paint); // drops b
    expect(paint).toHaveBeenCalledTimes(3);
    cache.draw(target(), "a", box, 1, paint);
    expect(paint).toHaveBeenCalledTimes(3);
    cache.draw(target(), "b", box, 1, paint);
    expect(paint).toHaveBeenCalledTimes(4);
  });

  it("gives every layer's memory back when the screens that paint them close", () => {
    vi.stubGlobal("OffscreenCanvas", FakeOffscreen);
    const cache = createLayerCache(4),
      screen = target(),
      paint = vi.fn();
    cache.draw(screen, "a", box, 1, paint);
    const [layer] = screen.drawImage.mock.calls[0] as [FakeOffscreen];
    releaseLayers();
    expect([layer.width, layer.height]).toEqual([0, 0]);
    cache.draw(screen, "a", box, 1, paint);
    expect(paint).toHaveBeenCalledTimes(2);
  });

  it("paints straight onto the target where no layer can be made", () => {
    vi.stubGlobal("OffscreenCanvas", undefined);
    const cache = createLayerCache(4),
      screen = target(),
      paint = vi.fn();
    cache.draw(screen, "a", box, 1, paint);
    expect(paint).toHaveBeenCalledWith(screen, 100, 50);
    expect(screen.translate).toHaveBeenCalledWith(10, 20);
    expect(screen.drawImage).not.toHaveBeenCalled();
  });
});
