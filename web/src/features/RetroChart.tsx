import React, { useEffect, useRef } from 'react';
import { useTheme } from '@udrk/retro-ui';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';

export interface ChartSeries {
  label: string;
  values: (number | null)[];
  color?: string;
}

export const RetroChart: React.FC<{
  timestamps: number[];
  series: ChartSeries[];
  height?: number;
}> = ({ timestamps, series, height = 180 }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const { theme } = useTheme({ storageKey: 'hw_weather_theme', defaultTheme: 'cyan' });

  useEffect(() => {
    const el = hostRef.current;
    if (!el || timestamps.length === 0) return;

    const styles = getComputedStyle(document.documentElement);
    const fg = styles.getPropertyValue('--theme-fg').trim() || '#d4d4d4';
    const border = styles.getPropertyValue('--theme-border-dim').trim() || '#224466';
    const c1 = styles.getPropertyValue('--theme-accent').trim() || '#00ffff';
    const c2 = styles.getPropertyValue('--theme-highlight').trim() || '#ffff00';
    const c3 = styles.getPropertyValue('--theme-success').trim() || '#00ff66';
    const c4 = styles.getPropertyValue('--theme-danger').trim() || '#ff3366';
    const palette = [c1, c2, c3, c4, '#c084fc'];

    const fmtTime = (_: uPlot, v: number | null) =>
      v == null ? '--' : new Date(v * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const fmtVal = (_: uPlot, v: number | null) => (v == null ? '--' : v.toFixed(1));

    const data: uPlot.AlignedData = [timestamps, ...series.map((s) => s.values)];
    const uSeries: uPlot.Series[] = [
      { value: fmtTime },
      ...series.map((s, idx) => ({
        label: s.label,
        stroke: s.color ?? palette[idx % palette.length],
        width: 2,
        value: fmtVal,
      })),
    ];

    const opts: uPlot.Options = {
      width: el.clientWidth || 300,
      height,
      axes: [
        { stroke: fg, grid: { stroke: border, width: 1 } },
        { stroke: fg, grid: { stroke: border, width: 1 } },
      ],
      series: uSeries,
      cursor: { drag: { x: false, y: false } },
    };

    const plot = new uPlot(opts, data, el);
    const updateSize = () => {
      if (el.clientWidth > 0) {
        plot.setSize({ width: el.clientWidth, height });
      }
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    ro?.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
      plot.destroy();
    };
  }, [timestamps, series, height, theme]);

  return <div ref={hostRef} className="hw-chart" />;
};
