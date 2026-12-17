
import React from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "react-hot-toast";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />

    <Toaster
      position="top-right"
      toastOptions={{
        duration: 3000,
        style: {
          background: "#18181b",
          color: "#fafafa",
          borderRadius: "12px",
          fontSize: "14px",
          padding: "12px 16px",
          border: "1px solid rgb(255 255 255 / 0.08)",
          boxShadow: "0 12px 32px -8px rgb(0 0 0 / 0.35)",
        },
      }}
    />
  </React.StrictMode>
);
