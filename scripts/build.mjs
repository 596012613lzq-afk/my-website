/**
 * 老头的小站 · 构建脚本
 * 作用：读取 blog/posts.json 与 blog/posts/*.md，
 *   1) 为每篇文章生成静态页 blog/<slug>/index.html（离线可读、可被搜索引擎直接抓）
 *   2) 生成 rss.xml
 *   3) 生成 sitemap.xml
 * 用法：node scripts/build.mjs
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';

const ROOT = process.cwd();
const SITE = 'https://laotou.is-a.dev';
const BLOG_DIR = join(ROOT, 'blog');
const POSTS_DIR = join(BLOG_DIR, 'posts');

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const stripTags = (html = '') => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

function slugify(text, fallback) {
  return (
    String(text)
      .toLowerCase()
      .trim()
      .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
      .replace(/^-+|-+$/g, '') || fallback
  );
}

/** 极简 Markdown 渲染：标题/加粗/斜体/行内代码/代码块/列表/引用/表格/分割线/链接/图片 */
function renderMarkdown(md) {
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  const toc = [];
  let usedIds = new Map();
  let i = 0;

  const inline = (s) => {
    let t = esc(s);
    t = t.replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`);
    t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<img src="${src}" alt="${alt}" loading="lazy" decoding="async">`);
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => {
      const ext = /^https?:/i.test(href);
      return `<a href="${href}"${ext ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
    });
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    t = t.replace(/(^|[\s（(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    return t;
  };

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*$/.test(line)) { i++; continue; }

    // 代码块
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const lang = fence[1];
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code${lang ? ` class="language-${lang}"` : ''}>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }

    // 标题
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const text = h[2].trim();
      const base = slugify(text, `h-${i}`);
      const n = (usedIds.get(base) || 0) + 1;
      usedIds.set(base, n);
      const id = n > 1 ? `${base}-${n}` : base;
      if (level === 2 || level === 3) toc.push({ level, text, id });
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      i++;
      continue;
    }

    // 分割线
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }

    // 表格
    if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s:|-]*$/.test(lines[i + 1])) {
      const cells = (row) => row.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const body = [];
      while (i < lines.length && /\|/.test(lines[i]) && !/^\s*$/.test(lines[i])) body.push(cells(lines[i++]));
      out.push(
        `<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>` +
          body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('') +
          '</tbody></table>'
      );
      continue;
    }

    // 引用
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote><p>${buf.map(inline).join('<br>')}</p></blockquote>`);
      continue;
    }

    // 列表
    if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items = [];
      while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*+]|\d+\.)\s+/, ''));
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</${tag}>`);
      continue;
    }

    // 段落
    const buf = [];
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,6}\s|```|>|\s*([-*+]|\d+\.)\s)/.test(lines[i])) {
      buf.push(lines[i++]);
    }
    out.push(`<p>${inline(buf.join('\n')).replace(/\n/g, '<br>')}</p>`);
  }

  return { html: out.join('\n'), toc };
}

const readText = (p) => readFileSync(p, 'utf8');

const STYLE = `
:root{--bg:#0a0e17;--card:#141d30;--text:#e6edf7;--muted:#8fa3bf;--accent:#00d4ff;--border:rgba(255,255,255,.08);--code-bg:#0d1524}
@media (prefers-color-scheme:light){:root{--bg:#f5f7fb;--card:#fff;--text:#16202f;--muted:#5b6b82;--accent:#0b7fd4;--border:rgba(0,0,0,.08);--code-bg:#f0f4fa}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;line-height:1.85;-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:underline}
a:focus-visible,button:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:4px}
.wrap{max-width:1080px;margin:0 auto;padding:30px 20px 60px}
.top{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:26px;font-size:14px;flex-wrap:wrap}
.brand{font-size:18px;font-weight:700}
.brand span{color:var(--accent)}
.layout{display:grid;grid-template-columns:minmax(0,1fr) 240px;gap:34px;align-items:start}
@media(max-width:860px){.layout{grid-template-columns:1fr}}
h1{font-size:27px;line-height:1.45;margin:0 0 10px}
.meta{color:var(--muted);font-size:13px;margin-bottom:24px;display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.tag{background:rgba(0,212,255,.12);color:var(--accent);border-radius:999px;padding:1px 9px}
article{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:26px 24px}
article h1,article h2{font-size:20px;margin:28px 0 10px}
article h3{font-size:17px;margin:22px 0 8px}
article h1:first-child{margin-top:0}
article p{margin:0 0 14px}
article ul,article ol{margin:0 0 14px;padding-left:22px}
article li{margin:4px 0}
article img{max-width:100%;height:auto;border-radius:10px}
article blockquote{margin:0 0 14px;padding:8px 14px;border-left:3px solid var(--accent);background:rgba(0,212,255,.06);color:var(--muted);border-radius:0 8px 8px 0}
article code{background:var(--code-bg);border:1px solid var(--border);border-radius:6px;padding:1px 6px;font-size:.92em;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
article pre{background:var(--code-bg);border:1px solid var(--border);border-radius:10px;padding:14px 16px;overflow:auto;margin:0 0 16px}
article pre code{background:none;border:0;padding:0;font-size:13px;line-height:1.6}
article table{border-collapse:collapse;width:100%;margin:0 0 16px;font-size:14px}
article th,article td{border:1px solid var(--border);padding:8px 10px;text-align:left}
article hr{border:0;border-top:1px solid var(--border);margin:26px 0}
.toc{position:sticky;top:24px;border:1px solid var(--border);border-radius:14px;padding:14px 16px;background:var(--card);font-size:13px}
.toc h2{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0 0 10px;font-weight:600}
.toc ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.toc a{color:var(--muted)}
.toc a:hover{color:var(--accent)}
.toc .lv3{padding-left:12px;font-size:12.5px}
@media(max-width:860px){.toc{position:static;margin-bottom:8px}}
.pager{display:flex;justify-content:space-between;gap:14px;margin-top:26px;font-size:14px;flex-wrap:wrap}
.pager a{display:block;flex:1;min-width:200px;border:1px solid var(--border);border-radius:12px;padding:12px 14px;background:var(--card);color:var(--text)}
.pager a:hover{border-color:rgba(0,212,255,.35);text-decoration:none}
.pager small{display:block;color:var(--muted);font-size:12px;margin-bottom:4px}
.disclaimer{margin-top:30px;font-size:12.5px;color:var(--muted);line-height:1.8;border-top:1px solid var(--border);padding-top:16px}
footer{margin-top:36px;padding-top:18px;border-top:1px solid var(--border);color:var(--muted);font-size:13px;text-align:center}
footer a{color:var(--muted)}
@media(prefers-reduced-motion:reduce){*{animation-duration:.001ms!important;transition-duration:.001ms!important}html{scroll-behavior:auto}}
`.trim();

const posts = JSON.parse(readText(join(BLOG_DIR, 'posts.json')))
  .filter((p) => p && p.slug)
  .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

const built = [];

for (let idx = 0; idx < posts.length; idx++) {
  const p = posts[idx];
  const mdPath = join(POSTS_DIR, `${p.slug}.md`);
  if (!existsSync(mdPath)) {
    console.warn(`! 缺少正文，跳过：${p.slug}.md`);
    continue;
  }
  const md = readText(mdPath);
  const rendered = renderMarkdown(md);
  // 正文首个 h1 与页面标题重复，去掉
  const html = rendered.html.replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');
  const toc = rendered.toc;
  const plain = stripTags(html);
  const chars = plain.length;
  const minutes = Math.max(1, Math.round(chars / 350));
  const url = `${SITE}/blog/${p.slug}/`;
  const prev = posts[idx + 1];
  const next = posts[idx - 1];

  const tocHtml = toc.length
    ? `<nav class="toc" aria-label="文章目录"><h2>目录</h2><ol>${toc
        .map((t) => `<li class="lv${t.level}"><a href="#${t.id}">${esc(t.text)}</a></li>`)
        .join('')}</ol></nav>`
    : '';

  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: p.title,
    description: p.summary || plain.slice(0, 140),
    datePublished: p.date || undefined,
    dateModified: p.date || undefined,
    inLanguage: 'zh-CN',
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    author: { '@type': 'Person', name: '老头', url: `${SITE}/` },
    publisher: { '@type': 'Person', name: '老头', url: `${SITE}/` },
    image: `${SITE}/og-image.jpg`,
    keywords: p.tag || undefined,
  };

  const page = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(p.title)} · 老头的小站</title>
<meta name="description" content="${esc(p.summary || plain.slice(0, 100))}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.summary || '')}">
<meta property="og:image" content="${SITE}/og-image.jpg">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="老头的小站 · 博客" href="${SITE}/rss.xml">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.json">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
<style>${STYLE}</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <div class="brand">老头<span>的小站</span></div>
    <div><a href="/blog/">← 全部文章</a> · <a href="/">回主页</a> · <a href="/rss.xml">RSS</a></div>
  </div>

  <div class="layout">
    <main>
      <h1>${esc(p.title)}</h1>
      <div class="meta">
        ${p.date ? `<span>🗓 ${esc(p.date)}</span>` : ''}
        ${p.tag ? `<span class="tag">${esc(p.tag)}</span>` : ''}
        <span>约 ${minutes} 分钟读完</span>
      </div>

      <article>
${html}
      </article>

      <div class="pager">
        ${prev ? `<a href="/blog/${prev.slug}/"><small>← 上一篇</small>${esc(prev.title)}</a>` : '<span></span>'}
        ${next ? `<a href="/blog/${next.slug}/" style="text-align:right"><small>下一篇 →</small>${esc(next.title)}</a>` : '<span></span>'}
      </div>

      <div class="disclaimer">
        本文由「老头的小站」原创，转载请注明出处与原文链接。文中观点仅为个人记录，不构成任何建议。
      </div>
    </main>
    ${tocHtml}
  </div>

  <footer><a href="/">回主页</a> · <a href="/blog/">全部文章</a> · © 2026 老头的小站</footer>
</div>
</body>
</html>
`;

  const dir = join(BLOG_DIR, p.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), page, 'utf8');
  built.push({ ...p, url, minutes, chars });
  console.log(`✓ 生成 /blog/${p.slug}/  (${minutes} 分钟)`);
}

// 清理已经不在 posts.json 里的旧目录（只删带我们生成标记的文件所在目录）
for (const name of readdirSync(BLOG_DIR)) {
  const full = join(BLOG_DIR, name);
  if (!statSync(full).isDirectory()) continue;
  if (name === 'posts') continue;
  if (posts.some((p) => p.slug === name)) continue;
  const idx = join(full, 'index.html');
  if (existsSync(idx) && readText(idx).includes('老头<span>的小站</span>')) {
    rmSync(full, { recursive: true, force: true });
    console.log(`- 清理过期文章目录 /blog/${name}/`);
  }
}

// RSS
const rssItems = built
  .map((p) => {
    const md = readText(join(POSTS_DIR, `${p.slug}.md`));
    const { html } = renderMarkdown(md);
    const desc = p.summary || stripTags(html).slice(0, 140);
    const d = p.date ? new Date(`${p.date}T08:00:00+08:00`) : new Date();
    return `    <item>
      <title>${esc(p.title)}</title>
      <link>${p.url}</link>
      <guid isPermaLink="true">${p.url}</guid>
      <pubDate>${d.toUTCString()}</pubDate>
      ${p.tag ? `<category>${esc(p.tag)}</category>` : ''}
      <description>${esc(desc)}</description>
    </item>`;
  })
  .join('\n');

const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>老头的小站 · 博客</title>
    <link>${SITE}/blog/</link>
    <description>记录生活、折腾和各种瞎捣鼓。</description>
    <language>zh-CN</language>
    <lastBuildDate>${(built[0] && built[0].date ? new Date(`${built[0].date}T08:00:00+08:00`) : new Date()).toUTCString()}</lastBuildDate>
    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml"/>
${rssItems}
  </channel>
</rss>
`;
writeFileSync(join(ROOT, 'rss.xml'), rss, 'utf8');
console.log('✓ 生成 rss.xml');

// sitemap —— lastmod 用构建当天（北京时间），不再挂死在文章日期上
const now = new Date();
const today = new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const urls = [
  { loc: `${SITE}/`, lastmod: today, changefreq: 'weekly', priority: '1.0' },
  { loc: `${SITE}/blog/`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
  ...built.map((p) => ({ loc: p.url, lastmod: p.date || today, changefreq: 'monthly', priority: '0.7' })),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
writeFileSync(join(ROOT, 'sitemap.xml'), sitemap, 'utf8');
console.log(`✓ 生成 sitemap.xml（${urls.length} 条）`);
console.log(`\n完成：${built.length} 篇文章`);
