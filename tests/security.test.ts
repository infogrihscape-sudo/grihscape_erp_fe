import { describe, it, expect, vi } from 'vitest';
import { csvCell } from '../src/utils/csv';

describe('CSV export (formula injection)', () => {
  it.each(['=HYPERLINK("http://evil","x")', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r=1'])('neutralises %j', (v) => {
    const cell = csvCell(v);
    expect(cell.startsWith(`"'`)).toBe(true);
  });
  it('quotes, doubles inner quotes, and leaves normal text alone', () => {
    expect(csvCell('Ravi "R" Kumar')).toBe('"Ravi ""R"" Kumar"');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(42)).toBe('"42"');
  });
});

describe('printed bills (stored XSS)', () => {
  it('escapes every string in the record, at any depth', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://x' } });
    const { escapeDeep, escapeHtml } = await import('../src/utils/printBill');
    expect(escapeHtml(`<img src=x onerror="a('1')">&`)).toBe('&lt;img src=x onerror=&quot;a(&#39;1&#39;)&quot;&gt;&amp;');
    const rec = escapeDeep({ clientName: '<script>x</script>', amount: 10, ok: true, none: null, createdBy: { name: '<b>' }, tags: ['<i>'] });
    expect(rec).toEqual({ clientName: '&lt;script&gt;x&lt;/script&gt;', amount: 10, ok: true, none: null, createdBy: { name: '&lt;b&gt;' }, tags: ['&lt;i&gt;'] });
    vi.unstubAllGlobals();
  });
});

describe('file links', () => {
  it('never contain the API access token', async () => {
    const http = await import('../src/services/http');
    http.setAccessToken('API-ACCESS-TOKEN');
    const url = http.fileUrl('/uploads/designs/a.pdf');
    expect(url).not.toContain('API-ACCESS-TOKEN');
    expect(url).not.toContain('token=');
    http.setAccessToken(null);
  });
});
