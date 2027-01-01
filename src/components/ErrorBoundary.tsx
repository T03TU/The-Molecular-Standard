import { Component, type ErrorInfo, type ReactNode } from 'react';
import { friendlyFirestoreMessage } from '../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: friendlyFirestoreMessage(error),
    };
  }

  public componentDidCatch(error: Error, _info: ErrorInfo): void {
    console.error('Unhandled application error:', friendlyFirestoreMessage(error));
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-obsidian text-ivory flex items-center justify-center p-6">
          <div className="w-full max-w-md border border-line bg-panel p-8 rounded-xl">
            <p className="text-xs font-medium text-gold tracking-wider uppercase mb-2">
              The Molecular Standard
            </p>
            <h1 className="font-serif text-3xl text-gold-bright mb-3">
              Something went wrong
            </h1>
            <p className="text-sm text-stone mb-6 leading-relaxed">
              {this.state.message || 'An unexpected error interrupted this view.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer"
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
