export function formatCurrencyCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const pesos = Math.floor(abs / 100);
  const remainder = abs % 100;
  const formattedPesos = pesos.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const formattedCents = remainder.toString().padStart(2, '0');
  return `${negative ? '-' : ''}$${formattedPesos}.${formattedCents}`;
}

export function formatElapsedMinutes(fromIso: string, nowMs: number = Date.now()): {
  minutes: number;
  label: string;
} {
  const startedMs = Date.parse(fromIso);
  if (Number.isNaN(startedMs)) {
    return { minutes: 0, label: '0s' };
  }
  const diffSec = Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  const minutes = Math.floor(diffSec / 60);
  const seconds = diffSec % 60;
  if (minutes === 0) {
    return { minutes: 0, label: `${seconds}s` };
  }
  if (minutes < 60) {
    return { minutes, label: `${minutes}m ${seconds.toString().padStart(2, '0')}s` };
  }
  const totalHours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  if (totalHours < 24) {
    return {
      minutes,
      label: remMinutes > 0 ? `${totalHours}h ${remMinutes}m` : `${totalHours}h`,
    };
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return {
    minutes,
    label: remHours > 0 ? `${days}d ${remHours}h` : `${days}d`,
  };
}

export function getLocalBusinessDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
