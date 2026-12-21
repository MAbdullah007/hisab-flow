// Money formatting shared by every screen.
// Pakistani grouping (1,50,000) by default; international (150,000) as a setting.

export type NumberFormat = 'pk' | 'intl';

function groupDigits(intPart: string, fmt: NumberFormat): string {
  if (fmt === 'intl' || intPart.length <= 3) {
    return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

/** 150000 -> "1,50,000" (pk) or "150,000" (intl). Up to 2 decimals, trailing zeros dropped. */
export function formatNumber(value: number, fmt: NumberFormat = 'pk'): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e21) return value.toLocaleString(fmt === 'pk' ? 'en-IN' : 'en-US', { maximumFractionDigits: 2 });
  if (abs < 0.005) return '0';
  const fixed = (Math.round(abs * 100) / 100).toFixed(2);
  const [intPart, dec] = fixed.split('.');
  const decTrim = dec.replace(/0+$/, '');
  const grouped = groupDigits(intPart, fmt);
  return `${value < 0 ? '-' : ''}${grouped}${decTrim ? '.' + decTrim : ''}`;
}

/** "Rs 1,50,000" / "-Rs 500" / "Rs ••••" when hidden. */
export function formatMoney(
  amount: number,
  currency = 'Rs',
  hidden = false,
  fmt: NumberFormat = 'pk'
): string {
  if (hidden) return `${currency} ••••`;
  const body = formatNumber(Math.abs(amount), fmt);
  return amount < 0 && body !== '0' ? `-${currency} ${body}` : `${currency} ${body}`;
}

/**
 * Compact for hero numbers on small screens.
 * pk: 1,250 -> "1,250"; 150000 -> "1.5 lakh"; 23000000 -> "2.3 crore"
 * intl: 150000 -> "150K"; 2300000 -> "2.3M"
 */
export function formatCompact(amount: number, fmt: NumberFormat = 'pk'): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  const trim = (n: number) => String(Math.round(n * 10) / 10).replace(/\.0$/, '');
  if (fmt === 'pk') {
    if (abs >= 1e7) return `${sign}${trim(abs / 1e7)} crore`;
    if (abs >= 1e5) return `${sign}${trim(abs / 1e5)} lakh`;
    return `${sign}${formatNumber(abs, 'pk')}`;
  }
  if (abs >= 1e9) return `${sign}${trim(abs / 1e9)}B`;
  if (abs >= 1e6) return `${sign}${trim(abs / 1e6)}M`;
  if (abs >= 1e4) return `${sign}${trim(abs / 1e3)}K`;
  return `${sign}${formatNumber(abs, 'intl')}`;
}
