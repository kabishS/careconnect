import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected application error.',
    };
  }

  componentDidCatch(error, info) {
    console.error('CareConnect UI Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-vh-100 d-flex align-items-center justify-content-center p-4">
          <div className="cc-card p-4 text-center d-flex flex-column align-items-center gap-3 w-100" style={{ maxWidth: '360px' }}>
            <span className="material-symbols-outlined text-danger" style={{ fontSize: '40px' }} aria-hidden="true">
              error
            </span>
            <h1 className="h5 mb-0 fw-bold">Something went wrong</h1>
            <p className="small text-secondary mb-0">
              CareConnect paused to protect your session. Tap Reload below to continue safely.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn cc-btn-primary w-100 py-2"
            >
              Reload CareConnect
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
