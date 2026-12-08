"use client";

import React, { useState } from "react";

const BUTTONS = [
  "sin(", "cos(", "tan(", "(",
  "log(", "ln(", "√(", ")",
  "π", "e", "^", "C",
  "7", "8", "9", "÷",
  "4", "5", "6", "×",
  "1", "2", "3", "-",
  "0", ".", "⌫", "+",
];

export default function CalculatorPage() {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState("");

  const evaluate = (raw: string) => {
    try {
      const sanitized = raw
        .replace(/×/g, "*")
        .replace(/÷/g, "/")
        .replace(/π/g, `(${Math.PI})`)
        .replace(/\be\b/g, `(${Math.E})`)
        .replace(/√\(/g, "Math.sqrt(")
        .replace(/sin\(/g, "Math.sin((Math.PI/180)*")
        .replace(/cos\(/g, "Math.cos((Math.PI/180)*")
        .replace(/tan\(/g, "Math.tan((Math.PI/180)*")
        .replace(/log\(/g, "Math.log10(")
        .replace(/ln\(/g, "Math.log(")
        .replace(/\^/g, "**");
      // eslint-disable-next-line no-new-func
      const val = Function(`"use strict"; return (${sanitized})`)();
      if (typeof val === "number" && Number.isFinite(val)) {
        setResult(String(Number(val.toFixed(8))));
      } else {
        setResult("Error");
      }
    } catch {
      setResult("Invalid expression");
    }
  };

  const onPress = (btn: string) => {
    if (btn === "C") {
      setExpr("");
      setResult("");
    } else if (btn === "⌫") {
      setExpr((e) => e.slice(0, -1));
    } else {
      setExpr((e) => e + btn);
    }
  };

  return (
    <div className="max-w-md space-y-6">
      <div>
        <h1 className="font-serif-editorial text-3xl font-semibold">Scientific Calculator</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Trigonometry (degrees), logarithms, roots, and powers.
        </p>
      </div>

      <div className="surface-card p-5 space-y-4">
        <div className="surface-inset p-4 text-right min-h-20">
          <div className="font-mono-code text-lg break-all">{expr || "0"}</div>
          <div className="font-mono-code text-sm mt-1 font-semibold" style={{ color: "var(--sage)" }}>
            {result}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {BUTTONS.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onPress(b)}
              className="py-3 font-mono-code text-sm font-semibold rounded-xs cursor-pointer"
              style={{
                backgroundColor: b === "C" ? "var(--red-light)" : "var(--paper)",
                color: b === "C" ? "var(--red)" : "var(--ink)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              {b}
            </button>
          ))}
          <button type="button" onClick={() => evaluate(expr)} className="btn-ink col-span-4 py-3 font-mono-code text-base">
            =
          </button>
        </div>
      </div>
    </div>
  );
}
