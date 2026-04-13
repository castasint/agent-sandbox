import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { ArtifactProvider } from "./context/ArtifactContext.jsx";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ArtifactProvider>
      <App />
    </ArtifactProvider>
  </React.StrictMode>
);
