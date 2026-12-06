import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { ResumeAnalysisHistoryItem } from '../types/career';
import { Badge, Button, Card } from './ui';

interface AtsScoreTrendCardProps {
  history: ResumeAnalysisHistoryItem[];
  showEmptyState?: boolean;
  onRunAnalysis?: () => void;
  title?: string;
  subtitle?: string;
  className?: string;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function AtsScoreTrendCard({
  history,
  showEmptyState = false,
  onRunAnalysis,
  title = 'ATS Score Trend',
  subtitle,
  className = '',
}: AtsScoreTrendCardProps) {
  const countLabel = `${history.length} ${history.length === 1 ? 'analysis' : 'analyses'} recorded`;

  if (history.length < 2) {
    if (!showEmptyState) {
      return null;
    }

    return (
      <Card
        as="section"
        aria-label={title}
        variant="default"
        radius="lg"
        padding="md"
        className={className}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              {title}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {subtitle ?? 'Track how your resume score improves after each edit.'}
            </p>
          </div>
          <Badge
            variant="accent"
            size="md"
            icon={<TrendingUp className="h-3.5 w-3.5" strokeWidth={1.5} />}
          >
            {countLabel}
          </Badge>
        </div>

        <div className="mt-7 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/70 p-7 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Run at least 2 ATS checks to view your score trend
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
            Update your resume and re-check your score to see your progress over time.
          </p>
          {onRunAnalysis && (
            <div className="mt-4">
              <Button variant="primary" size="sm" onClick={onRunAnalysis}>
                Run Resume Analysis
              </Button>
            </div>
          )}
        </div>
      </Card>
    );
  }

  const latest = history[history.length - 1];
  const previous = history[history.length - 2];
  const delta = latest.atsScore - previous.atsScore;

  const deltaBadgeVariant = delta > 0 ? 'success' : delta < 0 ? 'danger' : 'neutral';
  const deltaLabel =
    delta > 0 ? `+${delta} pts` : delta < 0 ? `${delta} pts` : '0 pts';

  // Pure SVG coordinate math (responsive via viewBox, zero external chart library)
  const svgWidth = 560;
  const svgHeight = 148;
  const padLeft = 36;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 26;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const points = history.map((item, idx) => {
    const x =
      history.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (history.length - 1)) * plotW;
    const clampedScore = Math.max(0, Math.min(100, item.atsScore));
    const y = padTop + ((100 - clampedScore) / 100) * plotH;
    return { x, y, item, idx };
  });

  const polylinePoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    points.length >= 2
      ? `M ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} ` +
        points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
        ` L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [100, 75, 50, 25];

  return (
    <Card
      as="section"
      aria-label={title}
      variant="default"
      radius="lg"
      padding="md"
      className={className}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            {title}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {subtitle ?? `Last ${history.length} analyses for this resume (oldest to latest)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showEmptyState && (
            <Badge
              variant="accent"
              size="md"
              icon={<TrendingUp className="h-3.5 w-3.5" strokeWidth={1.5} />}
            >
              {countLabel}
            </Badge>
          )}
          <Badge
            variant={deltaBadgeVariant}
            size="md"
            icon={
              delta > 0 ? (
                <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.5} />
              ) : delta < 0 ? (
                <TrendingDown className="h-3.5 w-3.5" strokeWidth={1.5} />
              ) : (
                <Minus className="h-3.5 w-3.5" strokeWidth={1.5} />
              )
            }
          >
            <span className="font-mono">{deltaLabel}</span>
            <span>vs previous</span>
          </Badge>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-3 flex items-center gap-4 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#1A73E8] dark:bg-[#8AB4F8]" aria-hidden="true" />
          Role-Based
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#137333] dark:bg-[#81C995]" aria-hidden="true" />
          JD-Matched
        </span>
      </div>

      {/* Pure SVG Trend Sparkline */}
      <div className="mt-3 w-full">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-36 w-full overflow-visible"
          role="img"
          aria-label={`ATS score progression from ${history[0].atsScore} to ${latest.atsScore}`}
        >
          <defs>
            <linearGradient id="atsTrendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1A73E8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#1A73E8" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal reference gridlines */}
          {yTicks.map((tick) => {
            const y = padTop + ((100 - tick) / 100) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeWidth="1"
                  strokeDasharray={tick === 50 ? '3 3' : undefined}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--text-muted)"
                  className="font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Baseline */}
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={svgWidth - padRight}
            y2={padTop + plotH}
            stroke="var(--border-strong)"
            strokeWidth="1"
          />

          {/* Area fill */}
          {areaPath && <path d={areaPath} fill="url(#atsTrendFill)" />}

          {/* Trend polyline */}
          <polyline
            fill="none"
            className="stroke-[#1A73E8] dark:stroke-[#8AB4F8]"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />

          {/* Data points */}
          {points.map(({ x, y, item, idx }) => {
            const isLatest = idx === points.length - 1;
            const labelDate = formatShortDate(item.createdAt);
            const showDate =
              idx === 0 ||
              isLatest ||
              history.length <= 6 ||
              idx % Math.ceil(history.length / 5) === 0;

            return (
              <g key={item.id}>
                {item.hasJobDescription ? (
                  <rect
                    x={x - (isLatest ? 5 : 4)}
                    y={y - (isLatest ? 5 : 4)}
                    width={isLatest ? 10 : 8}
                    height={isLatest ? 10 : 8}
                    rx={2}
                    className="fill-[#137333] dark:fill-[#81C995]"
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  >
                    <title>
                      {`Run ${idx + 1}: ${item.atsScore}/100 (JD-Matched${labelDate ? `, ${labelDate}` : ''})`}
                    </title>
                  </rect>
                ) : (
                  <circle
                    cx={x}
                    cy={y}
                    r={isLatest ? 5 : 4}
                    className="fill-[#1A73E8] dark:fill-[#8AB4F8]"
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  >
                    <title>
                      {`Run ${idx + 1}: ${item.atsScore}/100 (Role-Based${labelDate ? `, ${labelDate}` : ''})`}
                    </title>
                  </circle>
                )}

                <text
                  x={x}
                  y={Math.max(11, y - 9)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={isLatest ? '700' : '600'}
                  fill={isLatest ? 'var(--text-primary)' : 'var(--text-muted)'}
                  className="font-mono"
                >
                  {item.atsScore}
                </text>

                {showDate && labelDate && (
                  <text
                    x={x}
                    y={svgHeight - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--text-muted)"
                  >
                    {labelDate}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Score Progression Strip */}
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-xs">
        <span className="font-medium text-[var(--text-muted)]">Progression:</span>
        <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
          {history.map((item, idx) => {
            const isLatest = idx === history.length - 1;
            return (
              <React.Fragment key={item.id}>
                <span
                  title={
                    item.hasJobDescription
                      ? `JD-Matched Analysis (${item.modelName})`
                      : `Role-Based Analysis (${item.modelName})`
                  }
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                    isLatest
                      ? 'bg-[var(--cta-primary-bg)] text-[var(--cta-primary-text)] font-semibold'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  <span>{item.atsScore}</span>
                  {item.hasJobDescription && (
                    <span
                      className={`text-[10px] font-sans font-semibold ${
                        isLatest
                          ? 'text-[#81C995] dark:text-[#137333]'
                          : 'text-[#137333] dark:text-[#81C995]'
                      }`}
                    >
                      JD
                    </span>
                  )}
                </span>
                {idx < history.length - 1 && (
                  <span className="text-[var(--text-muted)]" aria-hidden="true">
                    →
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
