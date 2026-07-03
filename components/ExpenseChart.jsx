"use client";

import { useState, useMemo, useRef, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer, Tooltip,
} from "recharts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { aggregateTransactions } from "@/lib/aggregateTransactions";

// ── Constants ──────────────────────────────────────────────────────────────────
const VIEW_MODES = ["daily", "weekly", "monthly"];
const VIEW_LABELS = { daily: "Day", weekly: "Week", monthly: "Month" };
const MAX_OFFSET  = { daily: 12, weekly: 4, monthly: 4 };

const BAR_ACTIVE  = "#10b981";
const BAR_DEFAULT = "#10b98140";

// ── Helpers ────────────────────────────────────────────────────────────────────
function calcYTicks(data) {
  const max = Math.max(...data.map((d) => d.amount), 0);
  if (max === 0) return [0, 100, 200, 300, 400];
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const step = Math.ceil(max / (magnitude * 4)) * magnitude;
  return [0, step, step * 2, step * 3, step * 4];
}
function formatYAxis(v) {
  if (v >= 100000) return `${(v / 100000).toFixed(1)}L`;
  if (v >= 1000)   return `${(v / 1000).toFixed(0)}k`;
  return String(v);
}
function fmtLabel(v) {
  if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
  if (v >= 1000)   return `₹${(v / 1000).toFixed(1)}k`;
  return `₹${v}`;
}

// ── Custom Bar Shape ───────────────────────────────────────────────────────────
// Receives hoveredIndexRef and activeIndexRef as refs so the function
// reference stays stable across renders (no animation re-trigger).
function makeStableBarShape(hoveredRef, activeRef) {
  return function BarShape({ x, y, width, height, value, index }) {
    if (!width || !height || height < 1) return null;

    const isHovered = index === hoveredRef.current;
    const isActive  = activeRef.current === null || activeRef.current === index;
    const fill      = isActive ? BAR_ACTIVE : BAR_DEFAULT;

    // Rounded-top-only SVG path
    const r = Math.min(5, width / 2, height);
    const barPath = [
      `M ${x + r} ${y}`,
      `L ${x + width - r} ${y}`,
      `Q ${x + width} ${y} ${x + width} ${y + r}`,
      `L ${x + width} ${y + height}`,
      `L ${x} ${y + height}`,
      `L ${x} ${y + r}`,
      `Q ${x} ${y} ${x + r} ${y}`,
      "Z",
    ].join(" ");

    const labelH  = 22;
    const labelY  = y - labelH - 6;
    const tipSize = 5;

    return (
      <g style={{ cursor: "pointer" }}>
        {/* Bar */}
        <path d={barPath} fill={fill} />

        {/* Hover label — same x/width as bar */}
        {isHovered && value > 0 && (
          <g style={{ pointerEvents: "none" }}>
            <rect
              x={x}
              y={labelY}
              width={width}
              height={labelH}
              rx={4}
              ry={4}
              fill="#10b981"
            />
            {/* Downward triangle pointer */}
            <polygon
              points={`
                ${x + width / 2 - tipSize},${labelY + labelH}
                ${x + width / 2 + tipSize},${labelY + labelH}
                ${x + width / 2},${labelY + labelH + tipSize}
              `}
              fill="#10b981"
            />
            <text
              x={x + width / 2}
              y={labelY + 15}
              textAnchor="middle"
              fill="#09090b"
              fontSize={11}
              fontWeight={700}
              fontFamily="inherit"
            >
              {fmtLabel(value)}
            </text>
          </g>
        )}
      </g>
    );
  };
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function ExpenseChart({ transactions = [], className = "" }) {
  const [viewMode, setViewMode] = useState("daily");
  const [offset,   setOffset]   = useState(0);

  // Use refs so shape function stays stable (no animation re-trigger)
  const hoveredRef = useRef(null);
  const activeRef  = useRef(null);

  // Force re-render when hover/active changes
  const [, forceRender] = useState(0);
  const bump = () => forceRender((n) => n + 1);

  // Stable shape — created once, reads live from refs
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const barShape = useCallback(makeStableBarShape(hoveredRef, activeRef), []);

  // ── Aggregate ──────────────────────────────────────────────────────────────
  const { data, periodLabel } = useMemo(
    () => aggregateTransactions(transactions, viewMode, offset),
    [transactions, viewMode, offset],
  );

  const yTicks   = useMemo(() => calcYTicks(data), [data]);
  const totalAmt = useMemo(() => data.reduce((s, d) => s + d.amount, 0), [data]);

  const displayAmount =
    activeRef.current !== null
      ? (data[activeRef.current]?.amount ?? totalAmt)
      : totalAmt;
  const displayLabel =
    activeRef.current !== null
      ? (data[activeRef.current]?.label ?? periodLabel)
      : periodLabel;

  const canGoForward = offset > 0;
  const canGoBack    = offset < MAX_OFFSET[viewMode];

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleViewChange = (mode) => {
    setViewMode(mode);
    setOffset(0);
    activeRef.current  = null;
    hoveredRef.current = null;
    bump();
  };

  const handleOffsetChange = (delta) => {
    setOffset((prev) => {
      const next = prev + delta;
      return next < 0 || next > MAX_OFFSET[viewMode] ? prev : next;
    });
    activeRef.current  = null;
    hoveredRef.current = null;
    bump();
  };

  // onMouseMove — Recharts sets activeTooltipIndex reliably when <Tooltip> is present
  const handleMouseMove = (state) => {
    const idx =
      state?.isTooltipActive && state.activeTooltipIndex !== undefined
        ? state.activeTooltipIndex
        : null;
    if (idx !== hoveredRef.current) {
      hoveredRef.current = idx;
      bump();
    }
  };

  const handleMouseLeave = () => {
    if (hoveredRef.current !== null) {
      hoveredRef.current = null;
      bump();
    }
  };

  const handleClick = (state) => {
    if (state?.activeTooltipIndex !== undefined) {
      const idx = state.activeTooltipIndex;
      activeRef.current = activeRef.current === idx ? null : idx;
      bump();
    }
  };

  return (
    <div
      className={`rounded-2xl border border-card-border bg-card-bg backdrop-blur-md p-6 shadow-sm transition-colors duration-200 flex flex-col gap-4 h-full ${className}`}
    >
      {/* ── Header ── */}
      <div className="flex items-start justify-between">
        <div>
          <p
            className="text-3xl font-extrabold text-foreground tracking-tight"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            ₹{displayAmount.toLocaleString("en-IN", { minimumFractionDigits: 0 })}
          </p>
          <p className="text-sm text-muted-foreground mt-0.5">{displayLabel}</p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-muted border border-border">
          {VIEW_MODES.map((mode) => (
            <button
              key={mode}
              onClick={() => handleViewChange(mode)}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer capitalize ${
                viewMode === mode
                  ? "bg-emerald-500 text-zinc-950 shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {VIEW_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      {/* ── Chart ── */}
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 40, right: 4, left: -20, bottom: 0 }}
            barCategoryGap="30%"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={handleClick}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="0"
              strokeOpacity={0.5}
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11, fontWeight: 500 }}
            />
            <YAxis
              ticks={yTicks}
              tickFormatter={formatYAxis}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontWeight: 400 }}
              width={48}
            />
            {/*
              Invisible tooltip — needed so Recharts populates
              isTooltipActive + activeTooltipIndex in onMouseMove.
            */}
            <Tooltip content={() => null} cursor={false} />

            <Bar
              dataKey="amount"
              maxBarSize={52}
              isAnimationActive={false}
              shape={barShape}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* ── Time navigation ── */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => handleOffsetChange(1)}
          disabled={!canGoBack}
          className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>

        <span className="text-xs font-medium text-muted-foreground select-none">
          {offset === 0
            ? "Current period"
            : `${offset} ${
                viewMode === "daily" ? "week" : viewMode === "weekly" ? "month" : "quarter"
              }${offset !== 1 ? "s" : ""} ago`}
        </span>

        <button
          onClick={() => handleOffsetChange(-1)}
          disabled={!canGoForward}
          className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
