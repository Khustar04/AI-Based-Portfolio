import { Component } from "react";

export default class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error("Portfolio render error", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="min-h-screen grid place-items-center bg-slate-50 px-6 text-slate-900 dark:bg-slate-950 dark:text-white">
        <section className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-2xl font-bold">This page could not load</h1>
          <p role="alert" className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            Something went wrong while displaying the portfolio. Reload the page or return home.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700">
              Reload page
            </button>
            <a href="/" className="rounded-xl border border-slate-300 px-5 py-3 font-semibold dark:border-slate-700">
              Return home
            </a>
          </div>
        </section>
      </main>
    );
  }
}
