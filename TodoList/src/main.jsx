import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

class AppErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error("daymark could not render.", error);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="app-error" role="alert">
          <div>
            <h1>daymark hit an unexpected problem</h1>
            <p>Reload the app. Your saved tasks should still be intact. If this keeps happening, check the browser console for details.</p>
            <details>
              <summary>Error details</summary>
              <code>{this.state.error.message || String(this.state.error)}</code>
            </details>
            <button type="button" onClick={() => window.location.reload()}>Reload daymark</button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
