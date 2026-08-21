import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Keeps the chrome (header, status card, mint button) alive when the 3D scene
 * throws — most commonly "Error creating WebGL context" on blocked GPUs,
 * private Safari tabs or remote desktops.
 */
export default class SceneErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[scene] render failed", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const webgl = /webgl/i.test(error.message);
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#05060a] px-6 text-center text-white">
        <div className="max-w-md">
          <div className="text-lg font-semibold">
            {webgl ? "3D is unavailable in this browser" : "The scene could not start"}
          </div>
          <p className="mt-2 text-sm leading-6 text-white/65">
            {webgl
              ? "WebGL is disabled or not supported here. Try another browser, enable hardware acceleration, or open this page on a device with a GPU. Minting and ownership still work from the catalogue."
              : error.message}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10"
            >
              Reload
            </button>
            <a
              href="/mint"
              className="rounded-lg bg-cyan-400 px-3 py-2 text-sm font-semibold text-black hover:bg-cyan-300"
            >
              Open catalogue
            </a>
          </div>
        </div>
      </div>
    );
  }
}
