/* hithub — front-end logic. Runs inside the local WebView and talks to
 * api.github.com directly; the native side only handles downloads and intents. */
(function () {
    'use strict';

    const C = window.HithubCore;
    const NATIVE = window.HithubNative || null;
    const API_BASE = 'https://api.github.com';
    const KEYS = {
        token: 'hithub:token',
        favorites: 'hithub:favorites',
        history: 'hithub:history',
        trending: 'hithub:cache:trending',
        searchCachePrefix: 'hithub:cache:search:'
    };
    const STATUS = {
        PENDING: 1,
        RUNNING: 2,
        PAUSED: 4,
        SUCCESS: 8,
        FAILED: 16
    };
    const SORT_LABELS = { best: '综合排序', stars: '最多 Star', updated: '最近更新' };
    const SEARCH_MAX = 160;

    const ICON = {
        star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3.6 2.58 5.23 5.77.84-4.18 4.07.99 5.75L12 16.78 6.84 19.5l.99-5.75L3.65 9.67l5.77-.84L12 3.6Z"/></svg>',
        fork: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="5" r="2.2"/><circle cx="18" cy="5" r="2.2"/><circle cx="12" cy="19" r="2.2"/><path d="M6 7.2v2.3a4 4 0 0 0 4 4h4a4 4 0 0 0 4-4V7.2"/><path d="M12 13.5V16.8"/></svg>',
        download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10.5"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/></svg>',
        external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M10 6H5.5A1.5 1.5 0 0 0 4 7.5v11A1.5 1.5 0 0 0 5.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>'
    };

    const TONES = {
        violet: { bg: 'rgba(188,140,255,.12)', fg: '#d2a8ff' },
        green: { bg: 'rgba(63,185,80,.12)', fg: '#7ee787' },
        blue: { bg: 'rgba(88,166,255,.12)', fg: '#79c0ff' },
        amber: { bg: 'rgba(210,153,34,.13)', fg: '#e3b341' },
        cyan: { bg: 'rgba(57,212,177,.12)', fg: '#5ee6c6' },
        pink: { bg: 'rgba(247,129,191,.12)', fg: '#f778ba' },
        red: { bg: 'rgba(248,81,73,.12)', fg: '#ff7b72' },
        orange: { bg: 'rgba(240,136,62,.12)', fg: '#ffa657' }
    };

    const CATEGORIES = [
        {
            label: 'AI 应用', hint: '大模型 · 智能体', query: '大模型', tone: 'violet',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></svg>'
        },
        {
            label: '安卓', hint: '下载器 · 客户端', query: '安卓', tone: 'green',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/></svg>'
        },
        {
            label: '前端', hint: '组件库 · 模板 · UI', query: '前端', tone: 'blue',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/><path d="M9 9v11"/></svg>'
        },
        {
            label: '开发工具', hint: 'CLI · 自动化 · 效率', query: '工具', tone: 'cyan',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7.5 9 3.5 3-3.5 3"/><path d="M12.5 15h4"/></svg>'
        },
        {
            label: '学习资源', hint: '教程 · 书籍 · 面试', query: '教程', tone: 'amber',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.8A2.3 2.3 0 0 1 6.3 3.5H20v14.8H6.3A2.3 2.3 0 0 0 4 20.6z"/><path d="M4 20.6A2.3 2.3 0 0 0 6.3 18.3H20"/><path d="M8 7.5h8"/></svg>'
        },
        {
            label: '数据库', hint: '数据库 · 缓存 · 存储', query: '数据库', tone: 'orange',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5.5" rx="7" ry="2.8"/><path d="M5 5.5v6c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8v-6"/><path d="M5 11.5v6c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8v-6"/></svg>'
        },
        {
            label: '游戏', hint: '游戏 · 引擎 · 创意', query: '游戏', tone: 'pink',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 8h9a4.5 4.5 0 0 1 4.3 5.8l-.8 3a3 3 0 0 1-5.1 1.2l-1.1-1.4H10.2L9.1 18a3 3 0 0 1-5.1-1.2l-.8-3A4.5 4.5 0 0 1 7.5 8Z"/><path d="M8 11v3"/><path d="M6.5 12.5h3"/><circle cx="16" cy="11.5" r=".7" fill="currentColor" stroke="none"/><circle cx="18" cy="13.5" r=".7" fill="currentColor" stroke="none"/></svg>'
        },
        {
            label: '安全', hint: '安全 · 加密 · 逆向', query: '安全', tone: 'red',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2 20 6v5.4c0 4.6-3.2 7.4-8 9.4-4.8-2-8-4.8-8-9.4V6l8-2.8Z"/><path d="m8.8 12 2.2 2.2 4.3-4.5"/></svg>'
        }
    ];

    const state = {
        view: 'discover',
        mode: 'home',
        rawQuery: '',
        activeIntent: null,
        searchSeq: 0,
        loading: false,
        loadingMore: false,
        page: 1,
        total: 0,
        items: [],
        fallback: false,
        cached: false,
        rateRemaining: null,
        trendingItems: [],
        trendingSeq: 0,
        trendingLoaded: false,
        trendingLoading: false,
        favorites: [],
        activeRepo: null,
        detailSeq: 0,
        downloads: [],
        downloadsSupported: false,
        downloadPoll: null,
        sheet: null
    };

    const repoCache = new Map();
    const runtimeCache = new Map();
    let toastTimer = null;

    const $ = function (id) { return document.getElementById(id); };

    const els = {
        brand: $('brand-home'),
        openSettings: $('open-settings'),
        searchForm: $('search-form'),
        searchInput: $('search-input'),
        searchClear: $('search-clear'),
        searchSubmit: $('search-submit'),
        intentRow: $('intent-row'),
        filters: $('filters'),
        filterLanguage: $('filter-language'),
        filterStars: $('filter-stars'),
        filterSort: $('filter-sort'),
        discoverHome: $('discover-home'),
        categoryList: $('category-list'),
        trendingList: $('trending-list'),
        trendingNote: $('trending-note'),
        historySection: $('history-section'),
        historyChips: $('history-chips'),
        historyClear: $('history-clear'),
        results: $('results'),
        resultsHead: $('results-head'),
        resultList: $('result-list'),
        loadMore: $('load-more'),
        resultsFoot: $('results-foot'),
        viewDiscover: $('view-discover'),
        viewFavorites: $('view-favorites'),
        viewDownloads: $('view-downloads'),
        favoritesList: $('favorites-list'),
        favoritesEmpty: $('favorites-empty'),
        favoritesSub: $('favorites-sub'),
        downloadsList: $('downloads-list'),
        downloadsEmpty: $('downloads-empty'),
        refreshDownloads: $('refresh-downloads'),
        navFavCount: $('nav-fav-count'),
        navDlCount: $('nav-dl-count'),
        sheetLayer: $('sheet-layer'),
        detailSheet: $('detail-sheet'),
        settingsSheet: $('settings-sheet'),
        detailAvatar: $('detail-avatar'),
        detailOwner: $('detail-owner'),
        detailTitle: $('detail-title'),
        detailShare: $('detail-share'),
        detailBody: $('detail-body'),
        detailDownloadSource: $('detail-download-source'),
        detailClone: $('detail-clone'),
        detailOpenGithub: $('detail-open-github'),
        tokenInput: $('token-input'),
        tokenState: $('token-state'),
        saveToken: $('save-token'),
        clearToken: $('clear-token'),
        makeToken: $('make-token'),
        clearCache: $('clear-cache'),
        openGithub: $('open-github'),
        appVersion: $('app-version'),
        toast: $('toast')
    };

    class ApiError extends Error {
        constructor(message, options) {
            super(message || 'GitHub 请求失败');
            this.name = 'ApiError';
            options = options || {};
            this.kind = options.kind || 'http';
            this.status = options.status || 0;
            this.resetAt = options.resetAt || null;
            this.remaining = typeof options.remaining === 'number' ? options.remaining : null;
        }
    }

    // ── small storage helpers ─────────────────────────────────────────────
    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function writeJSON(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {
            // A full or disabled localStorage should never break the UI.
        }
    }

    function getToken() {
        try {
            return (localStorage.getItem(KEYS.token) || '').trim();
        } catch (e) {
            return '';
        }
    }

    function setToken(value) {
        try {
            if (value) localStorage.setItem(KEYS.token, value);
            else localStorage.removeItem(KEYS.token);
        } catch (e) {
            // ignore
        }
    }

    function readFilters() {
        return {
            language: els.filterLanguage.value || '',
            stars: els.filterStars.value || '0',
            sort: els.filterSort.value || 'best'
        };
    }

    function hashText(text) {
        let hash = 2166136261;
        for (let i = 0; i < text.length; i++) {
            hash ^= text.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }
        return (hash >>> 0).toString(36);
    }

    function cacheGet(key) {
        const entry = runtimeCache.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expires) {
            runtimeCache.delete(key);
            return null;
        }
        return entry.value;
    }

    function cacheSet(key, value, ttlMs) {
        runtimeCache.set(key, { value: value, expires: Date.now() + (ttlMs || 10 * 60 * 1000) });
    }

    function pruneStorageCaches() {
        try {
            const entries = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (!key || key.indexOf(KEYS.searchCachePrefix) !== 0) continue;
                let time = 0;
                try {
                    const value = JSON.parse(localStorage.getItem(key) || 'null');
                    time = value && value.t ? value.t : 0;
                } catch (e) {
                    time = 0;
                }
                entries.push({ key: key, time: time });
            }
            entries.sort(function (a, b) { return b.time - a.time; });
            for (let i = 8; i < entries.length; i++) localStorage.removeItem(entries[i].key);
        } catch (e) {
            // ignore
        }
    }

    function searchCacheKey(intent, filters) {
        const qs = C.buildSearchParams(intent, filters || readFilters(), false, 1);
        return KEYS.searchCachePrefix + hashText(qs);
    }

    function saveSearchCache(key, data) {
        writeJSON(key, {
            t: Date.now(),
            total: data.total,
            items: data.items,
            fallback: !!data.fallback
        });
        pruneStorageCaches();
    }

    function readSearchCache(key) {
        const data = readJSON(key, null);
        if (!data || !Array.isArray(data.items)) return null;
        if (!data.t || Date.now() - data.t > 24 * 60 * 60 * 1000) return null;
        return data;
    }

    // ── formatting helpers ────────────────────────────────────────────────
    function escape(value) { return C.escapeHtml(value); }

    function formatCount(n) { return C.formatCount(n); }

    function formatBytes(n) { return C.formatBytes(n); }

    function timeAgo(iso) { return C.timeAgo(iso); }

    function ownerOf(repo) {
        if (repo.owner) return repo.owner;
        const parts = String(repo.full_name || '').split('/');
        return { login: parts[0] || '', avatar_url: '' };
    }

    function nameOf(repo) {
        if (repo.name) return repo.name;
        const parts = String(repo.full_name || '').split('/');
        return parts[1] || '';
    }

    function slimRepo(repo) {
        if (!repo || !repo.full_name) return null;
        const owner = ownerOf(repo);
        const license = repo.license && repo.license.spdx_id ? { spdx_id: repo.license.spdx_id } : null;
        return {
            id: repo.id || repo.full_name,
            full_name: repo.full_name,
            name: nameOf(repo),
            owner: { login: owner.login || '', avatar_url: owner.avatar_url || '' },
            description: repo.description || '',
            html_url: repo.html_url || ('https://github.com/' + repo.full_name),
            stargazers_count: Number(repo.stargazers_count) || 0,
            forks_count: Number(repo.forks_count) || 0,
            open_issues_count: Number(repo.open_issues_count) || 0,
            language: repo.language || '',
            topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 12) : [],
            default_branch: repo.default_branch || '',
            pushed_at: repo.pushed_at || repo.updated_at || '',
            updated_at: repo.updated_at || repo.pushed_at || '',
            archived: !!repo.archived,
            homepage: repo.homepage || '',
            clone_url: repo.clone_url || ('https://github.com/' + repo.full_name + '.git'),
            license: license
        };
    }

    function cacheRepo(repo) {
        const slim = slimRepo(repo);
        if (slim) repoCache.set(slim.full_name, slim);
        return slim;
    }

    function findRepo(fullName) {
        if (!fullName) return null;
        return repoCache.get(fullName) || null;
    }

    /**
     * Monogram avatars keep cards fast and private: no third-party image
     * requests, and a card never depends on an avatar host being reachable.
     */
    function avatarStyle(login) {
        const hue = parseInt(hashText(String(login || '?').toLowerCase()), 36) % 360;
        return 'background:hsl(' + hue + ' 38% 24%);color:hsl(' + hue + ' 68% 78%)';
    }

    function avatarHtml(repo, extraClass) {
        const owner = ownerOf(repo);
        const letter = (owner.login || '?').charAt(0).toUpperCase();
        return '<span class="avatar avatar-fallback ' + (extraClass || '') + '" style="' +
            avatarStyle(owner.login) + '" aria-hidden="true">' + escape(letter) + '</span>';
    }

    function statHtml(icon, text) {
        return '<span class="stat">' + icon + '<span>' + escape(text) + '</span></span>';
    }

    // ── toast & view helpers ──────────────────────────────────────────────
    function showToast(message, ms) {
        if (!message) return;
        window.clearTimeout(toastTimer);
        els.toast.textContent = String(message);
        els.toast.classList.add('is-show');
        toastTimer = window.setTimeout(function () {
            els.toast.classList.remove('is-show');
        }, ms || 2300);
    }

    function updateClearButton() {
        els.searchClear.hidden = !els.searchInput.value;
    }

    function setActiveNav(tab) {
        const buttons = document.querySelectorAll('.nav-btn[data-tab]');
        buttons.forEach(function (button) {
            button.classList.toggle('is-active', button.getAttribute('data-tab') === tab);
        });
    }

    function setView(view) {
        if (view !== 'discover' && view !== 'favorites' && view !== 'downloads') view = 'discover';
        state.view = view;
        els.viewDiscover.hidden = view !== 'discover';
        els.viewFavorites.hidden = view !== 'favorites';
        els.viewDownloads.hidden = view !== 'downloads';
        setActiveNav(view);
        if (view === 'favorites') renderFavorites();
        if (view === 'downloads') {
            refreshDownloads();
        }
        window.scrollTo(0, 0);
    }

    function updateNavCounts() {
        const favCount = state.favorites.length;
        els.navFavCount.hidden = favCount === 0;
        els.navFavCount.textContent = favCount > 99 ? '99+' : String(favCount);
        const active = state.downloads.filter(function (item) {
            return isDownloadActive(Number(item.status));
        }).length;
        els.navDlCount.hidden = active === 0;
        els.navDlCount.textContent = active > 9 ? '9+' : String(active);
    }

    // ── favorites ─────────────────────────────────────────────────────────
    function loadFavorites() {
        const saved = readJSON(KEYS.favorites, []);
        const raw = Array.isArray(saved) ? saved.filter(function (repo) {
            return repo && typeof repo.full_name === 'string';
        }) : [];
        const seen = new Set();
        const list = [];
        raw.forEach(function (repo) {
            if (seen.has(repo.full_name)) return;
            seen.add(repo.full_name);
            list.push(repo);
        });
        state.favorites = list;
        list.forEach(cacheRepo);
    }

    function persistFavorites() {
        writeJSON(KEYS.favorites, state.favorites);
        updateNavCounts();
    }

    function favoriteOf(fullName) {
        return state.favorites.some(function (repo) { return repo.full_name === fullName; });
    }

    function syncFavoriteButtons(fullName) {
        const on = favoriteOf(fullName);
        document.querySelectorAll('[data-action="toggle-favorite"]').forEach(function (button) {
            if (button.getAttribute('data-full') !== fullName) return;
            button.classList.toggle('is-on', on);
            button.textContent = on ? '★' : '☆';
            button.setAttribute('aria-label', on ? '取消收藏' : '收藏');
            button.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }

    function toggleFavorite(fullName) {
        const repo = findRepo(fullName);
        if (!repo) return;
        const wasOn = favoriteOf(fullName);
        if (wasOn) {
            state.favorites = state.favorites.filter(function (each) { return each.full_name !== fullName; });
        } else {
            state.favorites.unshift(slimRepo(repo));
        }
        persistFavorites();
        syncFavoriteButtons(fullName);
        if (state.view === 'favorites') renderFavorites();
        showToast(wasOn ? '已取消收藏' : '已收藏');
    }

    function renderFavorites() {
        const list = state.favorites;
        els.favoritesSub.textContent = list.length ?
            ('共 ' + list.length + ' 个项目，按收藏时间排列。') :
            '收藏的项目会留在这台设备上。';
        els.favoritesEmpty.hidden = list.length > 0;
        els.favoritesList.hidden = list.length === 0;
        els.favoritesList.innerHTML = list.map(renderRepoCard).join('');
        updateNavCounts();
    }

    function renderRepoCard(repo) {
        const slim = cacheRepo(repo);
        if (!slim) return '';
        const owner = ownerOf(slim);
        const fav = favoriteOf(slim.full_name);
        const description = slim.description ?
            '<p class="repo-desc">' + escape(slim.description) + '</p>' :
            '<p class="repo-desc is-empty">暂无描述</p>';
        const topics = (slim.topics || []).slice(0, 4).map(function (topic) {
            return '<button class="topic-pill" type="button" data-action="search-topic" data-topic="' +
                escape(topic) + '" aria-label="搜索话题 ' + escape(topic) + '">#' + escape(topic) + '</button>';
        }).join('');
        const lang = slim.language ?
            ('<span class="stat lang-stat"><span class="lang-dot" style="background:' +
                C.languageColor(slim.language) + '"></span>' + escape(slim.language) + '</span>') : '';
        const updatedIso = slim.pushed_at || slim.updated_at;
        const archived = slim.archived ? ' · 已归档' : '';
        return '' +
            '<article class="repo-card" data-repo="' + escape(slim.full_name) + '">' +
                '<div class="repo-header">' +
                    avatarHtml(slim) +
                    '<div class="repo-title-wrap">' +
                        '<button class="repo-name" type="button" data-action="detail" data-full="' +
                            escape(slim.full_name) + '" aria-label="查看 ' + escape(slim.full_name) + ' 详情">' +
                            escape(owner.login || '') + ' / <b>' + escape(nameOf(slim)) + '</b>' +
                        '</button>' +
                        '<div class="repo-update">更新于 ' + escape(timeAgo(updatedIso)) + archived + '</div>' +
                    '</div>' +
                    '<button class="fav-btn' + (fav ? ' is-on' : '') + '" type="button" data-action="toggle-favorite" data-full="' +
                        escape(slim.full_name) + '" aria-label="' + (fav ? '取消收藏' : '收藏') + '" aria-pressed="' +
                        (fav ? 'true' : 'false') + '">' + (fav ? '★' : '☆') + '</button>' +
                '</div>' +
                description +
                (topics ? '<div class="repo-topics">' + topics + '</div>' : '') +
                '<div class="repo-footer">' +
                    '<div class="repo-stats">' +
                        statHtml(ICON.star, formatCount(slim.stargazers_count)) +
                        statHtml(ICON.fork, formatCount(slim.forks_count)) +
                        lang +
                    '</div>' +
                    '<div class="repo-actions">' +
                        '<button class="btn-small btn-small-primary" type="button" data-action="download-source" data-full="' +
                            escape(slim.full_name) + '">' + ICON.download + '下载 ZIP</button>' +
                        '<button class="btn-small btn-small-ghost" type="button" data-action="detail" data-full="' +
                            escape(slim.full_name) + '">详情</button>' +
                    '</div>' +
                '</div>' +
            '</article>';
    }

    // ── charts of loading / empty / error blocks ──────────────────────────
    function skeletonCards(count) {
        let html = '';
        for (let i = 0; i < count; i++) {
            html += '<article class="repo-card" aria-hidden="true">' +
                '<div class="sk-row"><div class="sk sk-avatar"></div><div style="flex:1;min-width:0">' +
                '<div class="sk sk-title"></div><div class="sk sk-sub"></div></div></div>' +
                '<div class="sk sk-desc"></div><div class="sk sk-desc short"></div>' +
                '<div class="sk-foot"><div class="sk sk-pill"></div><div class="sk sk-pill" style="width:64px"></div></div>' +
                '</article>';
        }
        return html;
    }

    function stateCard(icon, title, message, actionsHtml) {
        return '<div class="state-card">' +
            '<div class="state-icon" aria-hidden="true">' + escape(icon || '!') + '</div>' +
            '<h3>' + escape(title) + '</h3>' +
            '<p>' + escape(message) + '</p>' +
            (actionsHtml ? '<div class="state-actions">' + actionsHtml + '</div>' : '') +
            '</div>';
    }

    function inlineError(message, retryAction, retryLabel) {
        return '<div class="inline-error">' + escape(message) +
            ' <button type="button" data-action="' + escape(retryAction || 'retry-readme') + '">' +
            escape(retryLabel || '重试') + '</button></div>';
    }

    // ── categories & history ──────────────────────────────────────────────
    function renderCategories() {
        els.categoryList.innerHTML = CATEGORIES.map(function (category) {
            const tone = TONES[category.tone] || TONES.blue;
            return '<button class="category-card" type="button" data-action="search-category" data-query="' +
                escape(category.query) + '">' +
                '<span class="category-icon" style="background:' + tone.bg + ';color:' + tone.fg + '">' + category.icon + '</span>' +
                '<span class="category-text"><b>' + escape(category.label) + '</b><span>' + escape(category.hint) + '</span></span>' +
                '</button>';
        }).join('');
    }

    function readHistory() {
        const saved = readJSON(KEYS.history, []);
        return Array.isArray(saved) ? saved.filter(function (item) {
            return typeof item === 'string' && item.trim();
        }).slice(0, 8) : [];
    }

    function saveHistory(text) {
        const clean = String(text || '').trim();
        if (!clean) return;
        const list = readHistory().filter(function (item) {
            return item.toLowerCase() !== clean.toLowerCase();
        });
        list.unshift(clean);
        writeJSON(KEYS.history, list.slice(0, 8));
        renderHistory();
    }

    function renderHistory() {
        const list = readHistory();
        els.historySection.hidden = list.length === 0;
        els.historyChips.innerHTML = list.map(function (item) {
            return '<button class="chip" type="button" data-action="history-search" data-query="' +
                escape(item) + '">' + escape(item) + '</button>';
        }).join('');
    }

    function clearHistory() {
        const list = readHistory();
        if (!list.length) return;
        if (!window.confirm('清空最近搜索记录？')) return;
        writeJSON(KEYS.history, []);
        renderHistory();
        showToast('已清空搜索记录');
    }

    // ── network ───────────────────────────────────────────────────────────
    // A timeout must cover both the response headers and the body. Older
    // WebViews have fetch but no AbortController, so Promise.race is the
    // portable backstop; AbortController is used as an extra cleanup when present.
    function timeoutPromise(promise, timeoutMs) {
        return new Promise(function (resolve, reject) {
            const timer = window.setTimeout(function () {
                reject(new ApiError('请求超时', { kind: 'timeout' }));
            }, timeoutMs || 20000);
            Promise.resolve(promise).then(function (value) {
                window.clearTimeout(timer);
                resolve(value);
            }, function (error) {
                window.clearTimeout(timer);
                reject(error);
            });
        });
    }

    function bodyWithTimeout(promise, timeoutMs) {
        return timeoutPromise(promise, timeoutMs).catch(function (error) {
            if (error instanceof ApiError) throw error;
            throw new ApiError('读取响应失败', { kind: 'network' });
        });
    }

    async function fetchWithTimeout(url, options, timeoutMs) {
        options = options || {};
        const ms = timeoutMs || 20000;
        let controller = null;
        if (typeof AbortController !== 'undefined') controller = new AbortController();
        const request = Object.assign({}, options);
        if (controller) request.signal = controller.signal;
        const abortTimer = window.setTimeout(function () {
            if (controller) controller.abort();
        }, ms);
        try {
            return await timeoutPromise(fetch(url, request), ms);
        } catch (error) {
            if (error instanceof ApiError) throw error;
            if (error && error.name === 'AbortError') {
                throw new ApiError('请求超时', { kind: 'timeout' });
            }
            throw new ApiError('网络连接失败', { kind: 'network' });
        } finally {
            window.clearTimeout(abortTimer);
        }
    }

    async function githubFetch(path, options) {
        options = options || {};
        const headers = {
            'Accept': options.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28'
        };
        const token = getToken();
        if (token) headers.Authorization = 'Bearer ' + token;

        let response;
        try {
            response = await fetchWithTimeout(API_BASE + path, {
                method: 'GET',
                headers: headers,
                cache: 'no-store'
            }, options.timeout || 25000);
        } catch (error) {
            if (error instanceof ApiError) throw error;
            throw new ApiError('网络连接失败', { kind: 'network' });
        }

        const remainingHeader = response.headers.get('x-ratelimit-remaining');
        const rateRemaining = remainingHeader !== null && remainingHeader !== '' ? Number(remainingHeader) : null;

        const bodyTimeout = options.timeout || 25000;
        if (!response.ok) {
            let payload = null;
            try { payload = await bodyWithTimeout(response.json(), 10000); } catch (error) { payload = null; }
            const message = payload && payload.message ? String(payload.message) : '';
            const resetHeader = response.headers.get('x-ratelimit-reset');
            const resetAt = resetHeader ? Number(resetHeader) * 1000 : null;
            let kind = 'http';
            if (response.status === 401) kind = 'auth';
            else if (response.status === 404) kind = 'notfound';
            else if (response.status === 422) kind = 'invalid';
            else if (response.status === 403 || response.status === 429) {
                if (rateRemaining === 0 || /rate limit|abuse detection|secondary rate/i.test(message)) kind = 'rate';
                else kind = 'forbidden';
            }
            throw new ApiError(message || ('GitHub 返回 ' + response.status), {
                kind: kind,
                status: response.status,
                resetAt: resetAt,
                remaining: rateRemaining
            });
        }

        let data;
        if (options.raw) {
            data = await bodyWithTimeout(response.text(), bodyTimeout);
        } else {
            data = await bodyWithTimeout(response.json(), bodyTimeout);
        }
        if (options.withHeaders) {
            return { data: data, rateRemaining: rateRemaining };
        }
        return data;
    }

    async function fetchSearchPage(intent, filters, fallback, page) {
        const qs = C.buildSearchParams(intent, filters, fallback, page);
        const response = await githubFetch('/search/repositories?' + qs, { withHeaders: true });
        const data = response.data || {};
        if (!Array.isArray(data.items)) {
            throw new ApiError('GitHub 返回了无法识别的结果', { kind: 'http' });
        }
        return {
            items: data.items,
            total: Number(data.total_count) || 0,
            fallback: fallback,
            page: page,
            rateRemaining: response.rateRemaining
        };
    }

    function describeError(error) {
        const kind = error && error.kind ? error.kind : 'http';
        if (kind === 'rate') {
            let when = '过一会';
            if (error.resetAt) {
                const minutes = Math.max(1, Math.ceil((error.resetAt - Date.now()) / 60000));
                when = '大约 ' + minutes + ' 分钟后';
            }
            return {
                title: 'GitHub 的搜索额度用完了',
                message: when + '恢复。填一个 GitHub Token，可以把搜索额度从每分钟 10 次提高到 30 次。',
                token: true,
                retry: true
            };
        }
        if (kind === 'auth') {
            return {
                title: 'Token 无效或过期了',
                message: '去设置里更新 GitHub Token，或者清除 Token 继续匿名使用。',
                token: true,
                retry: false
            };
        }
        if (kind === 'network') {
            return { title: '连不上 GitHub', message: '检查一下手机网络，然后重试。', token: false, retry: true };
        }
        if (kind === 'timeout') {
            return { title: 'GitHub 响应有点慢', message: '请求超时了，稍后再试一次。', token: false, retry: true };
        }
        if (kind === 'invalid') {
            return { title: '搜索表达式有问题', message: 'GitHub 没看懂这次搜索。换个说法，或去掉多余的筛选条件再试。', token: false, retry: true };
        }
        if (kind === 'notfound') {
            return { title: '没有找到这个项目', message: '仓库可能已删除、改名，或它是私有仓库。', token: false, retry: true };
        }
        if (kind === 'forbidden') {
            return {
                title: 'GitHub 拒绝了这次请求',
                message: error.message || '可能是访问过于频繁，稍后重试；也可能是 Token 权限不足。',
                token: true,
                retry: true
            };
        }
        return {
            title: '出了点问题',
            message: error && error.message ? error.message : '稍后再试一次。',
            token: false,
            retry: true
        };
    }

    function errorForInline(error) {
        if (error && error.kind === 'rate') {
            return '接口被限流了，稍后重试；填入 GitHub Token 可以提升额度。';
        }
        if (error && error.kind === 'auth') return 'Token 无效或过期了，请到设置里更新。';
        if (error && (error.kind === 'network' || error.kind === 'timeout')) return '网络不通，读取失败。';
        return error && error.message ? error.message : '读取失败。';
    }

    // ── search ────────────────────────────────────────────────────────────
    function renderIntentRow(intent) {
        if (!intent) {
            els.intentRow.hidden = true;
            els.intentRow.innerHTML = '';
            return;
        }
        if (intent.advanced) {
            els.intentRow.hidden = false;
            els.intentRow.innerHTML = '<span class="intent-label">已按高级表达式搜索</span>' +
                '<span class="intent-pill blue">' + escape(intent.original) + '</span>';
            return;
        }
        if (intent.repoRef) {
            els.intentRow.hidden = false;
            els.intentRow.innerHTML = '<span class="intent-label">直接定位仓库</span>' +
                '<span class="intent-pill">' + escape(intent.display) + '</span>';
            return;
        }
        const looksChinese = /[\u4e00-\u9fff]/.test(intent.original || '');
        if (!intent.changed && !looksChinese) {
            els.intentRow.hidden = true;
            els.intentRow.innerHTML = '';
            return;
        }
        els.intentRow.hidden = false;
        els.intentRow.innerHTML = '<span class="intent-label">理解成</span>' +
            '<span class="intent-pill">' + escape(intent.display || intent.original) + '</span>' +
            '<span class="intent-label">按这些关键词找</span>';
    }

    function renderResultsHead() {
        const filters = readFilters();
        let left;
        if (state.loading) {
            left = '正在搜索…';
        } else {
            left = '找到 <b>' + escape(formatCount(state.total)) + '</b> 个项目';
        }
        const chips = [];
        if (state.fallback) chips.push('<span class="notice-chip">已放宽关键词</span>');
        if (state.cached) chips.push('<span class="notice-chip">上次结果</span>');
        if (state.rateRemaining !== null && state.rateRemaining <= 3) {
            chips.push('<span class="notice-chip">剩余搜索额度 ' + escape(String(state.rateRemaining)) + '</span>');
        }
        els.resultsHead.innerHTML =
            '<span class="results-count">' + left + '</span>' +
            '<span class="results-meta">' + chips.join('') +
            '<span>' + escape(SORT_LABELS[filters.sort] || SORT_LABELS.best) + '</span></span>';
    }

    function renderResultsLoading() {
        renderResultsHead();
        els.resultList.innerHTML = skeletonCards(4);
        els.loadMore.hidden = true;
        els.resultsFoot.textContent = '';
    }

    function updateLoadMoreVisibility() {
        const limit = Math.min(state.total, 1000);
        const canLoad = state.items.length > 0 && state.items.length < limit && !state.loading && !state.loadingMore;
        els.loadMore.hidden = !canLoad;
        if (state.items.length > 0 && state.items.length >= limit) {
            els.resultsFoot.textContent = '已显示 ' + state.items.length + ' 个结果' +
                (state.total > 1000 ? '（GitHub 搜索最多返回前 1000 个）' : '') + '。';
        } else if (state.items.length > 0 && state.items.length >= state.total) {
            els.resultsFoot.textContent = '已经到底了。';
        } else {
            els.resultsFoot.textContent = '';
        }
    }

    function renderSearchSuccess() {
        renderResultsHead();
        if (state.items.length === 0) {
            const resetButton = hasActiveFilters() ?
                '<button class="btn-secondary" type="button" data-action="reset-filters">清除筛选</button>' : '';
            els.resultList.innerHTML = stateCard('⌕', '没有找到匹配的项目',
                '换一个更短的关键词，或者放宽语言和 Star 筛选试试。', 
                '<button class="btn-secondary" type="button" data-action="focus-search">换个说法</button>' + resetButton);
            els.loadMore.hidden = true;
            els.resultsFoot.textContent = '';
            return;
        }
        state.items.forEach(cacheRepo);
        els.resultList.innerHTML = state.items.map(renderRepoCard).join('');
        updateLoadMoreVisibility();
    }

    function renderSearchError(error) {
        const info = describeError(error);
        state.items = [];
        state.total = 0;
        renderResultsHead();
        let actions = '';
        if (info.retry) {
            actions += '<button class="btn-secondary" type="button" data-action="retry-search">重试</button>';
        }
        if (info.token) {
            actions += '<button class="btn-primary btn-compact btn-inline-compact" type="button" data-action="open-settings">填入 Token</button>';
        }
        els.resultList.innerHTML = stateCard('!', info.title, info.message, actions);
        els.loadMore.hidden = true;
        els.resultsFoot.textContent = '';
    }

    function hasActiveFilters() {
        const filters = readFilters();
        return !!(filters.language || Number(filters.stars) > 0 || (filters.sort && filters.sort !== 'best'));
    }

    async function doSearch(rawText, options) {
        options = options || {};
        const text = String(rawText || '').trim();
        if (!text) {
            showToast('先说说想找什么项目');
            els.searchInput.focus();
            return;
        }
        if (text.length > SEARCH_MAX) {
            showToast('搜索词请控制在 ' + SEARCH_MAX + ' 个字符以内');
            return;
        }

        const intent = C.parseIntent(text);
        const filters = readFilters();
        const seq = ++state.searchSeq;
        state.mode = 'search';
        state.rawQuery = text;
        state.activeIntent = intent;
        state.items = [];
        state.total = 0;
        state.page = 1;
        state.fallback = false;
        state.cached = false;
        state.rateRemaining = null;
        state.loading = true;
        state.loadingMore = false;
        // A load-more request from the previous query may still be in flight;
        // make sure the button is usable for this new result set.
        els.loadMore.disabled = false;
        els.loadMore.textContent = '加载更多';

        if (els.searchInput.value !== text) els.searchInput.value = text;
        updateClearButton();
        els.viewDiscover.classList.add('is-searching');
        els.discoverHome.hidden = true;
        els.results.hidden = false;
        els.filters.hidden = false;
        renderIntentRow(intent);
        renderResultsLoading();
        if (!options.fromFilters) els.searchInput.blur();

        saveHistory(text);
        const cacheKey = searchCacheKey(intent, filters);

        try {
            let result = await fetchSearchPage(intent, filters, 0, 1);
            let fallbackStage = 0;
            if (result.total === 0 && !intent.advanced && !intent.repoRef && intent.groups.length > 0) {
                // First widen into READMEs with every concept, then fall back
                // to the head noun alone. Each step is only taken when the
                // previous query truly returned nothing.
                fallbackStage = 1;
                result = await fetchSearchPage(intent, filters, 1, 1);
                if (result.total === 0 && intent.groups.length > 1) {
                    fallbackStage = 2;
                    result = await fetchSearchPage(intent, filters, 2, 1);
                }
            }
            if (seq !== state.searchSeq) return;

            state.loading = false;
            state.items = result.items;
            state.total = result.total;
            state.fallback = fallbackStage;
            state.rateRemaining = result.rateRemaining;
            saveSearchCache(cacheKey, {
                total: state.total,
                items: state.items.map(slimRepo).filter(Boolean),
                fallback: state.fallback
            });
            renderSearchSuccess();
        } catch (error) {
            if (seq !== state.searchSeq) return;
            state.loading = false;
            const cached = readSearchCache(cacheKey);
            if (cached) {
                state.items = cached.items.map(cacheRepo).filter(Boolean);
                state.total = Number(cached.total) || state.items.length;
                state.fallback = Number(cached.fallback) || 0;
                state.cached = true;
                renderSearchSuccess();
                showToast('GitHub 暂时不可用，显示上次的结果');
            } else {
                renderSearchError(error);
            }
        }
    }

    async function loadMoreResults() {
        if (state.loading || state.loadingMore || state.mode !== 'search' || !state.rawQuery) return;
        const limit = Math.min(state.total, 1000);
        if (state.items.length >= limit) return;
        const nextPage = state.page + 1;
        const seq = state.searchSeq;
        state.loadingMore = true;
        updateLoadMoreVisibility();
        els.loadMore.disabled = true;
        els.loadMore.textContent = '加载中…';
        try {
            const result = await fetchSearchPage(state.activeIntent, readFilters(), state.fallback, nextPage);
            if (seq !== state.searchSeq) return;
            state.loadingMore = false;
            els.loadMore.disabled = false;
            els.loadMore.textContent = '加载更多';
            state.page = nextPage;
            if (result.total) state.total = result.total;
            state.rateRemaining = result.rateRemaining;
            const seen = new Set(state.items.map(function (repo) { return repo.full_name; }));
            let appended = 0;
            let html = '';
            result.items.forEach(function (repo) {
                if (!repo || !repo.full_name || seen.has(repo.full_name)) return;
                seen.add(repo.full_name);
                cacheRepo(repo);
                state.items.push(slimRepo(repo));
                html += renderRepoCard(repo);
                appended += 1;
            });
            if (appended > 0) els.resultList.insertAdjacentHTML('beforeend', html);
            renderResultsHead();
            updateLoadMoreVisibility();
            if (result.items.length === 0) {
                els.loadMore.hidden = true;
            }
        } catch (error) {
            if (seq !== state.searchSeq) return;
            state.loadingMore = false;
            els.loadMore.disabled = false;
            els.loadMore.textContent = '加载更多';
            updateLoadMoreVisibility();
            showToast('加载更多失败：' + errorForInline(error));
        }
    }

    function showHome() {
        state.searchSeq += 1;
        state.mode = 'home';
        state.loading = false;
        state.loadingMore = false;
        state.rawQuery = '';
        state.activeIntent = null;
        state.items = [];
        state.total = 0;
        state.fallback = false;
        state.cached = false;
        state.rateRemaining = null;
        els.searchInput.value = '';
        updateClearButton();
        els.filterLanguage.value = '';
        els.filterStars.value = '0';
        els.filterSort.value = 'best';
        els.viewDiscover.classList.remove('is-searching');
        els.discoverHome.hidden = false;
        els.results.hidden = true;
        els.filters.hidden = true;
        els.intentRow.hidden = true;
        els.intentRow.innerHTML = '';
        els.resultsHead.innerHTML = '';
        els.resultList.innerHTML = '';
        els.resultsFoot.textContent = '';
        els.loadMore.hidden = true;
        els.loadMore.disabled = false;
        els.loadMore.textContent = '加载更多';
        renderHistory();
    }

    function focusSearch() {
        els.searchInput.focus();
        if (els.searchInput.scrollIntoView) {
            els.searchInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
    }

    function resetFiltersAndSearch() {
        els.filterLanguage.value = '';
        els.filterStars.value = '0';
        els.filterSort.value = 'best';
        if (state.mode === 'search' && state.rawQuery) doSearch(state.rawQuery, { fromFilters: true });
    }

    // ── trending ──────────────────────────────────────────────────────────
    async function loadTrending(force) {
        if (state.trendingLoading) return;
        const cached = readJSON(KEYS.trending, null);
        const fresh = cached && Array.isArray(cached.items) && cached.t &&
            Date.now() - cached.t < 30 * 60 * 1000;
        if (!force && fresh) {
            state.trendingItems = cached.items.map(cacheRepo).filter(Boolean);
            state.trendingLoaded = true;
            renderTrending(cached.total, false);
            return;
        }

        state.trendingLoading = true;
        state.trendingLoaded = false;
        const seq = ++state.trendingSeq;
        els.trendingNote.textContent = '正在加载…';
        els.trendingList.innerHTML = skeletonCards(3);

        try {
            const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            const params = new URLSearchParams();
            params.set('q', 'created:>' + since + ' stars:>20 is:public');
            params.set('sort', 'stars');
            params.set('order', 'desc');
            params.set('per_page', '8');
            params.set('page', '1');
            const response = await githubFetch('/search/repositories?' + params.toString(), { withHeaders: true });
            if (seq !== state.trendingSeq) return;
            const data = response.data || {};
            const items = (Array.isArray(data.items) ? data.items : []).slice(0, 8).map(slimRepo).filter(Boolean);
            const total = Number(data.total_count) || items.length;
            state.trendingLoading = false;
            state.trendingLoaded = true;
            state.trendingItems = items.map(cacheRepo).filter(Boolean);
            writeJSON(KEYS.trending, { t: Date.now(), total: total, items: state.trendingItems });
            renderTrending(total, false);
        } catch (error) {
            if (seq !== state.trendingSeq) return;
            state.trendingLoading = false;
            if (cached && Array.isArray(cached.items) && cached.t &&
                Date.now() - cached.t < 7 * 24 * 60 * 60 * 1000) {
                state.trendingItems = cached.items.map(cacheRepo).filter(Boolean);
                state.trendingLoaded = true;
                renderTrending(cached.total || state.trendingItems.length, true);
                return;
            }
            renderTrendingError(error);
        }
    }

    function renderTrending(total, fromCache) {
        const items = state.trendingItems;
        if (fromCache) {
            els.trendingNote.textContent = '离线缓存';
        } else {
            els.trendingNote.textContent = '近 30 天 · ' + formatCount(total) + ' 个项目';
        }
        if (!items.length) {
            els.trendingList.innerHTML = stateCard('✦', '最近没有拉到热门项目', '可以直接在上面的搜索框找你想用的项目。', '');
            return;
        }
        els.trendingList.innerHTML = items.map(renderRepoCard).join('');
    }

    function renderTrendingError(error) {
        els.trendingNote.textContent = '加载失败';
        const info = describeError(error);
        let message = info.message;
        if (info.token) message = '去设置里填入 GitHub Token 可以提升额度，也可以直接搜索。';
        els.trendingList.innerHTML = stateCard('!', '暂时没拉到热门项目', message,
            '<button class="btn-secondary" type="button" data-action="retry-trending">再试一次</button>');
    }

    // ── downloads ─────────────────────────────────────────────────────────
    function isDownloadActive(status) {
        return status === STATUS.PENDING || status === STATUS.RUNNING || status === STATUS.PAUSED;
    }

    function downloadStatusInfo(status) {
        switch (status) {
            case STATUS.PENDING: return { label: '准备中', className: 'status-pending' };
            case STATUS.RUNNING: return { label: '下载中', className: 'status-running' };
            case STATUS.PAUSED: return { label: '已暂停', className: 'status-pending' };
            case STATUS.SUCCESS: return { label: '已完成', className: 'status-success' };
            case STATUS.FAILED: return { label: '失败', className: 'status-failed' };
            default: return { label: '处理中', className: 'status-pending' };
        }
    }

    function downloadFailReason(reason) {
        const code = Number(reason);
        if (code === 1001) return '文件写入失败';
        if (code === 1002) return '服务器返回了无法处理的响应';
        if (code === 1004) return '下载过程中网络出错';
        if (code === 1005) return '重定向次数过多';
        if (code === 1006) return '手机存储空间不足';
        if (code === 1007) return '同名文件已经存在';
        if (code === 1008) return '系统限制了这次下载';
        return '下载失败';
    }

    function ensureDownloadPolling() {
        const active = state.downloads.some(function (item) {
            return isDownloadActive(Number(item.status));
        });
        if (active && !state.downloadPoll) {
            state.downloadPoll = window.setInterval(function () {
                if (document.visibilityState !== 'hidden') refreshDownloads();
            }, 1600);
        } else if (!active && state.downloadPoll) {
            window.clearInterval(state.downloadPoll);
            state.downloadPoll = null;
        }
    }

    function refreshDownloads() {
        if (!NATIVE || typeof NATIVE.getDownloads !== 'function') {
            state.downloads = [];
            state.downloadsSupported = false;
            state.downloads = [];
            if (state.view === 'downloads') renderDownloads();
            updateNavCounts();
            ensureDownloadPolling();
            return;
        }
        let rows = [];
        try {
            rows = JSON.parse(NATIVE.getDownloads() || '[]');
        } catch (e) {
            rows = [];
        }
        if (!Array.isArray(rows)) rows = [];
        state.downloads = rows.filter(function (item) {
            return item && typeof item === 'object';
        });
        state.downloadsSupported = true;
        if (state.view === 'downloads') renderDownloads();
        updateNavCounts();
        ensureDownloadPolling();
    }

    function renderDownloads() {
        const items = state.downloads;
        els.downloadsEmpty.hidden = items.length > 0;
        els.downloadsList.hidden = items.length === 0;
        if (!items.length) {
            els.downloadsList.innerHTML = '';
            return;
        }
        els.downloadsList.innerHTML = items.map(function (item) {
            const status = Number(item.status);
            const info = downloadStatusInfo(status);
            const title = item.title || '未命名文件';
            const bytes = Number(item.bytes) || 0;
            const total = Number(item.total) || -1;
            let icon = '↓';
            if (status === STATUS.SUCCESS) icon = '✓';
            else if (status === STATUS.FAILED) icon = '!';
            let iconClass = '';
            if (status === STATUS.SUCCESS) iconClass = ' success';
            else if (status === STATUS.FAILED) iconClass = ' failed';

            let detail;
            if (status === STATUS.FAILED) {
                detail = downloadFailReason(item.reason);
            } else if (status === STATUS.PENDING) {
                detail = '等待系统开始下载…';
            } else if (status === STATUS.PAUSED) {
                detail = '下载已暂停';
            } else if (status === STATUS.SUCCESS) {
                detail = (total > 0 ? formatBytes(total) : (bytes > 0 ? formatBytes(bytes) : '下载完成'));
            } else if (total > 0) {
                const percent = Math.max(0, Math.min(99, Math.round(bytes / total * 100)));
                detail = formatBytes(bytes) + ' / ' + formatBytes(total) + ' · ' + percent + '%';
            } else {
                detail = '已下载 ' + (bytes > 0 ? formatBytes(bytes) : '0 B');
            }

            let progress = '';
            if (status !== STATUS.FAILED) {
                if (status === STATUS.SUCCESS) {
                    progress = '<div class="progress-track"><div class="progress-bar" style="width:100%"></div></div>';
                } else if (status === STATUS.RUNNING && total <= 0) {
                    progress = '<div class="progress-track"><div class="progress-bar indeterminate"></div></div>';
                } else if (total > 0) {
                    const width = Math.max(0, Math.min(100, Math.round(bytes / total * 1000) / 10));
                    progress = '<div class="progress-track"><div class="progress-bar" style="width:' + width + '%"></div></div>';
                }
            }

            const openButton = status === STATUS.SUCCESS ?
                '<button class="download-open" type="button" data-action="open-download" data-id="' +
                escape(String(item.id)) + '">打开文件</button>' : '';
            return '<article class="download-card">' +
                '<div class="download-head">' +
                    '<div class="download-icon' + iconClass + '" aria-hidden="true">' + icon + '</div>' +
                    '<div class="download-info">' +
                        '<div class="download-title">' + escape(title) + '</div>' +
                        '<div class="download-sub">' + escape(detail) + '</div>' +
                    '</div>' +
                    '<span class="download-status ' + info.className + '">' + escape(info.label) + '</span>' +
                '</div>' +
                progress +
                '<div class="download-foot"><span>Download/hithub</span>' + openButton + '</div>' +
                '</article>';
        }).join('');
    }

    function startDownload(url, filename) {
        if (!url) return false;
        if (NATIVE && typeof NATIVE.startDownload === 'function') {
            let result;
            try {
                result = JSON.parse(NATIVE.startDownload(String(url), String(filename || 'github-download')) || '{}');
            } catch (e) {
                result = null;
            }
            if (result && result.ok) {
                showToast('已开始下载，完成后在「下载」里打开');
                refreshDownloads();
                return true;
            }
            if (result && result.pending) {
                showToast(result.error || '请允许权限，随后会自动开始下载');
                return false;
            }
            showToast((result && result.error) || '无法开始下载');
            return false;
        }
        try {
            window.open(String(url), '_blank', 'noopener');
        } catch (e) {
            // ignore
        }
        showToast('当前环境不支持应用内下载，已打开下载链接');
        return false;
    }

    async function downloadRepoSource(repo) {
        let target = repo;
        if (!target) return;
        if (!target.default_branch) {
            try {
                const fullData = await githubFetch('/repos/' + encodeRepoPath(target.full_name), { timeout: 15000 });
                target = cacheRepo(fullData);
                if (state.activeRepo && state.activeRepo.full_name === target.full_name) {
                    state.activeRepo = target;
                }
            } catch (error) {
                // Fall back to the usual branch name; the download may still work.
                showToast('没取到默认分支，尝试按 main 下载');
            }
        }
        const info = C.repoZipInfo(target);
        if (!info) {
            showToast('缺少仓库信息，无法下载');
            return;
        }
        startDownload(info.url, info.filename);
    }

    function encodeRepoPath(fullName) {
        return String(fullName || '').split('/').map(encodeURIComponent).join('/');
    }

    function openExternal(url) {
        if (!url || !/^https?:\/\//i.test(String(url))) return;
        if (NATIVE && typeof NATIVE.openExternal === 'function') {
            NATIVE.openExternal(String(url));
        } else {
            try { window.open(String(url), '_blank', 'noopener'); } catch (e) { /* ignore */ }
        }
    }

    function copyText(text) {
        if (!text) return;
        if (NATIVE && typeof NATIVE.copyText === 'function') {
            NATIVE.copyText(String(text));
            showToast('已复制');
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(String(text)).then(function () {
                showToast('已复制');
            }, function () {
                showToast('复制失败');
            });
        } else {
            showToast('复制失败');
        }
    }

    function shareText(text, title) {
        if (NATIVE && typeof NATIVE.shareText === 'function') {
            NATIVE.shareText(String(text || ''), String(title || ''));
        } else {
            copyText(text);
        }
    }

    // ── detail sheet ──────────────────────────────────────────────────────
    function statBox(label, value) {
        return '<div class="stat-box"><b>' + escape(value) + '</b><span>' + escape(label) + '</span></div>';
    }

    function detailTags(repo) {
        const tags = [];
        (repo.topics || []).slice(0, 8).forEach(function (topic) {
            tags.push('<button class="topic-pill" type="button" data-action="search-topic" data-topic="' +
                escape(topic) + '">#' + escape(topic) + '</button>');
        });
        if (repo.license && repo.license.spdx_id && repo.license.spdx_id !== 'NOASSERTION') {
            tags.push('<span class="topic-pill">' + escape(repo.license.spdx_id) + '</span>');
        }
        if (repo.archived) tags.push('<span class="topic-pill">已归档</span>');
        return tags.length ? '<div class="detail-tags">' + tags.join('') + '</div>' : '';
    }

    function renderDetailBody(repo) {
        const description = repo.description ?
            '<p class="detail-summary">' + escape(repo.description) + '</p>' :
            '<p class="detail-summary is-empty">这个项目还没有写简介。</p>';
        const stats = '<div class="detail-stats">' +
            statBox('Star', formatCount(repo.stargazers_count)) +
            statBox('Fork', formatCount(repo.forks_count)) +
            statBox('Issues', formatCount(repo.open_issues_count)) +
            statBox('最近更新', timeAgo(repo.pushed_at || repo.updated_at)) +
            '</div>';
        const releasesUrl = 'https://github.com/' + repo.full_name + '/releases';
        els.detailBody.innerHTML = description + stats + detailTags(repo) +
            '<section class="detail-section">' +
                '<div class="detail-section-head">' +
                    '<h3>README</h3>' +
                    '<button type="button" data-action="open-external" data-url="' + escape(repo.html_url) +
                        '">在 GitHub 看 ' + ICON.external + '</button>' +
                '</div>' +
                '<div id="detail-readme" class="readme-box"><div class="loading-block">正在读取 README…</div></div>' +
            '</section>' +
            '<section class="detail-section">' +
                '<div class="detail-section-head">' +
                    '<h3>最新 Release</h3>' +
                    '<button type="button" data-action="open-external" data-url="' + escape(releasesUrl) + '">所有版本</button>' +
                '</div>' +
                '<div id="detail-release" class="release-box"><div class="loading-block">正在查看发布包…</div></div>' +
            '</section>';
    }

    function renderReadme(value, seq) {
        if (seq !== state.detailSeq) return;
        const box = $('detail-readme');
        if (!box) return;
        if (!value || value.none || !value.text) {
            box.innerHTML = '<div class="readme-empty">这个项目没有找到 README，去 GitHub 上看看吧。</div>';
            return;
        }
        const text = String(value.text);
        const limited = text.length > 18000 ? text.slice(0, 18000) : text;
        const html = C.renderMarkdown(limited);
        box.innerHTML = '<div class="readme">' + (html || '<p>README 是空的。</p>') + '</div>' +
            (text.length > limited.length ?
                '<div class="readme-more">README 较长，只显示了前 18000 个字符，完整内容请到 GitHub 查看。</div>' : '');
    }

    async function fetchReadme(repo) {
        const names = ['README.md', 'readme.md', 'README.rst', 'README', 'README.markdown', 'README.txt'];
        let lastError = null;
        for (let i = 0; i < names.length; i++) {
            try {
                const response = await fetchWithTimeout(
                    'https://raw.githubusercontent.com/' + encodeRepoPath(repo.full_name) + '/HEAD/' + encodeURIComponent(names[i]),
                    { method: 'GET', cache: 'no-store' }, 15000);
                if (response.ok) return await bodyWithTimeout(response.text(), 15000);
                if (response.status !== 404) {
                    lastError = new ApiError('读取 README 失败', { kind: 'http', status: response.status });
                    break;
                }
            } catch (error) {
                lastError = error;
                break;
            }
        }
        // Non-standard file names are resolved by GitHub's /readme endpoint.
        try {
            return await githubFetch('/repos/' + encodeRepoPath(repo.full_name) + '/readme', { raw: true, timeout: 15000 });
        } catch (error) {
            if (error && error.kind === 'notfound') return null;
            throw lastError || error;
        }
    }

    async function loadReadme(repo, seq) {
        const key = 'readme:' + repo.full_name;
        const cached = cacheGet(key);
        if (cached) {
            renderReadme(cached, seq);
            return;
        }
        try {
            const text = await fetchReadme(repo);
            if (seq !== state.detailSeq) return;
            const value = text === null ? { none: true } : { text: text };
            cacheSet(key, value, 20 * 60 * 1000);
            renderReadme(value, seq);
        } catch (error) {
            if (seq !== state.detailSeq) return;
            const box = $('detail-readme');
            if (box) box.innerHTML = inlineError('README：' + errorForInline(error), 'retry-readme');
        }
    }

    function extLabel(filename) {
        const name = String(filename || '');
        const match = /\.([A-Za-z0-9]{1,6})(?:\.gz)?$/.exec(name);
        if (!match) return 'FILE';
        const ext = match[1].toLowerCase();
        if (ext === 'tar') return 'TAR';
        return ext.toUpperCase().slice(0, 4);
    }

    function releaseAssetHtml(repo, asset, index) {
        const name = asset && asset.name ? String(asset.name) : ('文件 ' + (index + 1));
        const url = asset && asset.browser_download_url ? String(asset.browser_download_url) : '';
        if (!url) return '';
        const meta = [];
        if (asset.size) meta.push(formatBytes(asset.size));
        if (asset.download_count) meta.push(formatCount(asset.download_count) + ' 次下载');
        return '<button class="asset-row" type="button" data-action="download-asset" data-url="' + escape(url) +
            '" data-name="' + escape(name) + '" aria-label="下载 ' + escape(name) + '">' +
            '<span class="asset-icon" aria-hidden="true">' + escape(extLabel(name)) + '</span>' +
            '<span class="asset-text"><span class="asset-name">' + escape(name) + '</span>' +
            '<span class="asset-meta">' + escape(meta.join(' · ') || '下载附件') + '</span></span>' +
            '<span class="asset-dl" aria-hidden="true">' + ICON.download + '</span>' +
            '</button>';
    }

    function renderRelease(value, seq) {
        if (seq !== state.detailSeq) return;
        const box = $('detail-release');
        if (!box) return;
        if (!value || value.none) {
            box.innerHTML = '<div class="release-empty">还没有发布 Release，下载源码 ZIP 就很好看懂这个项目。</div>';
            return;
        }
        const release = value.release || {};
        const tag = release.tag_name || release.name || '最新版本';
        const date = release.published_at ? timeAgo(release.published_at) : '';
        const assets = Array.isArray(release.assets) ? release.assets.filter(function (asset) {
            return asset && asset.browser_download_url;
        }) : [];
        const visible = assets.slice(0, 12);
        let assetsHtml = '';
        if (visible.length) {
            assetsHtml = '<div class="asset-list">' + visible.map(function (asset, index) {
                return releaseAssetHtml(null, asset, index);
            }).join('') + '</div>';
            if (assets.length > visible.length) {
                assetsHtml += '<div class="readme-more">还有 ' + (assets.length - visible.length) +
                    ' 个附件，去 GitHub Releases 页面查看。</div>';
            }
        } else {
            assetsHtml = '<div class="release-empty">这个版本没有发布附件，下载源码 ZIP 即可。</div>';
        }
        box.innerHTML =
            '<div class="release-head">' +
                '<div class="release-tag">' + escape(tag) + '</div>' +
                (date ? '<div class="release-date">' + escape(date) + '</div>' : '') +
            '</div>' +
            (release.name && release.name !== tag ? '<div class="release-name">' + escape(release.name) + '</div>' : '') +
            assetsHtml;
    }

    async function loadRelease(repo, seq) {
        const key = 'release:' + repo.full_name;
        const cached = cacheGet(key);
        if (cached) {
            renderRelease(cached, seq);
            return;
        }
        try {
            const release = await githubFetch('/repos/' + encodeRepoPath(repo.full_name) + '/releases/latest', { timeout: 15000 });
            if (seq !== state.detailSeq) return;
            const value = { release: release };
            cacheSet(key, value, 15 * 60 * 1000);
            renderRelease(value, seq);
        } catch (error) {
            if (seq !== state.detailSeq) return;
            if (error && error.kind === 'notfound') {
                const value = { none: true };
                cacheSet(key, value, 15 * 60 * 1000);
                renderRelease(value, seq);
                return;
            }
            const box = $('detail-release');
            if (box) box.innerHTML = inlineError('Release：' + errorForInline(error), 'retry-release');
        }
    }

    function openDetail(fullName) {
        const repo = findRepo(fullName);
        if (!repo) return;
        state.activeRepo = repo;
        const seq = ++state.detailSeq;
        const owner = ownerOf(repo);
        els.detailOwner.textContent = owner.login || '';
        els.detailTitle.textContent = nameOf(repo);
        els.detailAvatar.textContent = (owner.login || '?').charAt(0).toUpperCase();
        els.detailAvatar.setAttribute('style', avatarStyle(owner.login));
        els.detailAvatar.hidden = false;
        renderDetailBody(repo);
        openSheet('detail');
        loadReadme(repo, seq);
        loadRelease(repo, seq);
    }

    async function ensureActiveRepoReady() {
        const repo = state.activeRepo;
        if (!repo) return null;
        if (repo.default_branch) return repo;
        try {
            const full = await githubFetch('/repos/' + encodeRepoPath(repo.full_name), { timeout: 15000 });
            const merged = cacheRepo(full);
            if (state.activeRepo && state.activeRepo.full_name === merged.full_name) state.activeRepo = merged;
            return merged;
        } catch (error) {
            return repo;
        }
    }

    function retryReadme() {
        const repo = state.activeRepo;
        if (!repo) return;
        const box = $('detail-readme');
        if (box) box.innerHTML = '<div class="loading-block">正在读取 README…</div>';
        runtimeCache.delete('readme:' + repo.full_name);
        loadReadme(repo, state.detailSeq);
    }

    function retryRelease() {
        const repo = state.activeRepo;
        if (!repo) return;
        const box = $('detail-release');
        if (box) box.innerHTML = '<div class="loading-block">正在查看发布包…</div>';
        runtimeCache.delete('release:' + repo.full_name);
        loadRelease(repo, state.detailSeq);
    }

    // ── settings ──────────────────────────────────────────────────────────
    function updateTokenUi() {
        const token = getToken();
        if (token) {
            const tail = token.length >= 8 ? token.slice(-4) : '';
            els.tokenState.textContent = '已设置' + (tail ? ' · 尾号 ' + tail : '');
            els.tokenState.className = 'badge badge-ok';
        } else {
            els.tokenState.textContent = '未设置';
            els.tokenState.className = 'badge badge-muted';
        }
    }

    function openSettings() {
        els.tokenInput.value = '';
        updateTokenUi();
        openSheet('settings');
    }

    function saveTokenFromInput() {
        const value = String(els.tokenInput.value || '').trim();
        if (!value) {
            showToast('请先粘贴 GitHub Token');
            els.tokenInput.focus();
            return;
        }
        if (/\s/.test(value)) {
            showToast('Token 不能包含空格或换行');
            return;
        }
        if (value.length > 512) {
            showToast('Token 太长了');
            return;
        }
        setToken(value);
        els.tokenInput.value = '';
        updateTokenUi();
        showToast('Token 已保存，下次请求就会使用');
    }

    function clearTokenFromUi() {
        setToken('');
        els.tokenInput.value = '';
        updateTokenUi();
        showToast('Token 已清除');
    }

    function clearCaches() {
        try {
            const doomed = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.indexOf('hithub:cache:') === 0) doomed.push(key);
            }
            doomed.forEach(function (key) { localStorage.removeItem(key); });
        } catch (e) {
            // ignore
        }
        runtimeCache.clear();
        state.trendingLoaded = false;
        state.trendingItems = [];
        state.trendingSeq += 1;
        state.trendingLoading = false;
        els.trendingNote.textContent = '缓存已清除';
        els.trendingList.innerHTML = stateCard('✦', '接口缓存已清除', '点一下就能重新加载最近的热门项目。',
            '<button class="btn-secondary" type="button" data-action="retry-trending">重新加载</button>');
        showToast('接口缓存已清除');
    }

    function setupSettings() {
        if (NATIVE && typeof NATIVE.appInfo === 'function') {
            try {
                const info = JSON.parse(NATIVE.appInfo() || '{}');
                if (info.versionName) els.appVersion.textContent = info.versionName;
            } catch (e) {
                // keep the default version label
            }
        }
    }

    // ── sheets ────────────────────────────────────────────────────────────
    function openSheet(name) {
        els.sheetLayer.hidden = false;
        els.detailSheet.hidden = name !== 'detail';
        els.settingsSheet.hidden = name !== 'settings';
        document.body.classList.add('sheet-open');
        state.sheet = name;
    }

    function closeSheet() {
        if (els.sheetLayer.hidden) return;
        els.sheetLayer.hidden = true;
        els.detailSheet.hidden = true;
        els.settingsSheet.hidden = true;
        document.body.classList.remove('sheet-open');
        state.sheet = null;
        state.activeRepo = null;
        state.detailSeq += 1;
    }

    // ── click handling ────────────────────────────────────────────────────
    async function handleAction(action, element) {
        if (!action) return;
        if (action === 'detail') {
            openDetail(element.getAttribute('data-full'));
            return;
        }
        if (action === 'toggle-favorite') {
            toggleFavorite(element.getAttribute('data-full'));
            return;
        }
        if (action === 'download-source') {
            await downloadRepoSource(findRepo(element.getAttribute('data-full')));
            return;
        }
        if (action === 'search-topic') {
            const topic = element.getAttribute('data-topic') || '';
            if (!topic) return;
            closeSheet();
            els.searchInput.value = 'topic:' + topic;
            updateClearButton();
            setView('discover');
            doSearch('topic:' + topic);
            return;
        }
        if (action === 'search-category') {
            const query = element.getAttribute('data-query') || '';
            if (!query) return;
            setView('discover');
            els.searchInput.value = query;
            updateClearButton();
            doSearch(query);
            return;
        }
        if (action === 'history-search') {
            const query = element.getAttribute('data-query') || '';
            if (!query) return;
            els.searchInput.value = query;
            updateClearButton();
            doSearch(query);
            return;
        }
        if (action === 'download-asset') {
            startDownload(element.getAttribute('data-url'), element.getAttribute('data-name'));
            return;
        }
        if (action === 'open-external') {
            openExternal(element.getAttribute('data-url'));
            return;
        }
        if (action === 'open-download') {
            const id = element.getAttribute('data-id');
            if (NATIVE && typeof NATIVE.openDownloaded === 'function') {
                NATIVE.openDownloaded(String(id));
            } else {
                showToast('当前环境不支持打开本地文件');
            }
            return;
        }
        if (action === 'open-settings') {
            openSettings();
            return;
        }
        if (action === 'retry-trending') {
            loadTrending(true);
            return;
        }
        if (action === 'retry-search') {
            if (state.rawQuery) doSearch(state.rawQuery);
            return;
        }
        if (action === 'focus-search') {
            focusSearch();
            return;
        }
        if (action === 'reset-filters') {
            resetFiltersAndSearch();
            return;
        }
        if (action === 'retry-readme') {
            retryReadme();
            return;
        }
        if (action === 'retry-release') {
            retryRelease();
            return;
        }
    }

    function bindEvents() {
        els.searchForm.addEventListener('submit', function (event) {
            event.preventDefault();
            doSearch(els.searchInput.value);
        });
        els.searchInput.addEventListener('input', updateClearButton);
        els.searchClear.addEventListener('click', function () {
            els.searchInput.value = '';
            updateClearButton();
            if (state.mode === 'search') showHome();
            els.searchInput.focus();
        });
        els.brand.addEventListener('click', function () {
            showHome();
            setView('discover');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        els.openSettings.addEventListener('click', openSettings);
        els.historyClear.addEventListener('click', clearHistory);
        els.refreshDownloads.addEventListener('click', function () {
            refreshDownloads();
            showToast('下载列表已刷新');
        });

        [els.filterLanguage, els.filterStars, els.filterSort].forEach(function (select) {
            select.addEventListener('change', function () {
                if (state.mode === 'search' && state.rawQuery) {
                    doSearch(state.rawQuery, { fromFilters: true });
                }
            });
        });

        document.querySelectorAll('.nav-btn[data-tab]').forEach(function (button) {
            button.addEventListener('click', function () {
                setView(button.getAttribute('data-tab'));
            });
        });
        document.querySelectorAll('[data-goto]').forEach(function (button) {
            button.addEventListener('click', function () {
                setView(button.getAttribute('data-goto'));
            });
        });

        els.loadMore.addEventListener('click', loadMoreResults);

        // Single delegated listener covers results, favorites, sheets and readme links.
        document.addEventListener('click', function (event) {
            const target = event.target;
            if (!target || !target.closest) return;
            const link = target.closest('a[data-external]');
            if (link) {
                event.preventDefault();
                openExternal(link.getAttribute('href'));
                return;
            }
            const closer = target.closest('[data-close-sheet]');
            if (closer) {
                closeSheet();
                return;
            }
            const actionEl = target.closest('[data-action]');
            if (actionEl) {
                Promise.resolve(handleAction(actionEl.getAttribute('data-action'), actionEl)).catch(function (error) {
                    console.error(error);
                    showToast('操作没成功，请再试一次');
                });
            }
        });

        // Tapping a native <select> should not submit or navigate.
        els.filters.addEventListener('click', function (event) { event.stopPropagation(); });

        els.detailDownloadSource.addEventListener('click', async function () {
            if (!state.activeRepo) return;
            els.detailDownloadSource.disabled = true;
            try {
                await downloadRepoSource(state.activeRepo);
            } finally {
                els.detailDownloadSource.disabled = false;
            }
        });
        els.detailClone.addEventListener('click', function () {
            const repo = state.activeRepo;
            if (!repo) return;
            copyText('git clone ' + (repo.clone_url || ('https://github.com/' + repo.full_name + '.git')));
        });
        els.detailOpenGithub.addEventListener('click', function () {
            if (state.activeRepo) openExternal(state.activeRepo.html_url);
        });
        els.detailShare.addEventListener('click', function () {
            const repo = state.activeRepo;
            if (!repo) return;
            shareText((repo.full_name || '') + (repo.description ? ' — ' + repo.description : '') + '\n' + repo.html_url, repo.full_name);
        });

        els.saveToken.addEventListener('click', saveTokenFromInput);
        els.clearToken.addEventListener('click', clearTokenFromUi);
        els.makeToken.addEventListener('click', function () {
            openExternal('https://github.com/settings/tokens/new?description=hithub&scopes=');
        });
        els.openGithub.addEventListener('click', function () {
            openExternal('https://github.com');
        });
        els.clearCache.addEventListener('click', clearCaches);
        els.tokenInput.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                saveTokenFromInput();
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && state.sheet) closeSheet();
        });

        window.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') refreshDownloads();
        });

    }

    function populateLanguages() {
        C.LANGUAGES.forEach(function (language) {
            const option = document.createElement('option');
            option.value = language.id;
            option.textContent = language.label;
            els.filterLanguage.appendChild(option);
        });
    }

    // ── exposed to the native shell ───────────────────────────────────────
    window.hithubBack = function () {
        if (!els.sheetLayer.hidden) {
            closeSheet();
            return true;
        }
        if (state.view !== 'discover') {
            setView('discover');
            return true;
        }
        if (state.mode === 'search') {
            showHome();
            window.scrollTo(0, 0);
            return true;
        }
        return false;
    };

    window.hithubOnDownloadStarted = function () {
        refreshDownloads();
    };

    // ── init ──────────────────────────────────────────────────────────────
    function init() {
        populateLanguages();
        loadFavorites();
        bindEvents();
        renderCategories();
        renderHistory();
        setupSettings();
        updateTokenUi();
        renderFavorites();
        refreshDownloads();
        loadTrending(false);
    }

    init();
}());
