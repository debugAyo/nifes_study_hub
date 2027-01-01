"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search, ArrowLeftRight } from "lucide-react";

interface FormulaItem {
  course: string;
  title: string;
  expression: string;
  note: string;
}

const FORMULAS: FormulaItem[] = [
  { course: "PHY 101", title: "Kinematics (Constant Acceleration)", expression: "v = u + at  |  s = ut + 1/2 at^2  |  v^2 = u^2 + 2as", note: "Straight-line motion with uniform acceleration." },
  { course: "PHY 101", title: "Newton's Second Law & Momentum", expression: "F = dp/dt = ma  |  J = F * dt = m(v - u)", note: "Impulse equals change in linear momentum." },
  { course: "PHY 101", title: "Work-Energy & Power", expression: "W = F*s*cos(theta)  |  KE = 1/2 mv^2  |  P = F*v", note: "Conservative systems conserve KE + PE." },
  { course: "PHY 101", title: "Circular Motion & Gravitation", expression: "a_c = v^2 / r = w^2 r  |  F = G m1 m2 / r^2", note: "Centripetal force always points toward the center." },
  { course: "PHY 113", title: "Vector Dot & Cross Products", expression: "A . B = |A||B|cos(theta)  |  |A x B| = |A||B|sin(theta)", note: "Dot product returns a scalar; cross product returns a vector." },
  { course: "MTH 101", title: "Quadratic Formula", expression: "x = (-b +/- sqrt(b^2 - 4ac)) / 2a", note: "Discriminant D = b^2 - 4ac determines root nature." },
  { course: "MTH 101", title: "Binomial Expansion", expression: "(a + b)^n = Sum[ C(n, k) * a^(n-k) * b^k ]", note: "Valid for positive integers n (and |x|<1 for general n)." },
  { course: "MTH 101", title: "Core Trigonometric Identities", expression: "sin^2(x) + cos^2(x) = 1  |  sin(2x) = 2sin(x)cos(x)", note: "Double-angle cosine: cos(2x) = cos^2(x) - sin^2(x)." },
  { course: "MTH 101", title: "Standard Derivatives", expression: "d/dx(x^n) = n x^(n-1)  |  d/dx(e^x) = e^x  |  d/dx(ln x) = 1/x", note: "Chain rule: dy/dx = (dy/du)(du/dx)." },
  { course: "CHM 101", title: "Ideal Gas Law", expression: "PV = nRT  (R = 8.314 J/(mol*K) or 0.08206 L*atm/(mol*K))", note: "Always convert temperature to Kelvin before substituting." },
  { course: "CHM 101", title: "Molarity & Dilution", expression: "n = m / M = C * V  |  C1 * V1 = C2 * V2", note: "Express volume V in dm^3 (L) when C is in mol/dm^3." },
  { course: "CHM 101", title: "pH & Buffer Relation", expression: "pH = -log10[H+]  |  pH + pOH = 14 (at 25 C)", note: "Henderson-Hasselbalch: pH = pKa + log([A-]/[HA])." },
  { course: "EET 111", title: "Ohm's Law & Electrical Power", expression: "V = I * R  |  P = V * I = I^2 * R = V^2 / R", note: "Series resistance adds; parallel uses reciprocals." },
  { course: "MCE 101", title: "Torque & Rotational Power", expression: "tau = r * F * sin(theta)  |  P = tau * omega", note: "Omega (omega) is angular speed in rad/s." },
  { course: "GET 101", title: "Engineering Factor of Safety", expression: "FoS = Ultimate (or Yield) Stress / Working Stress", note: "Must remain strictly greater than 1.0 for safe design." },
];

const CONSTANTS = [
  { name: "Acceleration due to gravity (g)", value: "9.81 m/s^2" },
  { name: "Speed of light in vacuum (c)", value: "2.998 x 10^8 m/s" },
  { name: "Planck constant (h)", value: "6.626 x 10^-34 J*s" },
  { name: "Avogadro constant (N_A)", value: "6.022 x 10^23 mol^-1" },
  { name: "Universal gas constant (R)", value: "8.314 J/(mol*K)" },
  { name: "Boltzmann constant (k_B)", value: "1.381 x 10^-23 J/K" },
  { name: "Elementary charge (e)", value: "1.602 x 10^-19 C" },
  { name: "Permittivity of free space (eps_0)", value: "8.854 x 10^-12 F/m" },
];

type UnitCategory = "Length" | "Mass" | "Pressure" | "Energy" | "Force" | "Speed" | "Power" | "Temperature";

const UNIT_FACTORS: Record<Exclude<UnitCategory, "Temperature">, Record<string, number>> = {
  Length: { m: 1, cm: 0.01, mm: 0.001, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 },
  Mass: { kg: 1, g: 0.001, mg: 0.000001, t: 1000, lb: 0.45359237, oz: 0.02834952 },
  Pressure: { Pa: 1, kPa: 1000, MPa: 1e6, bar: 100000, atm: 101325, mmHg: 133.322, psi: 6894.757 },
  Energy: { J: 1, kJ: 1000, MJ: 1e6, cal: 4.184, kcal: 4184, eV: 1.602176634e-19, kWh: 3.6e6 },
  Force: { N: 1, kN: 1000, mN: 0.001, lbf: 4.4482216, kgf: 9.80665 },
  Speed: { "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704, "ft/s": 0.3048, knot: 0.514444 },
  Power: { W: 1, kW: 1000, MW: 1e6, mW: 0.001, hp: 745.69987 },
};

const TEMP_UNITS = ["C", "K", "F"] as const;

function convertTemp(value: number, from: string, to: string): number {
  let c = value;
  if (from === "K") c = value - 273.15;
  else if (from === "F") c = (value - 32) * (5 / 9);
  if (to === "K") return c + 273.15;
  if (to === "F") return c * (9 / 5) + 32;
  return c;
}

export default function FormulasAndUnitsPage() {
  const [tab, setTab] = useState<"formulas" | "converter" | "constants">("formulas");
  const [query, setQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState("All");

  const [unitCat, setUnitCat] = useState<UnitCategory>("Pressure");
  const [fromUnit, setFromUnit] = useState("atm");
  const [toUnit, setToUnit] = useState("kPa");
  const [rawVal, setRawVal] = useState("1");

  const courses = useMemo(() => {
    return ["All", ...Array.from(new Set(FORMULAS.map((f) => f.course)))];
  }, []);

  const filteredFormulas = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FORMULAS.filter((f) => {
      if (courseFilter !== "All" && f.course !== courseFilter) return false;
      if (!q) return true;
      return (
        f.course.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.expression.toLowerCase().includes(q) ||
        f.note.toLowerCase().includes(q)
      );
    });
  }, [query, courseFilter]);

  const unitList = useMemo(() => {
    return unitCat === "Temperature"
      ? [...TEMP_UNITS]
      : Object.keys(UNIT_FACTORS[unitCat]);
  }, [unitCat]);

  const handleCategoryChange = (next: UnitCategory) => {
    setUnitCat(next);
    const list = next === "Temperature" ? [...TEMP_UNITS] : Object.keys(UNIT_FACTORS[next]);
    setFromUnit(list[0]);
    setToUnit(list[1] || list[0]);
  };

  const converted = useMemo(() => {
    const num = Number(rawVal);
    if (!Number.isFinite(num)) return "--";
    let result: number;
    if (unitCat === "Temperature") {
      result = convertTemp(num, fromUnit, toUnit);
    } else {
      const table = UNIT_FACTORS[unitCat];
      const base = num * (table[fromUnit] ?? 1);
      result = base / (table[toUnit] ?? 1);
    }
    if (Math.abs(result) >= 1e6 || (Math.abs(result) > 0 && Math.abs(result) < 1e-4)) {
      return result.toExponential(4);
    }
    return Number(result.toPrecision(6)).toString();
  }, [rawVal, unitCat, fromUnit, toUnit]);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link
          href="/app/tools"
          className="inline-flex items-center gap-1 font-mono-code text-[11px] uppercase tracking-wider mb-2 hover:underline"
          style={{ color: "var(--ink-muted)" }}
        >
          <ArrowLeft className="w-3 h-3" /> All Tools
        </Link>
        <h1 className="font-serif-editorial text-3xl font-semibold">
          Formula Quick-Sheet & Unit Converter
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Instant reference for core 100L STEM formulas, physical constants, and SI
          unit conversions without digging through lecture PDFs.
        </p>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "formulas", label: "Formula Sheet" },
            { id: "converter", label: "SI Unit Converter" },
            { id: "constants", label: "Physical Constants" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={tab === t.id ? "btn-ink text-xs" : "btn-outline text-xs"}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "formulas" && (
        <div className="space-y-4">
          <div className="surface-card p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: "var(--ink-muted)" }}
              />
              <input
                className="field-input pl-9"
                placeholder="Search formulas (e.g. ideal gas, newton, derivative)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select
              className="field-input sm:w-44"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
            >
              {courses.map((c) => (
                <option key={c} value={c}>
                  {c === "All" ? "All Courses" : c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredFormulas.map((f, i) => (
              <div key={i} className="surface-card p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">{f.title}</span>
                  <span
                    className="font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded-xs shrink-0"
                    style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
                  >
                    {f.course}
                  </span>
                </div>
                <div
                  className="surface-inset px-3 py-2 font-mono-code text-xs leading-relaxed"
                  style={{ color: "var(--ink)" }}
                >
                  {f.expression}
                </div>
                <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                  {f.note}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "converter" && (
        <div className="surface-card p-6 space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                "Length",
                "Mass",
                "Pressure",
                "Energy",
                "Force",
                "Speed",
                "Power",
                "Temperature",
              ] as UnitCategory[]
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                className="px-2.5 py-1 rounded-xs font-mono-code text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: unitCat === cat ? "var(--ink)" : "var(--paper)",
                  color: unitCat === cat ? "var(--paper)" : "var(--ink-soft)",
                  border: "1px solid var(--paper-ruled)",
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
            <div className="md:col-span-5 grid grid-cols-2 gap-2">
              <div>
                <label className="field-label">Value</label>
                <input
                  type="number"
                  step="any"
                  className="field-input font-mono-code"
                  value={rawVal}
                  onChange={(e) => setRawVal(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">From</label>
                <select
                  className="field-input font-mono-code"
                  value={fromUnit}
                  onChange={(e) => setFromUnit(e.target.value)}
                >
                  {unitList.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="md:col-span-1 flex justify-center pb-1">
              <button
                type="button"
                onClick={() => {
                  const prevFrom = fromUnit;
                  setFromUnit(toUnit);
                  setToUnit(prevFrom);
                }}
                className="btn-outline p-2"
                title="Swap units"
                aria-label="Swap units"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <div className="md:col-span-5 grid grid-cols-2 gap-2">
              <div>
                <label className="field-label">Result</label>
                <div
                  className="field-input font-mono-code font-bold flex items-center"
                  style={{ color: "var(--sage)" }}
                >
                  {converted}
                </div>
              </div>
              <div>
                <label className="field-label">To</label>
                <select
                  className="field-input font-mono-code"
                  value={toUnit}
                  onChange={(e) => setToUnit(e.target.value)}
                >
                  {unitList.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "constants" && (
        <div className="surface-card overflow-hidden">
          <div className="divide-y" style={{ borderColor: "var(--paper-ruled)" }}>
            {CONSTANTS.map((c) => (
              <div
                key={c.name}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2"
                style={{ borderColor: "var(--paper-ruled)" }}
              >
                <span className="text-sm font-medium">{c.name}</span>
                <span
                  className="font-mono-code text-sm font-semibold"
                  style={{ color: "var(--sage)" }}
                >
                  {c.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
