/*
 * hithub — shared, pure helpers for the search UI. This file has no DOM
 * dependencies so the same code can be checked with node tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HithubCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FILLER_PHRASES = [
    '请帮我找一下', '请帮我找', '帮我找一下', '帮我找', '帮我推荐', '我想找', '我想要', '想找',
    '有没有', '推荐一些', '推荐一款', '推荐几个', '推荐', '好用的', '好用', '最好用的', '最好',
    '看一下', '看看', '找找', '找一找', '能不能', '可以', '支持', '能看', '可以看', '能够',
    '我想看', '我想', '我要', '想看', '适合', '用于', '可用', '可使用', '可以使用', '能使用', '用来',
    '怎么', '如何', '怎样', '求推荐', '求一个', '搜索', '搜一下', '查一下', '查找', '查一查',
    '有没有好用的', '寻找', '找一下', '找一款', '找一个', '找一些', '关于', '一个', '一款', '一些',
    '开源的', '开源', '免费的', '免费', 'github上的', 'github上', 'github', '项目', '软件', '应用',
    'app', '的', '了', '吗', '呢'
  ].sort(function (a, b) { return b.length - a.length; });

  // Chinese intent words -> English words that GitHub repositories actually use.
  // Longest keys are replaced first, so 下载器 wins over 下载.
  var SYNONYMS = {
    '下载器': 'downloader', '下载工具': 'downloader', '下载': 'download', '加速器': 'accelerator',
    '加速': 'accelerator', '代理': 'proxy', '梯子': 'vpn', '翻墙': 'vpn',
    '人工智能': 'ai', '大模型': 'llm', '大语言模型': 'llm', '语言模型': 'llm', '机器学习': 'machine learning',
    '深度学习': 'deep learning', '神经网络': 'neural network', '智能': 'ai', '模型': 'model', '提示词': 'prompt',
    '安卓': 'android', '苹果': 'ios', '苹果手机': 'ios', '鸿蒙': 'harmonyos', '跨平台': 'cross-platform',
    '小程序': 'miniprogram', '前端': 'frontend', '后端': 'backend', '全栈': 'fullstack', '移动端': 'mobile',
    '桌面': 'desktop', '启动器': 'launcher', '桌面端': 'desktop', '电脑': 'desktop', '电脑版': 'desktop',
    '手机': 'mobile', '手机版': 'mobile',
    '播放器': 'player', '视频': 'video', '音乐': 'music', '音频': 'audio', '小说': 'novel', '漫画': 'manga',
    '阅读器': 'reader', '阅读': 'reader', '电子书': 'ebook', '字幕': 'subtitle', '直播': 'live',
    '图片': 'image', '图像': 'image', '相册': 'gallery', '壁纸': 'wallpaper', '相机': 'camera', '图标': 'icon',
    '头像': 'avatar', '表情包': 'sticker', '设计': 'design', '配色': 'color', '字体': 'font',
    '聊天': 'chat', '机器人': 'bot', '客服': 'customer service', '语音': 'voice', '翻译': 'translate',
    '输入法': 'ime', '键盘': 'keyboard', '通知': 'notification', '邮件': 'email', '日历': 'calendar',
    '待办': 'todo', '笔记': 'notes', '博客': 'blog', '简历': 'resume', '文档': 'documentation',
    '教程': 'tutorial', '学习': 'learning', '课程': 'course', '面试': 'interview', '算法': 'algorithm',
    '数据结构': 'data structure', '刷题': 'leetcode', '书籍': 'book', 'awesome': 'awesome',
    '自动化': 'automation', '脚本': 'script', '爬虫': 'crawler', '工具': 'tool', '工具箱': 'toolbox',
    '管理系统': 'admin', '管理后台': 'admin', '后台': 'admin', '管理': 'manager', '面板': 'dashboard',
    '监控': 'monitor', '日志': 'log', '测试': 'test', '部署': 'deploy', '容器': 'docker', '云': 'cloud',
    '服务器': 'server', '客户端': 'client', '数据库': 'database', '缓存': 'cache', '消息队列': 'message queue',
    '游戏': 'game', '引擎': 'engine', '插件': 'plugin', '主题': 'theme', '模板': 'template', '框架': 'framework',
    '浏览器': 'browser', '编辑器': 'editor', '终端': 'terminal', '命令行': 'cli', '数据库管理': 'database manager',
    '文件': 'file', '文件管理': 'file manager', '传输': 'transfer', '同步': 'sync', '备份': 'backup', '压缩': 'compress',
    '解压': 'unzip', '加密': 'encrypt', '密码': 'password', '安全': 'security', '漏洞': 'vulnerability',
    '逆向': 'reverse engineering', '破解': 'crack', '清理': 'cleaner', '优化': 'optimizer', '省电': 'battery',
    '存储': 'storage', '磁盘': 'disk', '系统': 'system', '驱动': 'driver', '刷机': 'rom', 'root': 'root',
    '地图': 'map', '定位': 'location', '导航': 'navigation', '天气': 'weather', '健康': 'health', '运动': 'fitness',
    '记账': 'bookkeeping', '购物': 'shopping', '商城': 'shop', '支付': 'payment', '外卖': 'takeaway',
    '智能家居': 'smart home', '物联网': 'iot', '硬件': 'hardware', '嵌入式': 'embedded', '单片机': 'mcu',
    '区块链': 'blockchain', '加密货币': 'crypto', '以太坊': 'ethereum', '比特币': 'bitcoin',
    '生成': 'generator', '生成器': 'generator', '识别': 'recognition', '人脸': 'face', '指纹': 'fingerprint',
    '二维码': 'qrcode', '扫描': 'scanner', 'ocr': 'ocr', 'pdf': 'pdf', 'office': 'office', '表格': 'spreadsheet',
    '思维导图': 'mindmap', '流程图': 'flowchart', '白板': 'whiteboard', '协作': 'collaboration', '团队': 'team',
    '任务': 'task', '任务管理': 'task manager', '时间管理': 'time management', '番茄钟': 'pomodoro',
    '个人主页': 'homepage', '作品集': 'portfolio', '博客系统': 'blog', '建站': 'website', '网站': 'website',
    '静态网站': 'static site', '文档生成': 'documentation generator', '搜索引擎': 'search engine',
    '脚手架': 'starter', '样板': 'boilerplate', '组件库': 'component library', 'ui': 'ui', '图标库': 'icon library',
    '低代码': 'low-code', '无代码': 'no-code', '可视化': 'visualization', '图表': 'chart', '大屏': 'dashboard',
    '智能体': 'agent', '工作流': 'workflow', '知识库': 'knowledge base', '去广告': 'adblock',
    '广告拦截': 'adblock', '无广告': 'adblock', '磁力': 'magnet', '磁力链接': 'magnet link',
    '种子': 'torrent', '自动点击': 'auto clicker', '连点器': 'auto clicker', '证件照': 'id photo',
    '去水印': 'watermark remover', '网盘': 'cloud drive', '背单词': 'vocabulary', '词典': 'dictionary',
    '菜谱': 'recipe', '旅行': 'travel', '时钟': 'clock', '计算器': 'calculator',
    '遥控器': 'remote control', '模拟器': 'emulator', '虚拟机': 'virtual machine', '微调': 'fine-tuning',
    '语音识别': 'speech recognition', '语音合成': 'text to speech', '图像生成': 'image generation', '文生图': 'text to image',
    '支持向量机': 'svm', '高可用': 'high availability', '可用性': 'availability'
  };
  // Only CJK keys are substituted as substrings. ASCII keys such as "ui"
  // would otherwise turn "build" into "b ui ld".
  var SYNONYM_KEYS = Object.keys(SYNONYMS).filter(function (key) {
    return /[\u4e00-\u9fff]/.test(key);
  }).sort(function (a, b) { return b.length - a.length; });

  var STOP_WORDS = {
    'a': 1, 'an': 1, 'the': 1, 'for': 1, 'to': 1, 'of': 1, 'in': 1, 'on': 1, 'with': 1, 'and': 1, 'or': 1,
    'is': 1, 'are': 1, 'be': 1, 'this': 1, 'that': 1, 'it': 1, 'my': 1, 'me': 1, 'i': 1, 'want': 1, 'need': 1,
    'find': 1, 'please': 1, 'best': 1, 'good': 1, 'free': 1, 'open': 1, 'source': 1, 'github': 1,
    'project': 1, 'projects': 1, 'app': 1, 'apps': 1, 'application': 1, 'software': 1,
    'some': 1, 'any': 1, 'what': 1, 'which': 1, 'how': 1
  };

  var LANGUAGES = [
    { id: 'JavaScript', label: 'JavaScript', color: '#f1e05a' },
    { id: 'TypeScript', label: 'TypeScript', color: '#3178c6' },
    { id: 'Python', label: 'Python', color: '#3572A5' },
    { id: 'Kotlin', label: 'Kotlin', color: '#A97BFF' },
    { id: 'Java', label: 'Java', color: '#b07219' },
    { id: 'Go', label: 'Go', color: '#00ADD8' },
    { id: 'Rust', label: 'Rust', color: '#dea584' },
    { id: 'C++', label: 'C++', color: '#f34b7d' },
    { id: 'C#', label: 'C#', color: '#178600' },
    { id: 'Swift', label: 'Swift', color: '#F05138' },
    { id: 'Dart', label: 'Dart', color: '#00B4AB' },
    { id: 'PHP', label: 'PHP', color: '#4F5D95' },
    { id: 'C', label: 'C', color: '#555555' },
    { id: 'Shell', label: 'Shell', color: '#89e051' },
    { id: 'HTML', label: 'HTML', color: '#e34c26' },
    { id: 'CSS', label: 'CSS', color: '#563d7c' },
    { id: 'Vue', label: 'Vue', color: '#41b883' },
    { id: 'Ruby', label: 'Ruby', color: '#701516' }
  ];
  var LANGUAGE_COLORS = (function () {
    var out = {};
    LANGUAGES.forEach(function (l) { out[l.id.toLowerCase()] = l.color; });
    out['jupyter notebook'] = '#DA5B0B';
    out['scss'] = '#c6538c';
    out['svelte'] = '#ff3e00';
    out['astro'] = '#ff5a03';
    out['lua'] = '#000080';
    out['r'] = '#198CE7';
    out['zig'] = '#ec915c';
    out['nix'] = '#7e7eff';
    out['elixir'] = '#6e4a7e';
    out['scala'] = '#c22d40';
    out['haskell'] = '#5e5086';
    out['objective-c'] = '#438eff';
    out['dockerfile'] = '#384d54';
    out['vim script'] = '#199f4b';
    return out;
  }());

  function languageColor(language) {
    if (!language) return '#8b949e';
    return LANGUAGE_COLORS[String(language).toLowerCase()] || '#8b949e';
  }

  var ADVANCED_RE = /(^|\s)(in|repo|user|org|language|stars|forks|topic|pushed|created|license|archived|is|size|followers|mirrors):/i;
  var GITHUB_REPO_RE = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:[\/#?].*)?$/i;

  function repoRefOf(raw) {
    var text = String(raw || '').trim();
    // Only an explicit github.com/owner/repo URL is a direct lookup. Bare
    // "ci/cd" or "ui/ux" should stay a normal keyword search.
    var m = GITHUB_REPO_RE.exec(text);
    if (!m) return null;
    if (m[1] === '.' || m[1] === '..' || m[2] === '.' || m[2] === '..') return null;
    return { owner: m[1], name: m[2].replace(/\.git$/i, '') };
  }

  /**
   * Turn a natural-language (often Chinese) request into concrete GitHub search
   * words. `groups` keep multi-word mappings ("file manager") together, and
   * `terms` is the flat list used for display.
   */
  function parseIntent(raw) {
    var original = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ');
    var result = {
      original: original, advanced: false, groups: [], terms: [], query: '', display: '', repoRef: null, changed: false
    };
    if (!original) return result;

    var repoRef = repoRefOf(original);
    if (repoRef) {
      result.repoRef = repoRef;
      result.query = 'repo:' + repoRef.owner + '/' + repoRef.name + ' is:public';
      result.display = repoRef.owner + '/' + repoRef.name;
      return result;
    }

    if (ADVANCED_RE.test(original)) {
      result.advanced = true;
      result.query = original;
      result.terms = [original];
      result.display = '高级搜索表达式';
      result.changed = true;
      return result;
    }

    var s = ' ' + original.toLowerCase() + ' ';
    var mappedValues = [];

    // Translate known concepts first, and temporarily turn them into numeric
    // placeholders so filler removal can never eat part of a translated phrase
    // ("搜索引擎" must not lose "搜索").
    SYNONYM_KEYS.forEach(function (key) {
      if (s.indexOf(key) >= 0) {
        s = s.split(key).join(' \u0001' + SYNONYMS[key] + '\u0001 ');
      }
    });
    s = s.replace(/\u0001([^\u0001]+)\u0001/g, function (_, value) {
      mappedValues.push(value);
      return ' \u0002' + (mappedValues.length - 1) + '\u0002 ';
    });

    FILLER_PHRASES.forEach(function (phrase) {
      if (!phrase) return;
      // ASCII filler words are matched as words, CJK filler anywhere in the text.
      if (/^[a-z0-9 ]+$/.test(phrase)) {
        var escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
        s = s.replace(new RegExp('(^|[^a-z0-9])' + escaped + '(?=[^a-z0-9]|$)', 'g'), '$1 ');
      } else {
        s = s.split(phrase).join(' ');
      }
    });
    s = s.replace(/\u0002(\d+)\u0002/g, function (_, index) {
      var value = mappedValues[Number(index)];
      return value ? ' \u0001' + value + '\u0001 ' : ' ';
    });
    s = s.replace(/[，。！？、,.!?;；:："'“”‘’()（）【】\[\]{}<>《》|\\]/g, ' ');

    var groups = [];
    var groupSeen = {};
    var tokenSeen = {};

    function addMappedGroup(phrase) {
      var clean = String(phrase || '').replace(/\s+/g, ' ').trim();
      if (!clean) return;
      var groupKey = clean.toLowerCase();
      if (groupSeen[groupKey]) return;
      groupSeen[groupKey] = true;
      groups.push(clean);
      clean.split(' ').forEach(function (word) {
        tokenSeen[word.toLowerCase()] = true;
      });
    }

    function addLeftoverGroup(word) {
      var clean = String(word || '').trim();
      if (!clean) return;
      if (/^[\u4e00-\u9fff]+$/.test(clean)) {
        if (clean.length < 2) return;
      } else {
        clean = clean.slice(0, 48);
      }
      var key = clean.toLowerCase();
      if (STOP_WORDS[key] || groupSeen[key] || tokenSeen[key]) return;
      groupSeen[key] = true;
      tokenSeen[key] = true;
      groups.push(clean);
    }

    // Walk the marked-up string in its original order: mapped phrases and
    // untranslated words keep the sequence the person wrote them in.
    var scan = /\u0001([^\u0001]+)\u0001|[a-z0-9][a-z0-9+#._-]*|[\u4e00-\u9fff]+/g;
    var found;
    while ((found = scan.exec(s)) !== null) {
      if (found[1] !== undefined) addMappedGroup(found[1]);
      else addLeftoverGroup(found[0]);
    }

    if (groups.length === 0) {
      // Nothing useful survived: keep the original text so an unusual query
      // still reaches GitHub instead of hiding in an empty result page.
      groups = [original];
      result.terms = [original];
      result.groups = groups;
      result.changed = false;
    } else {
      result.groups = groups;
      var flatSeen = {};
      var flat = [];
      groups.forEach(function (group) {
        group.split(' ').forEach(function (word) {
          var key = word.toLowerCase();
          if (flatSeen[key]) return;
          flatSeen[key] = true;
          flat.push(word);
        });
      });
      result.terms = flat;
      result.changed = result.terms.some(function (term) {
        return original.toLowerCase().indexOf(term.toLowerCase()) < 0;
      }) || result.terms.length !== original.split(/\s+/).length;
    }
    result.query = searchBase(result, false);
    result.display = result.groups.slice(0, 3).join(' · ');
    return result;
  }

  function searchBase(intent, fallback) {
    if (intent.advanced || intent.repoRef) return intent.query;
    var groups = intent.groups && intent.groups.length ? intent.groups : intent.terms;
    var stage = fallback === true ? 1 : (Number(fallback) || 0);
    var primary = groups.slice(0, 3).join(' ');
    if (stage >= 2) {
      // Last resort: the head noun (usually the last concept in a Chinese
      // request) alone, with READMEs contributing too.
      return groups[groups.length - 1] + ' in:name,description,readme is:public';
    }
    if (stage === 1) {
      // Nothing matched in names/descriptions: keep all concepts and widen
      // into READMEs first, instead of immediately dropping to one word.
      return primary + ' in:name,description,readme is:public';
    }
    // Names and descriptions are far less noisy than full READMEs for the
    // first pass, which is what makes "one search" feel quick. Multi-word
    // phrases (e.g. "file manager") use one slot, not two.
    return primary + ' in:name,description is:public';
  }

  function quote(value) {
    return '"' + String(value).replace(/"/g, '') + '"';
  }

  /**
   * filters: { language, stars, sort }. Returns a GitHub repository search
   * query, without sort/order/page (those are separate API parameters).
   */
  function buildSearchQuery(intent, filters, fallback) {
    filters = filters || {};
    if (intent.repoRef) return intent.query;
    var query;
    if (intent.advanced) {
      query = intent.query;
      // Advanced expressions are public-only here as well, so a pasted query
      // can never surface a private repo that DownloadManager cannot fetch.
      if (!/(^|\s)is:public(\s|$)/i.test(query)) query += ' is:public';
    } else {
      query = searchBase(intent, fallback);
    }
    if (filters.language) query += ' language:' + quote(filters.language);
    if (filters.stars && Number(filters.stars) > 0) query += ' stars:>=' + Math.floor(Number(filters.stars));
    return query;
  }

  function buildSearchParams(intent, filters, fallback, page) {
    filters = filters || {};
    var params = new URLSearchParams();
    params.set('q', buildSearchQuery(intent, filters, fallback));
    if (filters.sort === 'stars') { params.set('sort', 'stars'); params.set('order', 'desc'); }
    else if (filters.sort === 'updated') { params.set('sort', 'updated'); params.set('order', 'desc'); }
    params.set('per_page', '20');
    params.set('page', String(Math.max(1, Number(page) || 1)));
    return params.toString();
  }

  function formatCount(value) {
    var n = Number(value) || 0;
    if (n < 1000) return String(n);
    if (n < 10000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    if (n < 100000000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
  }

  function formatBytes(value) {
    var n = Number(value);
    if (!isFinite(n) || n < 0) return '';
    if (n < 1024) return n + ' B';
    var units = ['KB', 'MB', 'GB', 'TB'];
    var i = -1;
    do { n /= 1024; i += 1; } while (n >= 1024 && i < units.length - 1);
    return (n >= 10 ? n.toFixed(0) : n.toFixed(1)) + ' ' + units[i];
  }

  function timeAgo(iso, now) {
    if (!iso) return '未知时间';
    var then = new Date(iso).getTime();
    if (!isFinite(then)) return '未知时间';
    var current = now === undefined ? Date.now() : new Date(now).getTime();
    var seconds = Math.max(0, Math.floor((current - then) / 1000));
    if (seconds < 60) return '刚刚';
    var minutes = Math.floor(seconds / 60);
    if (minutes < 60) return minutes + ' 分钟前';
    var hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + ' 小时前';
    var days = Math.floor(hours / 24);
    if (days < 30) return days + ' 天前';
    var months = Math.floor(days / 30);
    if (months < 12) return months + ' 个月前';
    return Math.floor(days / 365) + ' 年前';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var IMG_PLACEHOLDER_PREFIX = '\u0000img';
  function inlineMarkdown(text) {
    var s = escapeHtml(text);
    var codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (_, code) {
      codes.push(code);
      return '\u0000code' + (codes.length - 1) + '\u0000';
    });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g, function (_, alt) {
      return '<span class="md-image">[图片' + (alt ? '：' + alt : '') + ']</span>';
    });
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, label, url) {
      return '<a href="' + url + '" data-external="1" rel="noopener noreferrer">' + label + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/\u0000code(\d+)\u0000/g, function (_, i) {
      return '<code>' + (codes[Number(i)] || '') + '</code>';
    });
    return s;
  }

  /**
   * A deliberately small Markdown renderer. Everything is escaped before any
   * formatting is applied; remote images become plain labels so a README can
   * never load third-party trackers by itself.
   */
  function renderMarkdown(markdown) {
    var source = String(markdown == null ? '' : markdown).replace(/\r\n?/g, '\n');
    var lines = source.split('\n');
    var html = [];
    var code = [];
    var inCode = false;
    var para = [];
    var list = null;

    function closeList() {
      if (list) { html.push('</' + list + '>'); list = null; }
    }
    function flushPara() {
      if (para.length) {
        html.push('<p>' + inlineMarkdown(para.join(' ')) + '</p>');
        para = [];
      }
    }
    function flushAll() { flushPara(); closeList(); }

    lines.forEach(function (line) {
      if (/^\s*```/.test(line)) {
        if (inCode) {
          html.push('<pre><code>' + escapeHtml(code.join('\n')) + '</code></pre>');
          code = [];
          inCode = false;
        } else {
          flushAll();
          inCode = true;
          code = [];
        }
        return;
      }
      if (inCode) { code.push(line); return; }
      if (!line.trim()) { flushAll(); return; }

      var heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (heading) {
        flushAll();
        var level = heading[1].length;
        html.push('<h' + level + '>' + inlineMarkdown(heading[2]) + '</h' + level + '>');
        return;
      }
      if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
        flushAll();
        html.push('<hr>');
        return;
      }
      var quote = /^\s*>\s?(.*)$/.exec(line);
      if (quote) {
        flushAll();
        html.push('<blockquote>' + inlineMarkdown(quote[1]) + '</blockquote>');
        return;
      }
      var bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
      if (bullet) {
        flushPara();
        if (list !== 'ul') { closeList(); html.push('<ul>'); list = 'ul'; }
        html.push('<li>' + inlineMarkdown(bullet[1]) + '</li>');
        return;
      }
      var ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (ordered) {
        flushPara();
        if (list !== 'ol') { closeList(); html.push('<ol>'); list = 'ol'; }
        html.push('<li>' + inlineMarkdown(ordered[1]) + '</li>');
        return;
      }
      // Markdown table separator rows carry no useful content on a phone.
      if (/^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.indexOf('-') >= 0) return;
      para.push(line.trim());
    });
    if (inCode) html.push('<pre><code>' + escapeHtml(code.join('\n')) + '</code></pre>');
    flushAll();
    return html.join('\n');
  }

  function safeFilename(name, fallback) {
    var clean = String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim()
      .replace(/^\.+/, '').replace(/[. ]+$/g, '');
    if (!clean) clean = fallback || 'download';
    if (clean.length > 120) {
      var dot = clean.lastIndexOf('.');
      if (dot > 0 && clean.length - dot <= 12) clean = clean.slice(0, 120 - (clean.length - dot)) + clean.slice(dot);
      else clean = clean.slice(0, 120);
    }
    return clean;
  }

  function repoZipInfo(repo) {
    var full = repo && repo.full_name;
    if (!full) return null;
    var branch = (repo && repo.default_branch) || 'main';
    var path = String(branch).split('/').map(encodeURIComponent).join('/');
    return {
      url: 'https://github.com/' + full + '/archive/refs/heads/' + path + '.zip',
      filename: safeFilename((repo.owner && repo.owner.login ? repo.owner.login : full.split('/')[0]) + '-' + repo.name + '-' + branch.replace(/\//g, '-') + '.zip')
    };
  }

  return {
    FILLER_PHRASES: FILLER_PHRASES,
    SYNONYMS: SYNONYMS,
    LANGUAGES: LANGUAGES,
    parseIntent: parseIntent,
    buildSearchQuery: buildSearchQuery,
    buildSearchParams: buildSearchParams,
    formatCount: formatCount,
    formatBytes: formatBytes,
    timeAgo: timeAgo,
    escapeHtml: escapeHtml,
    renderMarkdown: renderMarkdown,
    safeFilename: safeFilename,
    languageColor: languageColor,
    repoZipInfo: repoZipInfo,
    repoRefOf: repoRefOf
  };
});
