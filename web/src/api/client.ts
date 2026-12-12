export interface Sample {
  ts: number;
  metric: string;
  label: string;
  value: number;
}

export interface ProcessStat {
  pid: number;
  name: string;
  value: number;
}

export interface TempReading {
  label: string;
  value_c: number;
}

export interface LiveSnapshot {
  ts: number;
  cpu_percent: number;
  cpu_iowait?: number;
  cpu_freq_mhz?: number;
  load1?: number;
  load5?: number;
  load15?: number;
  cpu_cores?: number[];
  ram_used_bytes: number;
  ram_total_bytes: number;
  net_rx_bps: number;
  net_tx_bps: number;
  net_errors?: number;
  net_drops?: number;
  temp_c?: number;
  temps?: TempReading[];
  power_watts?: number;
  uptime_s: number;
  procs?: number;
  top_cpu?: ProcessStat[];
  top_ram?: ProcessStat[];
  top_net?: ProcessStat[];
}

export interface SmartStatus {
  ts: number;
  device: string;
  model: string;
  status: string;
  temp_c?: number;
}

export interface StorageResponse {
  disks: Sample[];
  smart: SmartStatus[];
}

export interface ProcessSnapshot {
  ts: number;
  top_cpu?: ProcessStat[];
  top_ram?: ProcessStat[];
  top_net?: ProcessStat[];
}

export interface Settings {
  retention_days: number;
  theme: 'crt' | 'win98';
  language: 'en' | 'it';
  show_smart: boolean;
  cpu_warn: number;
  cpu_danger: number;
  ram_warn: number;
  ram_danger: number;
  temp_warn: number;
  temp_danger: number;
}

export async function fetchHistory(metrics: string[], range: string): Promise<Sample[]> {
  const params = new URLSearchParams({ metrics: metrics.join(','), range });
  const res = await fetch(`/api/history?${params.toString()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { samples: Sample[] };
  return data.samples ?? [];
}

export async function fetchHistoryProcesses(ts: number): Promise<ProcessSnapshot | null> {
  const res = await fetch(`/api/history/processes?ts=${encodeURIComponent(String(ts))}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { snapshot: ProcessSnapshot | null };
  return data.snapshot ?? null;
}

export async function fetchStorage(): Promise<StorageResponse> {
  const res = await fetch('/api/storage');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as StorageResponse;
}

export async function fetchSettings(): Promise<Settings> {
  const res = await fetch('/api/settings');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Settings;
}

export async function saveSettings(cfg: Settings): Promise<Settings> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cfg),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Settings;
}
