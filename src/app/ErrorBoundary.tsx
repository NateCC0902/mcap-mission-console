import { Component, type ErrorInfo, type ReactNode } from "react";

// One bad card must not blank the whole console (design.md §6 / P5-T2).
interface Props {
  children: ReactNode;
  /** optional label for which subtree failed */
  label?: string;
}
interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("panel error:", this.props.label ?? "", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            padding: 16,
            margin: 8,
            border: "1px solid rgba(248,113,113,0.3)",
            background: "rgba(248,113,113,0.06)",
            borderRadius: 12,
            color: "#f3b0b0",
            fontFamily: "var(--font-mono)",
            fontSize: 12,
          }}
        >
          {this.props.label ? `${this.props.label}: ` : ""}
          {this.state.error.message}
        </div>
      );
    }
    return this.props.children;
  }
}
