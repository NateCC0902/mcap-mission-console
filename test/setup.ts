import "@testing-library/jest-dom";

// --- jsdom polyfills for components that touch browser-only APIs -------------

// uPlot (MiniChart) queries matchMedia for DPI; jsdom has no implementation.
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

// ResizeObserver drives MiniChart's setSize; stub it.
if (!("ResizeObserver" in globalThis)) {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// uPlot constructs Path2D for series paths; jsdom doesn't define it.
if (!("Path2D" in globalThis)) {
  (globalThis as { Path2D?: unknown }).Path2D = class {
    moveTo() {}
    lineTo() {}
    arc() {}
    rect() {}
    closePath() {}
    addPath() {}
  };
}

// jsdom has no 2D canvas backend; uPlot (MiniChart) and the camera canvas call
// getContext("2d"). Return a no-op context so they render without throwing.
if (typeof HTMLCanvasElement !== "undefined") {
  const noopCtx = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === "canvas") return undefined;
        if (prop === "measureText") return () => ({ width: 0 });
        if (prop === "getImageData") return () => ({ data: new Uint8ClampedArray(4) });
        if (prop === "createLinearGradient" || prop === "createRadialGradient")
          return () => ({ addColorStop: () => {} });
        return () => {};
      },
    },
  );
  HTMLCanvasElement.prototype.getContext = (() => noopCtx) as unknown as HTMLCanvasElement["getContext"];
}
