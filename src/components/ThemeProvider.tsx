"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Palette, Check } from "lucide-react";

export type ThemeId = "light" | "dark" | "sepia" | "ocean" | "forest" | "indigo";

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  shortLabel: string;
  bg: string;
  accent: string;
}

export const STUDY_THEMES: ThemeMeta[] = [
  { id: "light", label: "Parchment", shortLabel: "Parchment", bg: "#f6f4ee", accent: "#31593c" },
  { id: "dark", label: "Midnight Ink", shortLabel: "Midnight", bg: "#141615", accent: "#5fa270" },
  { id: "sepia", label: "Warm Sepia", shortLabel: "Sepia", bg: "#f3ead8", accent: "#7c5832" },
  { id: "ocean", label: "Ocean Slate", shortLabel: "Ocean", bg: "#0f172a", accent: "#38bdf8" },
  { id: "forest", label: "Forest Study", shortLabel: "Forest", bg: "#0f1c16", accent: "#34d399" },
  { id: "indigo", label: "Royal Indigo", shortLabel: "Indigo", bg: "#f4f6fb", accent: "#4338ca" },
];

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (id: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>("light");

  useEffect(() => {
    const saved = localStorage.getItem("nifes_theme") as ThemeId | null;
    const valid = STUDY_THEMES.some((t) => t.id === saved) ? (saved as ThemeId) : "light";
    setThemeState(valid);
    document.documentElement.setAttribute("data-theme", valid);
  }, []);

  const setTheme = (id: ThemeId) => {
    setThemeState(id);
    document.documentElement.setAttribute("data-theme", id);
    try {
      localStorage.setItem("nifes_theme", id);
    } catch {}
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemePickerDropdown() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onClick = () => setOpen(false);
    if (open) window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [open]);

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-9 h-9 inline-flex items-center justify-center rounded-xs border transition-colors cursor-pointer"
        style={{
          backgroundColor: "var(--paper)",
          borderColor: "var(--paper-ruled)",
          color: "var(--ink)",
        }}
        title="Choose Study Theme"
        aria-label="Choose Study Theme"
      >
        <Palette className="w-4 h-4" />
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-56 p-2 rounded-sm shadow-xl z-50"
          style={{
            backgroundColor: "var(--paper-bright)",
            border: "1px solid var(--paper-ruled)",
          }}
        >
          <div
            className="font-mono-code text-[11px] uppercase tracking-wider px-2 pb-2 mb-1.5"
            style={{
              color: "var(--ink-muted)",
              borderBottom: "1px solid var(--paper-ruled)",
            }}
          >
            Study Theme
          </div>
          <div className="flex flex-col gap-1">
            {STUDY_THEMES.map((t) => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTheme(t.id);
                    setOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xs text-sm text-left cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? "var(--sage-light)" : "transparent",
                    border: active ? "1px solid var(--sage)" : "1px solid transparent",
                    color: "var(--ink)",
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  <span
                    className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: t.bg,
                      border: "1px solid rgba(128,128,128,0.4)",
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: t.accent }}
                    />
                  </span>
                  <span className="flex-1">{t.label}</span>
                  {active && <Check className="w-3.5 h-3.5" style={{ color: "var(--sage)" }} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function ThemeSwatchGrid() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {STUDY_THEMES.map((t) => {
        const active = theme === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => setTheme(t.id)}
            className="flex items-center gap-2 px-2.5 py-2 rounded-xs text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: active ? "var(--sage-light)" : "var(--paper)",
              border: active ? "1px solid var(--sage)" : "1px solid var(--paper-ruled)",
              color: "var(--ink)",
            }}
          >
            <span
              className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0"
              style={{
                backgroundColor: t.bg,
                border: "1px solid rgba(128,128,128,0.4)",
              }}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.accent }} />
            </span>
            <span>{t.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
