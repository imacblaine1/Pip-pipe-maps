import {Component, type ErrorInfo, type ReactNode} from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-dvh w-full items-center justify-center bg-[#f4f3ef] p-6">
          <div className="max-w-md rounded-2xl border border-[#d4d1c9] bg-white p-6 text-center shadow-sm">
            <h1 className="text-base font-semibold text-[#1a2026]">Something went wrong</h1>
            <p className="mt-2 text-xs leading-relaxed text-[#525c66]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#1f4e5f] px-4 text-xs font-semibold text-white hover:bg-[#173c4a]"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
