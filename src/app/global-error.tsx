"use client";

import React from "react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f6f4ee",
          color: "#161816",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            backgroundColor: "#fbfaf6",
            border: "1px solid #e5e1d5",
            padding: "32px",
            textAlign: "center",
          }}
        >
          <p
            style={{
              fontFamily: "monospace",
              fontSize: "11px",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#b8741a",
              margin: "0 0 10px",
            }}
          >
            NIFES FUTMINNA · STUDY HUB
          </p>
          <h1
            style={{
              fontFamily: "Georgia, serif",
              fontSize: "24px",
              margin: "0 0 12px",
            }}
          >
            We Are Working on It
          </h1>
          <p
            style={{
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#353b37",
              margin: "0 0 20px",
            }}
          >
            A temporary service issue occurred. Your account and progress are safe — please reload
            in a moment.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              backgroundColor: "#161816",
              color: "#fbfaf6",
              border: "none",
              padding: "10px 22px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reload Study Hub
          </button>
        </div>
      </body>
    </html>
  );
}
