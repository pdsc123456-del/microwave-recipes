/* web/js/app.js —— 网页测试版主逻辑（hash 路由 + 页面渲染 + 交互） */
(function () {
  'use strict';
  var C = window.Core;
  var view = document.getElementById('view');
  var topbarTitle = document.getElementById('topbarTitle');
  var backBtn = document.getElementById('backBtn');
  var tabbar = document.getElementById('tabbar');
  var toastEl = document.getElementById('toast');

  var state = {
    category: 'all',
    keyword: '',
    detail: { id: null, servings: 1, power: 'high', seconds: 60, timer: null, remain: 0, status: 'idle' },
    fridgeResults: null,
    meal: 'breakfast',
    mealResults: []
  };

  /* ---------- 通用工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 1600);
  }
  function fmt(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
  }
  function disclaimer() {
    return '<div class="disclaimer"><span>⚠️</span><span>食谱仅供日常参考，加热时间与功率因机型而异，请把控火候；使用微波炉请注意用火用电安全，谨防烫伤。创意技巧请确认容器适用，风险自负。</span></div>';
  }
  function favBtn(id) {
    var on = C.store.isFavorite(id);
    return '<button class="act-btn ' + (on ? 'warn' : 'ghost') + '" data-act="fav" data-id="' + esc(id) + '" style="flex:0 0 120px">' + (on ? '❤️ 已收藏' : '🤍 收藏') + '</button>';
  }
  function card(r, match) {
    var score = match ? (match.score === 1 ? '全匹配' : '匹配 ' + Math.round(match.score * 100) + '%') : null;
    var missing = match && match.missing.length ? '还差：' + esc(match.missing.join('、'))
      : (match ? '✓ 食材齐全，马上能做' : '');
    return '<div class="card" style="padding:0;overflow:hidden;cursor:pointer" data-act="detail" data-id="' + esc(r.id) + '">' +
      '<div style="height:110px;background:linear-gradient(135deg,#FFE9DB,#FFF6EF);display:flex;align-items:center;justify-content:center;position:relative">' +
        '<span style="font-size:56px">' + esc(r.emoji) + '</span>' +
        (score ? '<span style="position:absolute;left:10px;top:10px;background:var(--green);color:#fff;font-size:11px;padding:3px 10px;border-radius:999px">' + score + '</span>' : '') +
      '</div>' +
      '<div style="padding:12px 14px">' +
        '<div style="font-weight:700;font-size:15px">' + esc(r.name) + '</div>' +
        '<div style="color:var(--sub);font-size:12px;margin-top:5px">' + esc(r.powerName) + ' · ' + r.minutes + ' 分钟 · ' + esc(r.categoryName) + '</div>' +
        (missing ? '<div style="margin-top:8px;font-size:11px;color:' + (match && match.missing.length ? '#E0912A' : 'var(--green)') + '">' + missing + '</div>' : '') +
      '</div></div>';
  }
  function cardGrid(list, matches) {
    if (!list.length) return '';
    return '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px">' +
      list.map(function (r, i) { return card(r, matches ? matches[i] : null); }).join('') + '</div>';
  }

  /* ---------- 路由 ---------- */
  function parseHash() {
    var h = (location.hash || '#/index').replace(/^#\/?/, '');
    var parts = h.split('?');
    return { page: parts[0] || 'index', query: parts[1] || '' };
  }
  function navigate(hash) { location.hash = hash; }
  function render() {
    var route = parseHash();
    stopTimer();
    var isSub = route.page === 'detail' || route.page === 'random';
    backBtn.hidden = !isSub;
    tabbar.style.display = isSub ? 'none' : 'flex';

    var titles = { index:'微波炉食谱', fridge:'冰箱食材匹配', favorite:'我的收藏', mine:'我的', detail:'食谱详情', random:'随机点餐' };
    topbarTitle.textContent = titles[route.page] || '微波炉食谱';

    var html;
    switch (route.page) {
      case 'detail': html = renderDetail(route.query); break;
      case 'fridge': html = renderFridge(); break;
      case 'favorite': html = renderFavorite(); break;
      case 'mine': html = renderMine(); break;
      case 'random': html = renderRandom(route.query); break;
      default: html = renderIndex();
    }
    view.innerHTML = html;
    window.scrollTo(0, 0);
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-tab') === route.page);
    });
    if (route.page === 'detail') bindDetail();
  }
  window.addEventListener('hashchange', render);

  /* ---------- 首页 ---------- */
  function filteredList() {
    var list = state.keyword ? C.search(state.keyword) : C.getByCategory(state.category);
    return list;
  }
  function renderIndex() {
    var list = filteredList();
    var chips = C.CATEGORIES.map(function (c) {
      return '<div class="chip ' + (state.category === c.key && !state.keyword ? 'active' : '') + '" data-act="cat" data-key="' + esc(c.key) + '">' + c.emoji + ' ' + esc(c.name) + '</div>';
    }).join('');
    return '<div class="hero">' +
        '<div class="hero-title">微波一下 · 百味即成</div>' +
        '<div class="hero-sub">' + C.RECIPES.length + ' 道快手食谱，早餐午餐晚餐全搞定</div>' +
        '<div class="hero-stats"><span>🍽️ ' + C.RECIPES.length + ' 道食谱</span><span>🔥 抖音妙招专区</span></div>' +
      '</div>' +
      '<div class="quick-card">' +
        '<div class="quick-title">🤔 今天吃什么？一键随机点餐</div>' +
        '<div class="meal-row">' +
          [['breakfast','🌅','早餐'],['lunch','☀️','午餐'],['dinner','🌙','晚餐']].map(function (m) {
            return '<div class="meal-btn" data-act="meal" data-meal="' + m[0] + '"><span class="meal-emoji">' + m[1] + '</span><span>' + m[2] + '</span></div>';
          }).join('') +
        '</div>' +
        '<div class="fridge-entry" data-act="go-fridge"><span>🧊 冰箱有食材？试试智能匹配能做什么</span><span class="arrow">›</span></div>' +
      '</div>' +
      '<div class="search-bar"><span>🔍</span><input id="searchInput" value="' + esc(state.keyword) + '" placeholder="搜菜名 / 食材 / 标签">' +
        (state.keyword ? '<span class="search-clear" data-act="clear-search">✕</span>' : '') + '</div>' +
      '<div class="cat-row">' + chips + '</div>' +
      (list.length ? cardGrid(list) : '<div class="empty"><div class="emoji">🔎</div><div>没找到相关食谱，换个关键词试试</div></div>') +
      disclaimer();
  }
  function bindIndex() {
    var si = document.getElementById('searchInput');
    if (si) si.addEventListener('input', function (e) {
      state.keyword = e.target.value;
      var pos = e.target.selectionStart;
      view.innerHTML = renderIndex();
      var nsi = document.getElementById('searchInput');
      if (nsi) { nsi.focus(); nsi.setSelectionRange(pos, pos); }
    });
  }

  /* ---------- 详情页 ---------- */
  function renderDetail(query) {
    var id = new URLSearchParams(query).get('id');
    var r = C.getById(id);
    if (!r) return '<div class="empty"><div class="emoji">🍽️</div><div>食谱不存在</div></div>';
    state.detail.id = id;
    customPower = C.store.getPower();
    recalcDetail(r);

    var ings = C.scaleIngredients(r.ingredients, state.detail.servings);
    var ingHtml = ings.map(function (it) {
      return '<div class="ingredient-row"><span>' + esc(it.name) + '</span><span class="ing-grams">' + it.grams + (it.seasoning ? '' : 'g') + '</span></div>';
    }).join('');
    var steps = r.steps.map(function (s, i) {
      return '<div class="step-item"><div class="step-num">' + (i + 1) + '</div><div class="step-text">' + esc(s) + '</div></div>';
    }).join('');
    var powerBtns = [['high','高火'],['mediumHigh','中高火'],['medium','中火'],['low','低火']].map(function (p) {
      return '<div class="power-btn ' + (state.detail.power === p[0] ? 'active' : '') + '" data-act="power" data-key="' + p[0] + '">' + p[1] + '</div>';
    }).join('');
    var servings = [1,2,3,4].map(function (n) {
      return '<div class="serving-btn ' + (state.detail.servings === n ? 'active' : '') + '" data-act="servings" data-n="' + n + '">' + n + '人份</div>';
    }).join('');

    return '<div class="detail-cover"><span class="cover-emoji">' + esc(r.emoji) + '</span>' +
        '<div class="cover-badges"><span class="badge">' + esc(r.categoryName) + '</span><span class="badge badge-power">' + esc(r.powerName) + '</span></div></div>' +
      '<div class="card detail-head">' +
        '<div class="d-title-row"><span class="d-title">' + esc(r.name) + '</span>' +
          '<button class="fav-btn ' + (C.store.isFavorite(id) ? 'on' : '') + '" data-act="fav" data-id="' + esc(id) + '">' + (C.store.isFavorite(id) ? '❤️' : '🤍') + '</button></div>' +
        '<div class="d-tags">' + r.tags.map(function (t) { return '<span class="d-tag">' + esc(t) + '</span>'; }).join('') + '</div>' +
        '<div class="d-meta"><span>⏱️ ' + r.minutes + ' 分钟</span><span>🔥 ' + esc(r.powerName) + '</span><span>👥 ' + state.detail.servings + ' 人份</span></div>' +
      '</div>' +
      '<div class="section-title">份量换算</div><div class="card"><div class="servings-row">' + servings + '</div><div class="portion-hint">已按 ' + state.detail.servings + ' 人份换算材料克数</div></div>' +
      '<div class="section-title">材料清单</div><div class="card">' + ingHtml + '</div>' +
      '<div class="section-title">功率与时间</div><div class="card">' +
        '<div class="power-row">' + powerBtns + '</div>' +
        '<div class="custom-power"><span>自定义功率</span><input id="powerInput" type="number" min="200" max="1500" value="' + customPower + '"><span>W</span>' +
          '<span class="cp-hint">基准 700W，时间按你的功率自动换算</span></div>' +
      '</div>' +
      '<div class="section-title">加热计时器</div><div class="card">' +
        '<div class="suggest-time">当前设置：<span class="st-num">' + state.detail.adjusted + '</span> 分钟</div>' +
        '<div class="timer-box">' +
          '<div class="timer-head"><span class="timer-title">' + esc(r.name) + '</span><span class="timer-status" id="timerStatus">待开始</span></div>' +
          '<div class="dial"><div class="dial-ring" id="dialRing" style="--p:0"><div class="dial-inner"><span class="dial-time" id="dialTime">' + fmt(state.detail.seconds) + '</span><span class="dial-unit">分:秒</span></div></div></div>' +
          '<div class="timer-actions" id="timerActions">' + timerActionsHtml() + '</div>' +
        '</div>' +
        '<button class="btn-primary" data-act="quick-remind">⏱️ 一键设置时间提醒并开始</button>' +
      '</div>' +
      '<div class="section-title">制作步骤</div><div class="card">' + steps +
        (r.tip ? '<div class="tip-box">💡 ' + esc(r.tip) + '</div>' : '') + '</div>' +
      disclaimer();
  }

  var customPower = 700;
  function recalcDetail(r) {
    var ratioMap = { high: 1, mediumHigh: 1.15, medium: 1.4, low: 2 };
    var m = C.adjustMinutes(r.minutes, customPower, state.detail.servings) * (ratioMap[state.detail.power] || 1);
    state.detail.adjusted = Math.max(0.5, Math.round(m * 2) / 2);
    var sec = Math.round(state.detail.adjusted * 60);
    if (state.detail.status === 'idle') state.detail.seconds = sec;
  }
  function timerActionsHtml() {
    var s = state.detail.status;
    var h = '';
    if (s === 'idle' || s === 'done') h += '<div class="act-btn primary" data-act="timer-start">▶ 开始</div>';
    if (s === 'running') h += '<div class="act-btn warn" data-act="timer-pause">⏸ 暂停</div>';
    if (s === 'paused') h += '<div class="act-btn primary" data-act="timer-start">▶ 继续</div>';
    if (s !== 'idle') h += '<div class="act-btn ghost" data-act="timer-reset">↻ 重置</div>';
    return h;
  }
  function updateTimerUI() {
    var d = state.detail;
    var t = document.getElementById('dialTime');
    var st = document.getElementById('timerStatus');
    var ring = document.getElementById('dialRing');
    var acts = document.getElementById('timerActions');
    if (!t) return;
    t.textContent = fmt(d.remain || d.seconds);
    if (st) {
      st.textContent = ({ idle:'待开始', running:'计时中', paused:'已暂停', done:'已完成' })[d.status];
      st.className = 'timer-status ' + d.status;
    }
    if (ring) ring.style.setProperty('--p', d.total ? Math.round((1 - (d.remain || 0) / d.total) * 100) : 0);
    if (acts) acts.innerHTML = timerActionsHtml();
  }
  function stopTimer() {
    if (state.detail.timer) { clearInterval(state.detail.timer); state.detail.timer = null; }
  }
  function startTimer() {
    var d = state.detail;
    if (d.status === 'done') { d.remain = d.seconds; }
    if (d.status === 'running') return;
    d.status = 'running';
    if (!d.total || d.remain === 0) { d.total = d.seconds; d.remain = d.seconds; }
    stopTimer();
    d.timer = setInterval(function () {
      d.remain--;
      if (d.remain <= 0) {
        d.remain = 0; d.status = 'done';
        stopTimer();
        try { if (navigator.vibrate) navigator.vibrate([300, 100, 300]); } catch (e) {}
        var r = C.getById(d.id);
        window.alert('⏰ 加热完成\n' + (r ? r.name : '') + ' 计时结束，记得取出食物，小心烫手！');
      }
      updateTimerUI();
    }, 1000);
    updateTimerUI();
  }
  function bindDetail() {
    var pi = document.getElementById('powerInput');
    if (pi) {
      pi.addEventListener('change', function (e) {
        var v = Number(e.target.value);
        if (!(v > 0)) return;
        v = Math.max(200, Math.min(1500, Math.round(v)));
        customPower = v; C.store.setPower(v);
        recalcDetail(C.getById(state.detail.id));
        state.detail.remain = state.detail.seconds; state.detail.status = 'idle';
        view.innerHTML = renderDetail('id=' + state.detail.id);
        bindDetail();
        toast('功率已保存 ' + v + 'W，时间已重算');
      });
    }
    if (state.detail.status === 'running' || state.detail.status === 'paused') updateTimerUI();
  }

  /* ---------- 冰箱匹配页 ---------- */
  function renderFridge() {
    var fridge = C.store.getFridge();
    var results = state.fridgeResults !== null ? state.fridgeResults
      : (fridge.length ? C.matchRecipes(fridge, { limit: 30 }) : null);
    var quick = ['鸡蛋','番茄','米饭','土豆','鸡胸肉','牛奶','西兰花','豆腐','虾','红薯'];
    return '<div class="hero-mini"><div class="hm-title">🧊 冰箱食材匹配</div><div class="hm-sub">输入家里现有的食材，自动找出能做的菜，按匹配度排序</div></div>' +
      '<div class="card"><div class="input-row"><input id="fridgeInput" placeholder="如：鸡蛋、番茄、米饭（逗号分隔可多个）"><button class="add-btn" data-act="fridge-add">添加</button></div>' +
        '<div class="quick-label">快速添加</div><div class="quick-tags">' +
          quick.map(function (n) { return '<div class="quick-tag" data-act="fridge-quick" data-name="' + esc(n) + '">+ ' + esc(n) + '</div>'; }).join('') +
        '</div></div>' +
      (fridge.length ? '<div class="section-title" style="margin-bottom:0"><span style="flex:1">我家的食材（' + fridge.length + '）</span><span class="clear-btn" data-act="fridge-clear">清空</span></div>' +
        '<div class="ing-tags">' + fridge.map(function (n) { return '<div class="ing-tag" data-act="fridge-remove" data-name="' + esc(n) + '">' + esc(n) + '<span class="x">✕</span></div>'; }).join('') + '</div>' : '') +
      (results ? '<div class="section-title">能做的食谱（' + results.length + '）</div>' +
        (results.length ? cardGrid(results.map(function (x) { return x.recipe; }), results.map(function (x) { return x; }))
          : '<div class="empty"><div class="emoji">🥲</div><div>这些食材暂时凑不出完整菜品，再加点试试</div></div>')
        : '<div class="empty"><div class="emoji">🧊</div><div>先添加食材，看看能变出什么好吃的</div></div>') +
      disclaimer();
  }
  function doMatch() {
    var fridge = C.store.getFridge();
    state.fridgeResults = fridge.length ? C.matchRecipes(fridge, { limit: 30 }) : null;
    view.innerHTML = renderFridge();
    bindFridge();
  }
  function bindFridge() {
    var fi = document.getElementById('fridgeInput');
    if (fi) fi.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') addFridgeInput();
    });
  }
  function addFridgeInput() {
    var fi = document.getElementById('fridgeInput');
    if (!fi || !fi.value.trim()) { toast('请输入食材名称'); return; }
    fi.value.split(/[,，、\s]+/).filter(Boolean).forEach(function (p) { C.store.addFridge(p.trim()); });
    doMatch();
  }

  /* ---------- 收藏页 ---------- */
  function renderFavorite() {
    var ids = C.store.getFavorites();
    var list = ids.map(function (id) { return C.getById(id); }).filter(Boolean);
    return '<div style="display:flex;align-items:center;justify-content:space-between;margin:4px 2px"><span style="font-size:20px;font-weight:800">❤️ 我的收藏</span><span style="font-size:12px;color:var(--sub)">共 ' + list.length + ' 道</span></div>' +
      (list.length ? '<div style="margin-top:16px">' + cardGrid(list) + '</div>'
        : '<div class="empty"><div class="emoji">🤍</div><div>还没有收藏食谱，去挑几道喜欢的吧</div><a href="#/index" class="btn-primary" style="max-width:200px;margin:20px auto 0;text-decoration:none;display:block;text-align:center">去逛逛</a></div>') +
      disclaimer();
  }

  /* ---------- 随机点餐页 ---------- */
  function renderRandom(query) {
    var meal = new URLSearchParams(query).get('meal') || state.meal || 'breakfast';
    state.meal = meal;
    if (!state.mealResults.length) state.mealResults = C.randomByMeal(meal, 3);
    var tabs = [['breakfast','🌅 早餐'],['lunch','☀️ 午餐'],['dinner','🌙 晚餐']].map(function (m) {
      return '<div class="chip ' + (meal === m[0] ? 'active' : '') + '" data-act="meal-tab" data-meal="' + m[0] + '">' + m[1] + '</div>';
    }).join('');
    return '<div class="hero-mini warm"><div class="hm-title">🎲 今天吃什么？</div><div class="hm-sub">选择用餐时段，随机抽取 3 道微波美食，纠结症终结者</div></div>' +
      '<div class="cat-row" style="margin-top:0">' + tabs + '</div>' +
      '<div class="card" style="margin-top:14px"><div style="font-weight:700;margin-bottom:14px">为你抽中 ' + state.mealResults.length + ' 道</div>' +
        cardGrid(state.mealResults) +
        '<button class="btn-primary" data-act="redraw">🎲 换一组</button></div>' + disclaimer();
  }

  /* ---------- 我的页 ---------- */
  function renderMine() {
    var power = C.store.getPower();
    var favCount = C.store.getFavorites().length;
    return '<div class="profile-card"><div class="avatar">🍳</div><div><div class="pi-name">微波美食家</div><div class="pi-sub">让每一餐都简单又好吃</div></div></div>' +
      '<div class="stat-row">' +
        '<div class="stat-item"><span class="stat-num">' + C.RECIPES.length + '</span><span class="stat-label">食谱</span></div>' +
        '<div class="stat-item"><span class="stat-num">' + favCount + '</span><span class="stat-label">收藏</span></div>' +
        '<div class="stat-item"><span class="stat-num">' + power + 'W</span><span class="stat-label">我的功率</span></div>' +
      '</div>' +
      '<div class="section-title">设置</div><div class="card">' +
        '<div class="list-item" data-act="open-power"><span class="li-icon">⚡</span><span class="li-text">微波炉功率</span><span class="li-value">' + power + ' W</span><span>›</span></div>' +
        '<div class="list-item" data-act="clear-fav"><span class="li-icon">🗑️</span><span class="li-text">清空收藏</span><span class="li-value">' + favCount + ' 道</span><span>›</span></div>' +
      '</div>' +
      '<div class="section-title">关于</div><div class="card">' +
        '<div class="about-line">📖 收录 ' + C.RECIPES.length + ' 道微波炉快手食谱，覆盖早餐、午餐、晚餐与抖音热门创意做法</div>' +
        '<div class="about-line">⚡ 加热时间基于 700W 基准，按你的功率与人份自动换算，实际以机型为准</div>' +
        '<div class="about-line">🧊 收藏、冰箱食材、功率设置保存在本机浏览器，不跨设备同步</div>' +
      '</div>' + disclaimer();
  }
  function openPowerModal() {
    var power = C.store.getPower();
    var presets = [500,600,700,800,900,1000];
    var mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML = '<div class="modal"><div class="modal-title">⚡ 设置微波炉功率</div><div class="modal-desc">加热时间换算基于你的微波炉额定功率</div>' +
      '<input class="power-input" type="number" min="200" max="1500" value="' + power + '">' +
      '<div class="preset-row">' + presets.map(function (p) { return '<div class="preset ' + (p === power ? 'active' : '') + '" data-w="' + p + '">' + p + '</div>'; }).join('') + '</div>' +
      '<div class="modal-actions"><div class="modal-cancel">取消</div><div class="modal-confirm">保存</div></div></div>';
    document.body.appendChild(mask);
    var input = mask.querySelector('.power-input');
    mask.querySelectorAll('.preset').forEach(function (el) {
      el.addEventListener('click', function () {
        mask.querySelectorAll('.preset').forEach(function (x) { x.classList.remove('active'); });
        el.classList.add('active');
        input.value = el.getAttribute('data-w');
      });
    });
    mask.querySelector('.modal-cancel').addEventListener('click', function () { mask.remove(); });
    mask.querySelector('.modal-confirm').addEventListener('click', function () {
      var v = Number(input.value);
      if (!(v > 0)) { toast('请输入有效功率'); return; }
      v = Math.max(200, Math.min(1500, Math.round(v)));
      C.store.setPower(v); mask.remove(); render(); toast('功率已设为 ' + v + 'W');
    });
  }

  /* ---------- 全局事件委托 ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    var id = el.getAttribute('data-id');
    switch (act) {
      case 'detail': navigate('#/detail?id=' + id); break;
      case 'cat': state.category = el.getAttribute('data-key'); state.keyword = ''; view.innerHTML = renderIndex(); bindIndex(); break;
      case 'clear-search': state.keyword = ''; view.innerHTML = renderIndex(); bindIndex(); break;
      case 'go-fridge': navigate('#/fridge'); break;
      case 'meal': state.mealResults = []; navigate('#/random?meal=' + el.getAttribute('data-meal')); break;
      case 'fav':
        var fav = C.store.toggleFavorite(id);
        toast(fav ? '已收藏' : '已取消');
        if (parseHash().page === 'detail') { view.innerHTML = renderDetail('id=' + id); bindDetail(); }
        else { render(); }
        break;
      case 'servings':
        state.detail.servings = Number(el.getAttribute('data-n'));
        recalcDetail(C.getById(state.detail.id));
        state.detail.remain = state.detail.seconds; state.detail.status = 'idle';
        view.innerHTML = renderDetail('id=' + state.detail.id); bindDetail();
        break;
      case 'power':
        state.detail.power = el.getAttribute('data-key');
        recalcDetail(C.getById(state.detail.id));
        state.detail.remain = state.detail.seconds; state.detail.status = 'idle';
        view.innerHTML = renderDetail('id=' + state.detail.id); bindDetail();
        break;
      case 'timer-start': startTimer(); break;
      case 'timer-pause':
        stopTimer(); state.detail.status = 'paused'; updateTimerUI(); break;
      case 'timer-reset':
        stopTimer(); state.detail.status = 'idle'; state.detail.remain = state.detail.seconds; updateTimerUI(); break;
      case 'quick-remind':
        if (window.confirm('已为你设置 ' + state.detail.adjusted + ' 分钟加热提醒，点击确定开始计时。')) startTimer();
        break;
      case 'fridge-add': addFridgeInput(); break;
      case 'fridge-quick': C.store.addFridge(el.getAttribute('data-name')); doMatch(); break;
      case 'fridge-remove': C.store.removeFridge(el.getAttribute('data-name')); doMatch(); break;
      case 'fridge-clear': C.store.clearFridge(); state.fridgeResults = null; view.innerHTML = renderFridge(); bindFridge(); break;
      case 'meal-tab': state.meal = el.getAttribute('data-meal'); state.mealResults = C.randomByMeal(state.meal, 3); view.innerHTML = renderRandom('meal=' + state.meal); break;
      case 'redraw': state.mealResults = C.randomByMeal(state.meal, 3); view.innerHTML = renderRandom('meal=' + state.meal); break;
      case 'open-power': openPowerModal(); break;
      case 'clear-fav':
        if (window.confirm('确定清空全部收藏吗？')) { localStorage.setItem('mw_favorites', '[]'); view.innerHTML = renderMine(); toast('已清空收藏'); }
        break;
    }
  });
  backBtn.addEventListener('click', function () { history.back(); });

  /* ---------- 启动 ---------- */
  if (!location.hash) location.hash = '#/index';
  render();
  bindIndex();
})();
