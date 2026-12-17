/**
 * Curated MVP universe — a Nifty 50 subset (per MRD §6.1: 10–20 stocks,
 * kept small to respect free-tier API rate limits).
 */
export interface CuratedStock {
  /** Primary Yahoo Finance symbol (NSE). */
  symbol: string;
  /** NSE ticker. */
  ticker: string;
  name: string;
  shortName: string;
  sector: string;
  /** Query used against Google News RSS. */
  newsQuery: string;
  /** Legacy or alias symbols for backwards compatibility / direct URL hits. */
  aliases?: string[];
}

export const CURATED_STOCKS: CuratedStock[] = [
  { symbol: "RELIANCE.NS", ticker: "RELIANCE", name: "Reliance Industries Ltd", shortName: "Reliance", sector: "Energy & Conglomerate", newsQuery: '"Reliance Industries" stock' },
  { symbol: "TCS.NS", ticker: "TCS", name: "Tata Consultancy Services Ltd", shortName: "TCS", sector: "IT Services", newsQuery: '"Tata Consultancy" OR "TCS" stock' },
  { symbol: "HDFCBANK.NS", ticker: "HDFCBANK", name: "HDFC Bank Ltd", shortName: "HDFC Bank", sector: "Banking", newsQuery: '"HDFC Bank" stock' },
  { symbol: "ICICIBANK.NS", ticker: "ICICIBANK", name: "ICICI Bank Ltd", shortName: "ICICI Bank", sector: "Banking", newsQuery: '"ICICI Bank" stock' },
  { symbol: "INFY.NS", ticker: "INFY", name: "Infosys Ltd", shortName: "Infosys", sector: "IT Services", newsQuery: '"Infosys" stock' },
  { symbol: "SBIN.NS", ticker: "SBIN", name: "State Bank of India", shortName: "SBI", sector: "Banking", newsQuery: '"State Bank of India" OR "SBI" shares' },
  { symbol: "BHARTIARTL.NS", ticker: "BHARTIARTL", name: "Bharti Airtel Ltd", shortName: "Airtel", sector: "Telecom", newsQuery: '"Bharti Airtel" stock' },
  { symbol: "ITC.NS", ticker: "ITC", name: "ITC Ltd", shortName: "ITC", sector: "FMCG", newsQuery: '"ITC" shares OR "ITC stock"' },
  { symbol: "LT.NS", ticker: "LT", name: "Larsen & Toubro Ltd", shortName: "L&T", sector: "Infrastructure", newsQuery: '"Larsen & Toubro" OR "L&T" stock' },
  { symbol: "KOTAKBANK.NS", ticker: "KOTAKBANK", name: "Kotak Mahindra Bank Ltd", shortName: "Kotak Bank", sector: "Banking", newsQuery: '"Kotak Mahindra" stock' },
  { symbol: "HINDUNILVR.NS", ticker: "HINDUNILVR", name: "Hindustan Unilever Ltd", shortName: "HUL", sector: "FMCG", newsQuery: '"Hindustan Unilever" OR "HUL" stock' },
  {
    symbol: "TMPV.NS",
    ticker: "TMPV",
    name: "Tata Motors Passenger Vehicles Ltd",
    shortName: "Tata Motors",
    sector: "Automobiles",
    newsQuery: '"Tata Motors" OR "TMPV" stock',
    aliases: ["TATAMOTORS.NS", "TATAMOTORS"],
  },
  { symbol: "ADANIENT.NS", ticker: "ADANIENT", name: "Adani Enterprises Ltd", shortName: "Adani Ent.", sector: "Conglomerate", newsQuery: '"Adani Enterprises" stock' },
  { symbol: "MARUTI.NS", ticker: "MARUTI", name: "Maruti Suzuki India Ltd", shortName: "Maruti", sector: "Automobiles", newsQuery: '"Maruti Suzuki" stock' },
  { symbol: "SUNPHARMA.NS", ticker: "SUNPHARMA", name: "Sun Pharmaceutical Industries Ltd", shortName: "Sun Pharma", sector: "Pharma", newsQuery: '"Sun Pharma" stock' },
];

export function getStock(rawSymbol: string): CuratedStock | undefined {
  if (!rawSymbol) return undefined;
  const target = rawSymbol.toUpperCase();
  return CURATED_STOCKS.find(
    (s) => s.symbol === target || s.ticker === target || s.aliases?.includes(target),
  );
}

export function isSupportedSymbol(rawSymbol: string): boolean {
  if (!rawSymbol) return false;
  const target = rawSymbol.toUpperCase();
  return getStock(target) !== undefined || /^[A-Z0-9&\-]{1,20}\.(NS|BO)$/.test(target);
}
