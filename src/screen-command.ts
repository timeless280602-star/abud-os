// Local intent routing: only explicit screen-recording requests; never auto-capture.
export type ScreenCommand = { kind: "start"; seconds: number } | { kind: "stop" } | { kind: "invalid" };
const target = /\b(?:screen\s*record(?:ing)?|record\s+(?:the\s+|my\s+)?screen|rekam(?:an)?\s+(?:layar|desktop|screen))\b/;
const words: Record<string, number> = {satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,one:1,two:2,three:3,four:4,five:5,ten:10};
export function screenCommand(raw: string): ScreenCommand | null {
  const s = raw.toLowerCase().replace(/[^\p{L}\p{N}.,?!\s]/gu, " ").replace(/\s+/g," ").trim();
  if (!target.test(s) || /\b(?:jangan|tidak usah|gak usah|nggak usah|don t|do not)\s+(?:screen\s*record|record|rekam)/.test(s) || /\b(?:apa itu|what is|cara|tutorial|jelaskan|how to)\b/.test(s)) return null;
  if (/\b(?:stop|hentikan|berhenti|akhiri)\b/.test(s)) return {kind:"stop"};
  const d = s.match(/\b(\d+(?:[.,]\d+)?|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|one|two|three|four|five|ten)\s*(detik|seconds?|secs?|menit|minutes?|mins?)\b/);
  if (!d && /\b(?:bisa|can|support|mendukung)\b/.test(s)) return null;
  if (!d && !/\b(?:rekam|record|screen record)\b/.test(s)) return null;
  const seconds = d ? (words[d[1]] ?? Number(d[1].replace(",","."))) * (/^(menit|min)/.test(d[2]) ? 60 : 1) : 10;
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 120) return {kind:"invalid"};
  return {kind:"start",seconds};
}
