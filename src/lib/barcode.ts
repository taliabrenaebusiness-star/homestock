const sum = (d: string) => { let s = 0; for (let i = d.length - 2, w = 3; i >= 0; i--, w = 4 - w) s += +d[i] * w; return (10 - (s % 10)) % 10; };
export const checksumOk = (d: string) => /^\d{8}$|^\d{12,14}$/.test(d) && sum(d) === +d[d.length - 1];
/** UPC-E is a squeezed UPC-A; expand it so both forms match the same product. */
export function expandUpcE(c: string): string | null {
  if (!/^[01]\d{7}$/.test(c)) return null;
  const [n, a, b, x, d, e, f, k] = c;
  const body = f <= '2' ? `${a}${b}${f}0000${x}${d}${e}` : f === '3' ? `${a}${b}${x}00000${d}${e}` : f === '4' ? `${a}${b}${x}${d}00000${e}` : `${a}${b}${x}${d}${e}0000${f}`;
  const full = n + body + k;
  return checksumOk(full) ? full : null;
}
/** One canonical key per product: UPC-A becomes EAN-13, UPC-E is expanded, EAN-8 stays. */
export function normalizeBarcode(raw: string, format = ''): string | null {
  const d = raw.replace(/\D/g, '');
  if (d.length === 8) {
    const e = expandUpcE(d);
    if (/upc-?e/i.test(format)) return e && '0' + e;
    return checksumOk(d) ? d : e && '0' + e;
  }
  if (!checksumOk(d)) return null;
  return d.length === 12 ? '0' + d : d.length === 14 && d[0] === '0' ? d.slice(1) : d;
}
