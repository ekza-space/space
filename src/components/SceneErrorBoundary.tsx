import { tr } from "../i18n";
import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  onFailed?: () => void;
  resetKey?: string;
  /** Undefined is legacy mode; null is Studio without a configured return URL. */
  studioReturnUrl?: string | null;
};
type State = { error: Error | null };

/**
 * Keeps the chrome (header, status card, mint button) alive when the 3D scene
 * throws — most commonly "Error creating WebGL context" on blocked GPUs,
 * private Safari tabs or remote desktops.
 */
export default class SceneErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onFailed?.();
    console.error("[scene] render failed", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const webgl = /webgl/i.test(error.message);
    const studioPreview = this.props.studioReturnUrl !== undefined;
    return (
      <div className="fixed inset-0 z-[9450] flex items-center justify-center bg-[#05060a] px-6 text-center text-white">
        <div className="max-w-md">
          <div className="text-lg font-semibold">
            {webgl ? tr("3D is unavailable in this browser") : tr("The scene could not start")}
          </div>
          <p className="mt-2 text-sm leading-6 text-white/65">
            {webgl
              ? tr("WebGL is disabled or not supported here. Try another browser, enable hardware acceleration, or open this page on a device with a GPU. {0}", studioPreview ? tr("Your approved publication is still available in Studio.") : tr("Minting and ownership still work from the catalogue."))
              : error.message}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10"
            >
              {tr("Reload")}
            </button>
            {(!studioPreview || this.props.studioReturnUrl) && <a
              href={studioPreview ? this.props.studioReturnUrl! : "/mint"}
              className="rounded-lg bg-cyan-400 px-3 py-2 text-sm font-semibold text-black hover:bg-cyan-300"
            >
              {studioPreview ? tr("Back to Studio") : tr("Open catalogue")}
            </a>}
          </div>
        </div>
      </div>
    );
  }
}
