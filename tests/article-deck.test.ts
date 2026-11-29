import { describe, it, expect } from 'vitest';
import { deckCommand, deckPrompt, parseDeck, localDeckMessages, deckReport } from '../electron/article-deck';
import { extractArticle, resolvePublic } from '../electron/article-reader';

const article = { url: 'https://example.com/a', title: 'Bronkoskopi - Wikipedia', text: 'Isi artikel tentang bronkoskopi. '.repeat(40), truncated: false };

describe('PPT from article: intent', () => {
  it('detects natural requests with a link', () => {
    const r = deckCommand('bud bikinin ppt 6 slide dari artikel ini https://example.com/x?id=1. untuk mahasiswa');
    expect(r).toEqual({ url: 'https://example.com/x?id=1', useLast: false, slides: 6, audience: 'mahasiswa' });
    expect(deckCommand('Buatkan presentasi dari link https://news.example/post')?.slides).toBe(8);
  });
  it('uses the article just read when no link is given', () => {
    expect(deckCommand('jadiin powerpoint dari artikel tadi')).toMatchObject({ useLast: true, url: undefined });
    expect(deckCommand('tolong buat slide dari berita itu')).toMatchObject({ useLast: true });
  });
  it('clamps slide counts and ignores unrelated or negated requests', () => {
    expect(deckCommand('bikin ppt 40 slide dari artikel ini https://a.example/x')?.slides).toBe(15);
    expect(deckCommand('bikin ppt 1 slide dari artikel ini https://a.example/x')?.slides).toBe(3);
    expect(deckCommand('ppt itu apa sih?')).toBeUndefined();
    expect(deckCommand('bikin ppt tentang strategi pemasaran')).toBeUndefined();
    expect(deckCommand('jangan bikin ppt dari artikel ini')).toBeUndefined();
  });
});

describe('PPT from article: model output validation', () => {
  it('prompt treats article as untrusted data and asks for JSON only', () => {
    const m = deckPrompt(article, { slides: 5 });
    expect(m[0].content).toMatch(/tidak tepercaya/);
    expect(m[0].content).toMatch(/tepat 5 slide/);
    expect(JSON.parse(m[1].content!).url).toBe(article.url);
    expect(localDeckMessages(m)[1].content).toMatch(/\/no_think$/);
  });
  it('accepts fenced JSON, varied key names, missing title and strips thinking', () => {
    const raw = '<think>hmm</think>```json\n{"slides":[{"judul":"A","points":["satu","dua"]},{"title":"B","content":"- tiga\\n- empat"}]}\n```';
    const d = parseDeck(raw, article, { slides: 8 });
    expect(d.title).toBe('Bronkoskopi');
    expect(d.slides.map((s) => s.title)).toEqual(['Bronkoskopi', 'A', 'B', 'Sumber']);
    expect(d.slides[1].body).toBe('• satu\n• dua');
    expect(d.slides[2].body).toBe('• tiga\n• empat');
    expect(d.slides.at(-1)!.body).toMatch(/https:\/\/example\.com\/a/);
  });
  it('limits slide count to the request and rejects junk', () => {
    const many = JSON.stringify({ title: 'T', slides: Array.from({ length: 12 }, (_, i) => ({ title: 'S' + i, bullets: ['x'] })) });
    expect(parseDeck(many, article, { slides: 4 }).slides.length).toBe(6);
    expect(() => parseDeck('maaf saya tidak bisa', article, { slides: 4 })).toThrow(/JSON/);
    expect(() => parseDeck('{"slides":[{"title":"x"}]}', article, { slides: 4 })).toThrow(/format/);
  });
  it('report lists slides, the file and the source honestly', () => {
    const d = parseDeck('{"title":"T","slides":[{"title":"A","bullets":["a"]},{"title":"B","bullets":["b"]}]}', { ...article, truncated: true }, { slides: 8 });
    const r = deckReport(d, 'C:\\out\\presentasi.pptx', { ...article, truncated: true }, 'Groq');
    expect(r).toMatch(/presentasi\.pptx/);
    expect(r).toMatch(/teks terpotong/);
    expect(r).toMatch(/1\. A\n2\. B/);
  });
});

describe('article reader fixes', () => {
  it('falls back to the OS resolver when the DNS server refuses direct queries', async () => {
    const signal = new AbortController().signal;
    const refused = async () => { throw Object.assign(Error('queryA ECONNREFUSED'), { code: 'ECONNREFUSED' }); };
    expect(await resolvePublic('example.com', signal, refused, async () => ['93.184.215.14'])).toEqual(['93.184.215.14']);
    const notFound = async () => { throw Object.assign(Error('ENOTFOUND'), { code: 'ENOTFOUND' }); };
    await expect(resolvePublic('nope.invalid', signal, notFound, async () => ['1.1.1.1'])).rejects.toThrow(/ENOTFOUND/);
  });
  it('a long article that merely mentions captcha is readable; challenge pages are not', () => {
    const body = '<html><head><title>Bronchoscopy</title><script>var c="wgCaptcha";</script></head><body><main>' + Array.from({ length: 10 }, (_, i) => `<p>Paragraph ${i}: bronchoscopy is an endoscopic technique of visualizing the inside of the airways.</p>`).join('') + '</main></body></html>';
    expect(extractArticle(body, 'https://en.wikipedia.org/wiki/Bronchoscopy').title).toBe('Bronchoscopy');
    expect(() => extractArticle('<html><head><title>Just a moment...</title></head><body><p>Checking your browser before accessing the site.</p></body></html>', 'https://a.example/')).toThrow(/verifikasi manusia/);
    expect(() => extractArticle('<html><body><div class="g-recaptcha"></div><p>Please complete the captcha to continue reading.</p></body></html>', 'https://a.example/')).toThrow(/verifikasi manusia/);
  });
});
