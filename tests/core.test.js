/* Run with: node tests/core.test.js */
const assert = require('assert');
const C = require('../assets/core.js');

function test(name, fn) {
  try {
    fn();
    console.log('ok  ' + name);
  } catch (error) {
    console.error('FAIL ' + name);
    throw error;
  }
}

test('Chinese request becomes useful GitHub terms', () => {
  const intent = C.parseIntent('我想找一个安卓下载器');
  assert.deepStrictEqual(intent.terms, ['android', 'downloader']);
  assert.strictEqual(intent.display, 'android · downloader');
  assert.ok(intent.query.includes('in:name,description is:public'));
});

test('English words are never split by the Chinese synonym table', () => {
  const intent = C.parseIntent('build ui quick guide');
  assert.deepStrictEqual(intent.terms, ['build', 'ui', 'quick', 'guide']);
});

test('category words and filler are normalized', () => {
  assert.strictEqual(C.parseIntent('免费看小说的阅读器').display, 'novel · reader');
  assert.strictEqual(C.parseIntent('AI 聊天 app').display, 'ai · chat');
  assert.strictEqual(C.parseIntent('帮我找大模型工具').display, 'llm · tool');
  assert.strictEqual(C.parseIntent('tool').display, 'tool');
});

test('GitHub repo URLs go straight to the repo; bare a/b stays a search', () => {
  const intent = C.parseIntent('https://github.com/facebook/react');
  assert.deepStrictEqual(intent.repoRef, { owner: 'facebook', name: 'react' });
  assert.ok(intent.query.includes('repo:facebook/react'));
  assert.strictEqual(C.parseIntent('facebook/react').repoRef, null);
  assert.strictEqual(C.parseIntent('facebook/react').display, 'facebook · react');
  assert.strictEqual(C.parseIntent('ci/cd').repoRef, null);
  assert.strictEqual(C.parseIntent('ui/ux').repoRef, null);
});

test('filler verbs no longer poison translated queries', () => {
  assert.strictEqual(C.parseIntent('支持安卓的下载器').query,
    'android downloader in:name,description is:public');
  assert.strictEqual(C.parseIntent('能看小说的阅读器').query,
    'novel reader in:name,description is:public');
});

test('translated compounds survive filler removal', () => {
  assert.strictEqual(C.parseIntent('搜索引擎').query, 'search engine in:name,description is:public');
  assert.deepStrictEqual(C.parseIntent('高可用数据库').groups, ['high availability', 'database']);
  assert.strictEqual(C.parseIntent('支持向量机').query, 'svm in:name,description is:public');
});

test('multi-word translations stay together and unknown nouns survive', () => {
  const files = C.parseIntent('安卓文件管理器');
  assert.deepStrictEqual(files.groups, ['android', 'file manager']);
  assert.strictEqual(files.query, 'android file manager in:name,description is:public');
  const douyin = C.parseIntent('抖音安卓下载器');
  assert.deepStrictEqual(douyin.groups, ['抖音', 'android', 'downloader']);
  assert.strictEqual(douyin.query, '抖音 android downloader in:name,description is:public');
  assert.deepStrictEqual(C.parseIntent('文生图 安卓').groups, ['text to image', 'android']);
});

test('advanced qualifiers are preserved', () => {
  const intent = C.parseIntent('topic:android stars:>1000');
  assert.strictEqual(intent.advanced, true);
  assert.strictEqual(intent.query, 'topic:android stars:>1000');
});

test('empty searches widen progressively into READMEs, then the head noun', () => {
  const intent = C.parseIntent('支持安卓的下载器');
  assert.strictEqual(C.buildSearchQuery(intent, {}, 1),
    'android downloader in:name,description,readme is:public');
  assert.strictEqual(C.buildSearchQuery(intent, {}, 2),
    'downloader in:name,description,readme is:public');
});

test('filters are added without touching direct repo lookups', () => {
  const intent = C.parseIntent('安卓下载器');
  const q = C.buildSearchQuery(intent, { language: 'Kotlin', stars: 1000 });
  assert.ok(q.includes('language:"Kotlin"'));
  assert.ok(q.includes('stars:>=1000'));
  const direct = C.parseIntent('https://github.com/facebook/react');
  assert.strictEqual(C.buildSearchQuery(direct, { language: 'Go' }), 'repo:facebook/react is:public');
  const advanced = C.parseIntent('topic:android stars:>1000');
  assert.strictEqual(C.buildSearchQuery(advanced, {}), 'topic:android stars:>1000 is:public');
});

test('search params sort correctly and keep page numbers', () => {
  const intent = C.parseIntent('安卓下载器');
  const params = new URLSearchParams(C.buildSearchParams(intent, { sort: 'stars' }, false, 3));
  assert.strictEqual(params.get('sort'), 'stars');
  assert.strictEqual(params.get('order'), 'desc');
  assert.strictEqual(params.get('page'), '3');
  assert.strictEqual(params.get('per_page'), '20');
});

test('counts and bytes read naturally in Chinese', () => {
  assert.strictEqual(C.formatCount(999), '999');
  assert.strictEqual(C.formatCount(1200), '1.2k');
  assert.strictEqual(C.formatCount(12345), '1.2万');
  assert.strictEqual(C.formatBytes(1024), '1.0 KB');
  assert.strictEqual(C.formatBytes(12345678), '12 MB');
  assert.strictEqual(C.formatBytes(-1), '');
});

test('ages are relative', () => {
  const now = new Date('2026-12-29T12:00:00Z');
  assert.strictEqual(C.timeAgo('2026-12-29T11:59:30Z', now), '刚刚');
  assert.strictEqual(C.timeAgo('2026-12-29T11:30:00Z', now), '30 分钟前');
  assert.strictEqual(C.timeAgo('2026-12-27T12:00:00Z', now), '2 天前');
});

test('filenames are safe for Android storage', () => {
  assert.strictEqual(C.safeFilename('a/b:c*?.zip'), 'a_b_c__.zip');
  assert.strictEqual(C.safeFilename('  '), 'download');
  assert.ok(C.safeFilename('x'.repeat(200) + '.zip').length <= 120);
});

test('source archive URLs encode branches', () => {
  const info = C.repoZipInfo({ full_name: 'o/n', name: 'n', owner: { login: 'o' }, default_branch: 'release/1.0' });
  assert.strictEqual(info.url, 'https://github.com/o/n/archive/refs/heads/release/1.0.zip');
  assert.strictEqual(info.filename, 'o-n-release-1.0.zip');
});

test('Markdown is escaped before formatting', () => {
  const html = C.renderMarkdown('<script>alert(1)</script> **bold**\n\n```\n<b>code</b>\n```');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<strong>bold</strong>'));
  assert.ok(html.includes('&lt;b&gt;code&lt;/b&gt;'));
});

test('Markdown links only keep http(s), and images become labels', () => {
  const html = C.renderMarkdown('[ok](https://example.com/a) [bad](javascript:alert(1)) ![alt](https://img.example/x.png)');
  assert.ok(html.includes('href="https://example.com/a"'));
  assert.ok(!html.includes('href="javascript:'));
  assert.ok(html.includes('[图片：alt]'));
});

test('Markdown lists and emphasis survive', () => {
  const html = C.renderMarkdown('# Title\n\n- one\n- two\n\n1. first\n2. second\n\n~~old~~ *new* `code`');
  assert.ok(html.includes('<h1>Title</h1>'));
  assert.ok(html.includes('<ul>'));
  assert.ok(html.includes('<li>one</li>'));
  assert.ok(html.includes('<ol>'));
  assert.ok(html.includes('<del>old</del>'));
  assert.ok(html.includes('<em>new</em>'));
  assert.ok(html.includes('<code>code</code>'));
});

test('raw HTML inside Markdown cannot create attributes', () => {
  const html = C.renderMarkdown('[x](https://a.example/" onmouseover="alert(1))');
  assert.ok(!html.includes('onmouseover="alert'));
});

console.log('\nAll core tests passed.');
