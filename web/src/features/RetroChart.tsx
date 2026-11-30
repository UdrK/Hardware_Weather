import React, { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { useTheme } from '../retro-ui';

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
  const { theme } = useTheme();

  useEffect(() => {
    const el = hostRef.current;
    if (!el || timestamps.length === 0) return;

    const styles = getComputedStyle(document.documentElement);
    const fg = styles.getPropertyValue('--theme-fg').trim() || '#39ff6a';
    const border = styles.getPropertyValue('--theme-border').trim() || '#1e6b31';
    const c1 = styles.getPropertyValue('--theme-chart-1').trim() || '#39ff6a';
    const c2 = styles.getPropertyValue('--theme-chart-2').trim() || '#ffb000';
    const c3 = styles.getPropertyValue('--theme-chart-3').trim() || '#00e5ff';
    const palette = [c1, c2, c3, '#ff4d4d', '#c084fc'];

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
      width: el.clientWidth || 500,
      height,
      axes: [
        { stroke: fg, grid: { stroke: border, width: 1 } },
        { stroke: fg, grid: { stroke: border, width: 1 } },
      ],
      series: uSeries,
      cursor: { drag: { x: false, y: false } },
    };

    const plot = new uPlot(opts, data, el);
    const onResize = () => {
      if (el.clientWidth > 0) {
        plot.setSize({ width: el.clientWidth, height });
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      plot.destroy();
    };
  }, [timestamps, series, height, theme]);

  return <div ref={hostRef} className="hw-chart" />;
};
