'use strict';

// Read-only evidence for human review. No environment, repository inputs or external writes.
const { writeFile } = require('node:fs/promises');
const treasury = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=';
const oracle = 'https://apexapps.oracle.com/pls/apex/cetools/api/v1/products/?partNumber=B112237&currencyCode=USD';
const priceList = 'https://www.oracle.com/pl/a/ocom/docs/corporate/pricing/oracle-paas-and-iaas-global-price-list.pdf#page=56';
const day = 86400000;

class SourceError extends Error {}
function check(condition, code = 'unexpected_format') {
  if (!condition) throw new SourceError(code);
}

async function read(url, request) {
  const response = await request(url, { signal: AbortSignal.timeout(12000), redirect: 'error' });
  check(response.status === 200 && response.body, 'http_error');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    check(bytes <= 512 * 1024, 'response_too_large');
    chunks.push(chunk);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
}

function one(items) {
  check(Array.isArray(items) && items.length === 1);
  return items[0];
}

// Narrow recognizer for the Treasury Atom feed. Require one date and one
// BC_3YEAR per entry, rejecting incomplete records instead of skipping them.
function yields(xml, month, today) {
  check(/^\s*(?:<\?xml[^>]*>\s*)?<feed\b[^>]*>[\s\S]*<\/feed>\s*$/.test(xml));
  check(!/<!|<link\b[^>]*rel=["']next["']/.test(xml));
  const entries = xml.split(/<entry\b[^>]*>/).slice(1);
  check(entries.length <= 31 && entries.length === xml.split('</entry>').length - 1);
  const dates = new Set();
  return entries.map(record => {
    const pieces = record.split('</entry>');
    check(pieces.length === 2);
    const entry = pieces[0];
    function field(name) {
      const tags = entry.split(new RegExp('<d:' + name + '\\b[^>]*>'));
      check(tags.length === 2 && entry.split('</d:' + name + '>').length === 2);
      const value = tags[1].split('</d:' + name + '>');
      check(value.length === 2);
      return value[0].trim();
    }
    const date = field('NEW_DATE').replace(/T00:00:00(?:\.0+)?Z?$/, '');
    const raw = field('BC_3YEAR');
    check(/^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date &&
      date.replaceAll('-', '').startsWith(month) && date <= today && !dates.has(date), 'invalid_date');
    dates.add(date);
    check(/^-?\d{1,3}(?:\.\d{1,2})?$/.test(raw), 'invalid_yield');
    return { date, value: Number(raw), url: treasury + month };
  });
}

function b300(json) {
  let body;
  try { body = JSON.parse(json); } catch { throw new SourceError('unexpected_format'); }
  const item = one(body?.items);
  check(!body.hasMore && item?.partNumber === 'B112237' && /\bGPU\b.*\bB300\b/i.test(item.displayName));
  check(/^GPU Per Hour$/i.test(item.metricName), 'unexpected_unit');
  // The endpoint nests prices under currencyCodeLocalizations; older fixtures use item.prices.
  // Accept exactly one form, never both.
  const hasNew = item.currencyCodeLocalizations !== undefined;
  check(hasNew !== (item.prices !== undefined));
  const currency = one(hasNew ? item.currencyCodeLocalizations : item.prices);
  check(currency?.currencyCode === 'USD', 'unexpected_unit');
  const price = one(currency.prices);
  check(price?.model === 'PAY_AS_YOU_GO' && price.rangeMin == null &&
    price.rangeMax == null && price.rangeUnit == null, 'unexpected_terms');
  const value = price.value;
  check((typeof value === 'number' || (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value))) &&
    Number.isFinite(Number(value)) && Number(value) > 0, 'invalid_price');
  return Number(value);
}

async function monitor(request = fetch, now = new Date()) {
  const checkedAt = now.toISOString();
  const today = checkedAt.slice(0, 10);
  async function observe(source, unit, collect) {
    const urls = [];
    try {
      const result = await collect(async url => {
        urls.push(url);
        return read(url, request);
      });
      return { source, unit, urls, ...result };
    } catch (error) {
      return { source, unit, urls, status: 'unavailable',
        reason: error instanceof SourceError ? error.message : 'request_failed' };
    }
  }
  const events = await Promise.all([
    observe('treasury_3year_par_yield', 'percent_per_year', async get => {
      const month = today.slice(0, 7).replace('-', '');
      const rows = yields(await get(treasury + month), month, today);
      if (rows.length < 2) {
        const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
        const previous = last.toISOString().slice(0, 7).replace('-', '');
        rows.push(...yields(await get(treasury + previous), previous, today));
      }
      check(rows.length >= 2, 'insufficient_history');
      const [current, baseline] = rows.sort((a, b) => b.date.localeCompare(a.date));
      check(Date.parse(today) - Date.parse(current.date) <= 7 * day, 'stale_data');
      check(Date.parse(current.date) - Date.parse(baseline.date) <= 7 * day, 'history_gap');
      const changeBps = Math.round((current.value - baseline.value) * 100);
      // Review thresholds are editorial assumptions, never a borrowing quote.
      const unusual = Math.abs(changeBps) >= 50 || [current, baseline].some(r => r.value < 0 || r.value > 20);
      return { status: unusual ? 'review' : changeBps ? 'proposed' : 'unchanged',
        comparison: 'previous_published_observation', current, baseline, changeBps };
    }),
    observe('oci_b300_B112237_pay_as_you_go', 'USD_per_GPU_hour', async get => {
      const value = b300(await get(oracle));
      // A fixed dated public reference, not the previous monitoring run.
      const baseline = { date: '2026-03-12', value: 15, url: priceList };
      const unusual = Math.abs(value - baseline.value) >= baseline.value * 0.25;
      return { status: unusual ? 'review' : value === baseline.value ? 'unchanged' : 'proposed',
        comparison: 'dated_list_price', current: { retrievedOn: today, value, url: oracle }, baseline };
    })
  ]);
  return { checkedAt, events };
}

module.exports = { monitor, yields, b300 };
if (require.main === module) {
  monitor().then(report => writeFile('events.json', JSON.stringify(report, null, 2) + '\n'))
    .catch(() => { process.exitCode = 1; });
}
