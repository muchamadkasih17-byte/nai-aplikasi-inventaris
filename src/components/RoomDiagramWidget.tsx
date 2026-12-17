import React, { useMemo, useState } from 'react';
import {
  AlignLeft,
  BarChart3,
  ChevronDown,
  ChevronUp,
  PieChart,
  TrendingUp,
} from 'lucide-react';

export type RoomDiagramType = 'bar' | 'curve' | 'donut' | 'horizontal';

export interface RoomChartSeries {
  name: string;
  jenisCount: number;
  totalUnit: number;
  baik: number;
  kurang: number;
  buruk: number;
}

interface RoomDiagramWidgetProps {
  title: string;
  subtitle?: string;
  data: RoomChartSeries[];
  defaultType?: RoomDiagramType;
  activeRoomName?: string;
  onSelectRoom?: (roomName: string) => void;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
}

const CHART_PALETTE = [
  '#661278',
  '#78B81E',
  '#1E8449',
  '#D4AC0D',
  '#17A589',
  '#E67E22',
  '#2E86C1',
  '#C0392B',
  '#7D3C98',
  '#117A65',
];

function shortLabel(name: string, maxLen = 12): string {
  const clean = name.trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen - 1) + '…';
}

function buildSmoothSvgPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cpX = (p0.x + p1.x) / 2;
    d += ` C ${cpX} ${p0.y}, ${cpX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export const RoomDiagramWidget: React.FC<RoomDiagramWidgetProps> = ({
  title,
  subtitle,
  data,
  defaultType = 'bar',
  activeRoomName,
  onSelectRoom,
  collapsible = true,
  defaultCollapsed = false,
}) => {
  const [diagramType, setDiagramType] = useState<RoomDiagramType>(defaultType);
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed);

  const totals = useMemo(() => {
    return data.reduce(
      (acc, r) => {
        acc.jenisCount += r.jenisCount;
        acc.totalUnit += r.totalUnit;
        acc.baik += r.baik;
        acc.kurang += r.kurang;
        acc.buruk += r.buruk;
        return acc;
      },
      { jenisCount: 0, totalUnit: 0, baik: 0, kurang: 0, buruk: 0 }
    );
  }, [data]);

  const maxUnit = useMemo(() => {
    return Math.max(1, ...data.map((d) => d.totalUnit));
  }, [data]);

  const activeRoom = useMemo(() => {
    if (!activeRoomName) return null;
    return data.find((d) => d.name === activeRoomName) || null;
  }, [data, activeRoomName]);

  const curveMetrics = useMemo(() => {
    const count = data.length;
    const width = Math.max(520, count * 92);
    const height = 220;
    const padLeft = 42;
    const padRight = 24;
    const padTop = 26;
    const padBottom = 42;
    const plotW = Math.max(120, width - padLeft - padRight);
    const plotH = height - padTop - padBottom;

    const totalPts = data.map((room, idx) => {
      const x =
        count === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (count - 1)) * plotW;
      const y = padTop + plotH - (room.totalUnit / maxUnit) * plotH;
      return { x, y, room };
    });

    const baikPts = data.map((room, idx) => {
      const x =
        count === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (count - 1)) * plotW;
      const y = padTop + plotH - (room.baik / maxUnit) * plotH;
      return { x, y, room };
    });

    const totalPath = buildSmoothSvgPath(totalPts);
    const baikPath = buildSmoothSvgPath(baikPts);
    const areaPath =
      totalPts.length > 0
        ? `${totalPath} L ${totalPts[totalPts.length - 1].x} ${padTop + plotH} L ${totalPts[0].x} ${padTop + plotH} Z`
        : '';

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotH,
      totalPts,
      baikPts,
      totalPath,
      baikPath,
      areaPath,
    };
  }, [data, maxUnit]);

  const barMetrics = useMemo(() => {
    const count = data.length;
    const width = Math.max(520, count * 76);
    const height = 220;
    const padLeft = 40;
    const padRight = 20;
    const padTop = 28;
    const padBottom = 46;
    const plotW = Math.max(120, width - padLeft - padRight);
    const plotH = height - padTop - padBottom;
    const slotW = plotW / Math.max(1, count);
    const barW = Math.min(34, Math.max(16, slotW * 0.56));

    const bars = data.map((room, idx) => {
      const cx = padLeft + slotW * idx + slotW / 2;
      const totalH = (room.totalUnit / maxUnit) * plotH;
      const baikH = (room.baik / maxUnit) * plotH;
      const kurangH = (room.kurang / maxUnit) * plotH;
      const burukH = (room.buruk / maxUnit) * plotH;
      const hasConditionSplit = room.baik + room.kurang + room.buruk > 0;
      const baseBottom = padTop + plotH;

      return {
        room,
        idx,
        cx,
        x: cx - barW / 2,
        barW,
        totalH,
        yTop: baseBottom - totalH,
        baseBottom,
        hasConditionSplit,
        baikH,
        kurangH,
        burukH,
      };
    });

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      plotH,
      bars,
    };
  }, [data, maxUnit]);

  const donutSegments = useMemo(() => {
    const sumUnits = data.reduce((s, d) => s + d.totalUnit, 0);
    const r = 64;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    return data.map((room, idx) => {
      const pct = sumUnits > 0 ? room.totalUnit / sumUnits : 0;
      const segLen = pct * circumference;
      const dashOffset = -offset;
      offset += segLen;
      return {
        room,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
        pct: Math.round(pct * 100),
        segLen,
        dashOffset,
        circumference,
        r,
      };
    });
  }, [data]);

  if (data.length === 0) return null;

  const typeButtons: {
    id: RoomDiagramType;
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'bar', label: 'Batang', icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { id: 'curve', label: 'Kurva', icon: <TrendingUp className="h-3.5 w-3.5" /> },
    { id: 'donut', label: 'Lingkaran', icon: <PieChart className="h-3.5 w-3.5" /> },
    { id: 'horizontal', label: 'Mendatar', icon: <AlignLeft className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">{title}</h3>
            {collapsible && (
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
              >
                {collapsed ? (
                  <>
                    Tampilkan <ChevronDown className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Sembunyikan <ChevronUp className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {subtitle || (
              <>
                <span className="font-num font-semibold text-slate-700">{data.length}</span> ruangan ·{' '}
                <span className="font-num font-semibold text-slate-700">{totals.jenisCount}</span> jenis ·{' '}
                <span className="font-num font-semibold text-[#661278]">{totals.totalUnit}</span> unit total
              </>
            )}
          </p>
        </div>

        {/* Diagram Type Selector */}
        {!collapsed && (
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
            role="tablist"
            aria-label="Pilih tipe diagram"
          >
            {typeButtons.map((btn) => {
              const active = diagramType === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDiagramType(btn.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#661278] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {btn.icon}
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!collapsed && (
        <div className="mt-3 space-y-3">
          {/* Active Room Readout Strip */}
          {activeRoom && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#661278]/25 bg-[#F7EFFA]/60 px-3 py-2 text-xs">
              <div className="font-bold text-[#661278]">{activeRoom.name}</div>
              <div className="flex flex-wrap items-center gap-3 font-num text-slate-700">
                <span>
                  Jenis: <strong className="text-slate-900">{activeRoom.jenisCount}</strong>
                </span>
                <span>
                  Total: <strong className="text-[#661278]">{activeRoom.totalUnit}</strong>
                </span>
                <span>
                  Baik: <strong className="text-emerald-700">{activeRoom.baik}</strong>
                </span>
                <span>
                  Kurang: <strong className="text-amber-700">{activeRoom.kurang}</strong>
                </span>
                <span>
                  Buruk: <strong className="text-red-700">{activeRoom.buruk}</strong>
                </span>
              </div>
            </div>
          )}

          {/* 1. DIAGRAM BATANG */}
          {diagramType === 'bar' && (
            <>
              <div className="overflow-x-auto pb-1">
                <svg
                  viewBox={`0 0 ${barMetrics.width} ${barMetrics.height}`}
                  className="h-52 w-full min-w-[460px]"
                  role="img"
                  aria-label="Diagram Batang Inventaris per Ruangan"
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = barMetrics.padTop + barMetrics.plotH * (1 - t);
                    const val = Math.round(maxUnit * t);
                    return (
                      <g key={t}>
                        <line
                          x1={barMetrics.padLeft}
                          y1={y}
                          x2={barMetrics.width - barMetrics.padRight}
                          y2={y}
                          stroke="#E2E8F0"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={barMetrics.padLeft - 6}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="10"
                          fill="#64748B"
                        >
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  {barMetrics.bars.map((b) => {
                    const isSelected = activeRoomName === b.room.name;
                    const yBuruk = b.baseBottom - b.burukH;
                    const yKurang = yBuruk - b.kurangH;
                    const yBaik = yKurang - b.baikH;

                    return (
                      <g
                        key={b.room.name}
                        className={onSelectRoom ? 'cursor-pointer' : ''}
                        onClick={() => onSelectRoom?.(b.room.name)}
                      >
                        {isSelected && (
                          <rect
                            x={b.x - 4}
                            y={barMetrics.padTop - 4}
                            width={b.barW + 8}
                            height={barMetrics.plotH + 8}
                            rx="6"
                            fill="#F7EFFA"
                            stroke="#661278"
                            strokeOpacity="0.35"
                          />
                        )}

                        {b.hasConditionSplit ? (
                          <>
                            {b.baikH > 0 && (
                              <rect
                                x={b.x}
                                y={yBaik}
                                width={b.barW}
                                height={b.baikH}
                                rx="2"
                                fill="#1E8449"
                              />
                            )}
                            {b.kurangH > 0 && (
                              <rect
                                x={b.x}
                                y={yKurang}
                                width={b.barW}
                                height={b.kurangH}
                                fill="#D4AC0D"
                              />
                            )}
                            {b.burukH > 0 && (
                              <rect
                                x={b.x}
                                y={yBuruk}
                                width={b.barW}
                                height={b.burukH}
                                fill="#C0392B"
                              />
                            )}
                          </>
                        ) : (
                          <rect
                            x={b.x}
                            y={b.yTop}
                            width={b.barW}
                            height={Math.max(2, b.totalH)}
                            rx="4"
                            fill={CHART_PALETTE[b.idx % CHART_PALETTE.length]}
                          />
                        )}

                        <text
                          x={b.cx}
                          y={
                            (b.hasConditionSplit ? Math.min(yBaik, yKurang, yBuruk) : b.yTop) - 6
                          }
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill="#0F172A"
                        >
                          {b.room.totalUnit}
                        </text>

                        <text
                          x={b.cx}
                          y={barMetrics.height - 14}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight={isSelected ? '700' : '500'}
                          fill={isSelected ? '#661278' : '#475569'}
                        >
                          {shortLabel(b.room.name, 11)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#1E8449]" /> Baik
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#D4AC0D]" /> Kurang Baik
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#C0392B]" /> Buruk
                </span>
                {onSelectRoom && (
                  <span className="text-slate-400">· Klik batang untuk filter/detail ruangan</span>
                )}
              </div>
            </>
          )}

          {/* 2. DIAGRAM KURVA */}
          {diagramType === 'curve' && (
            <>
              <div className="overflow-x-auto pb-1">
                <svg
                  viewBox={`0 0 ${curveMetrics.width} ${curveMetrics.height}`}
                  className="h-52 w-full min-w-[460px]"
                  role="img"
                  aria-label="Diagram Kurva Inventaris per Ruangan"
                >
                  <defs>
                    <linearGradient id="diagramCurveFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#661278" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#661278" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = curveMetrics.padTop + curveMetrics.plotH * (1 - t);
                    const val = Math.round(maxUnit * t);
                    return (
                      <g key={t}>
                        <line
                          x1={curveMetrics.padLeft}
                          y1={y}
                          x2={curveMetrics.width - curveMetrics.padRight}
                          y2={y}
                          stroke="#E2E8F0"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={curveMetrics.padLeft - 6}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="10"
                          fill="#64748B"
                        >
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  {curveMetrics.areaPath && (
                    <path d={curveMetrics.areaPath} fill="url(#diagramCurveFill)" />
                  )}
                  {curveMetrics.totalPath && (
                    <path
                      d={curveMetrics.totalPath}
                      fill="none"
                      stroke="#661278"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  )}
                  {curveMetrics.baikPath && (
                    <path
                      d={curveMetrics.baikPath}
                      fill="none"
                      stroke="#1E8449"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      strokeLinecap="round"
                    />
                  )}

                  {curveMetrics.totalPts.map((pt, idx) => {
                    const isSelected = activeRoomName === pt.room.name;
                    const baikPt = curveMetrics.baikPts[idx];
                    return (
                      <g
                        key={pt.room.name}
                        className={onSelectRoom ? 'cursor-pointer' : ''}
                        onClick={() => onSelectRoom?.(pt.room.name)}
                      >
                        <line
                          x1={pt.x}
                          y1={curveMetrics.padTop}
                          x2={pt.x}
                          y2={curveMetrics.padTop + curveMetrics.plotH}
                          stroke={isSelected ? '#661278' : 'transparent'}
                          strokeDasharray="2 2"
                          strokeOpacity="0.4"
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isSelected ? 6 : 4.5}
                          fill={isSelected ? '#661278' : '#ffffff'}
                          stroke="#661278"
                          strokeWidth="2.5"
                        />
                        {baikPt && (
                          <circle
                            cx={baikPt.x}
                            cy={baikPt.y}
                            r={3.5}
                            fill="#1E8449"
                            stroke="#ffffff"
                            strokeWidth="1.5"
                          />
                        )}
                        <text
                          x={pt.x}
                          y={pt.y - 10}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill="#661278"
                        >
                          {pt.room.totalUnit}
                        </text>
                        <text
                          x={pt.x}
                          y={curveMetrics.height - 14}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight={isSelected ? '700' : '500'}
                          fill={isSelected ? '#661278' : '#475569'}
                        >
                          {shortLabel(pt.room.name, 11)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-[#661278]" /> Total Unit
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-[#1E8449]" /> Kondisi Baik
                </span>
              </div>
            </>
          )}

          {/* 3. DIAGRAM LINGKARAN (DONUT) */}
          {diagramType === 'donut' && (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
              <div className="flex justify-center">
                <svg
                  viewBox="0 0 180 180"
                  className="h-44 w-44"
                  role="img"
                  aria-label="Diagram Lingkaran Inventaris per Ruangan"
                >
                  <g transform="rotate(-90 90 90)">
                    <circle
                      cx="90"
                      cy="90"
                      r={64}
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="22"
                    />
                    {donutSegments.map((seg) => {
                      const isSelected = activeRoomName === seg.room.name;
                      return (
                        <circle
                          key={seg.room.name}
                          cx="90"
                          cy="90"
                          r={seg.r}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={isSelected ? 26 : 22}
                          strokeDasharray={`${seg.segLen} ${seg.circumference}`}
                          strokeDashoffset={seg.dashOffset}
                          className={onSelectRoom ? 'cursor-pointer transition-all' : 'transition-all'}
                          onClick={() => onSelectRoom?.(seg.room.name)}
                        />
                      );
                    })}
                  </g>
                  <text
                    x="90"
                    y="86"
                    textAnchor="middle"
                    fontSize="20"
                    fontWeight="800"
                    fill="#0F172A"
                  >
                    {totals.totalUnit}
                  </text>
                  <text
                    x="90"
                    y="103"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="#64748B"
                  >
                    Total Unit
                  </text>
                </svg>
              </div>

              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {donutSegments.map((seg) => {
                  const isSelected = activeRoomName === seg.room.name;
                  return (
                    <button
                      key={seg.room.name}
                      type="button"
                      onClick={() => onSelectRoom?.(seg.room.name)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                        isSelected
                          ? 'border-[#661278] bg-[#F7EFFA] text-[#661278]'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="truncate font-semibold">{seg.room.name}</span>
                      </span>
                      <span className="shrink-0 font-num font-bold text-slate-900">
                        {seg.room.totalUnit}{' '}
                        <span className="font-normal text-slate-500">({seg.pct}%)</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. DIAGRAM MENDATAR (HORIZONTAL PROGRESS BARS) */}
          {diagramType === 'horizontal' && (
            <div className="space-y-2.5">
              {data.map((room, idx) => {
                const isSelected = activeRoomName === room.name;
                const widthPct = Math.max(2, Math.round((room.totalUnit / maxUnit) * 100));
                const sumCond = room.baik + room.kurang + room.buruk;
                const baikPct = sumCond > 0 ? (room.baik / sumCond) * 100 : 100;
                const kurangPct = sumCond > 0 ? (room.kurang / sumCond) * 100 : 0;
                const burukPct = sumCond > 0 ? (room.buruk / sumCond) * 100 : 0;

                return (
                  <button
                    key={room.name}
                    type="button"
                    onClick={() => onSelectRoom?.(room.name)}
                    className={`block w-full rounded-lg border p-2 text-left transition-colors ${
                      isSelected
                        ? 'border-[#661278] bg-[#F7EFFA]/70'
                        : 'border-slate-200/80 bg-slate-50/40 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-slate-800">{room.name}</span>
                      <span className="shrink-0 font-num text-slate-600">
                        <strong className="text-slate-900">{room.totalUnit}</strong> unit ·{' '}
                        {room.jenisCount} jenis
                      </span>
                    </div>
                    <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className="flex h-full overflow-hidden rounded-full transition-all"
                        style={{ width: `${widthPct}%` }}
                      >
                        {sumCond > 0 ? (
                          <>
                            {baikPct > 0 && (
                              <div className="h-full bg-[#1E8449]" style={{ width: `${baikPct}%` }} />
                            )}
                            {kurangPct > 0 && (
                              <div
                                className="h-full bg-[#D4AC0D]"
                                style={{ width: `${kurangPct}%` }}
                              />
                            )}
                            {burukPct > 0 && (
                              <div
                                className="h-full bg-[#C0392B]"
                                style={{ width: `${burukPct}%` }}
                              />
                            )}
                          </>
                        ) : (
                          <div
                            className="h-full w-full"
                            style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                          />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
              <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#1E8449]" /> Baik
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#D4AC0D]" /> Kurang Baik
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#C0392B]" /> Buruk
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
