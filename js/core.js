/* web/js/core.js —— 网页版业务逻辑（与小程序 utils 同规则） */
(function (global) {
  'use strict';

  var D = global.RECIPE_DATA || { recipes: [], categories: [] };
  var RECIPES = D.recipes || [];
  var INDEX = {};
  RECIPES.forEach(function (r) { INDEX[r.id] = r; });

  /* ---------- 本地存储（浏览器 localStorage，带 try-catch 兜底） ---------- */
  var SK = { fav: 'mw_favorites', fridge: 'mw_fridge', power: 'mw_power' };
  function lsGet(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { return false; }
  }

  var store = {
    getFavorites: function () { var v = lsGet(SK.fav, []); return Array.isArray(v) ? v : []; },
    isFavorite: function (id) { return this.getFavorites().indexOf(id) >= 0; },
    toggleFavorite: function (id) {
      var list = this.getFavorites(), i = list.indexOf(id), fav;
      if (i >= 0) { list.splice(i, 1); fav = false; } else { list.push(id); fav = true; }
      lsSet(SK.fav, list);
      return fav;
    },
    getFridge: function () { var v = lsGet(SK.fridge, []); return Array.isArray(v) ? v : []; },
    setFridge: function (list) {
      var clean = (list || []).map(function (s) { return String(s).trim(); }).filter(Boolean);
      lsSet(SK.fridge, clean);
    },
    addFridge: function (name) {
      var n = String(name || '').trim();
      if (!n) return false;
      var list = this.getFridge();
      if (list.indexOf(n) >= 0) return false;
      list.push(n); lsSet(SK.fridge, list); return true;
    },
    removeFridge: function (name) {
      lsSet(SK.fridge, this.getFridge().filter(function (s) { return s !== name; }));
    },
    clearFridge: function () { lsSet(SK.fridge, []); },
    getPower: function () { var n = Number(lsGet(SK.power, 700)); return (n > 0 && isFinite(n)) ? n : 700; },
    setPower: function (w) {
      var n = Number(w);
      if (!(n > 0 && isFinite(n))) return false;
      return lsSet(SK.power, n);
    }
  };

  /* ---------- 份量 / 功率换算（与小程序 utils/portions.js 同规则） ---------- */
  var SEASONING = ['盐','糖','生抽','老抽','蚝油','醋','料酒','香油','蜂蜜','白糖','冰糖','胡椒','花椒','孜然','辣椒粉','肉桂粉','淀粉','酵母','泡打粉','豆豉'];
  function isSeasoning(name) {
    return SEASONING.some(function (w) { return String(name).indexOf(w) >= 0; });
  }
  function scaleIngredients(ingredients, servings) {
    var n = Math.max(1, Math.min(4, Number(servings) || 1));
    return (ingredients || []).map(function (it) {
      var scaled = it.grams * n;
      var seasoning = isSeasoning(it.name);
      return {
        name: it.name,
        grams: seasoning ? Math.round(scaled * 10) / 10 : Math.round(scaled),
        seasoning: seasoning
      };
    });
  }
  function suggestMinutes(base, servings) {
    var n = Math.max(1, Math.min(4, Number(servings) || 1));
    var f = { 1: 1, 2: 1.5, 3: 1.9, 4: 2.3 };
    return Math.round(Number(base) * (f[n] || 1) * 2) / 2;
  }
  function adjustMinutes(base, power, servings) {
    var p = Number(power) > 0 ? Number(power) : 700;
    var m = suggestMinutes(base, servings || 1) * (700 / p);
    return Math.max(0.5, Math.round(m * 2) / 2);
  }

  /* ---------- 食材匹配算法（与小程序 utils/match.js 同规则） ---------- */
  var ALIAS = {
    '洋芋':'土豆','马铃薯':'土豆','番茄':'西红柿','圣女果':'西红柿',
    '鸡胸':'鸡胸肉','鸡腿肉':'鸡腿','五花':'五花肉','里脊':'猪里脊',
    '虾':'基围虾','大虾':'基围虾','蛋':'鸡蛋','纯奶':'牛奶',
    '色拉油':'食用油','菜油':'食用油','香葱':'葱','小葱':'葱','地瓜':'红薯','山芋':'红薯'
  };
  function normalize(name) {
    var s = String(name || '').trim().toLowerCase().replace(/\s+/g, '');
    if (ALIAS[s]) s = ALIAS[s];
    return s.replace(/(一个|一粒|一根|一块|一把|适量|少许|若干|克|g|个|根|块|粒|片|只|条|朵|把)$/g, '');
  }
  function scoreRecipe(recipe, fridge) {
    var set = {};
    (fridge || []).forEach(function (x) { var n = normalize(x); if (n) set[n] = true; });
    var mains = recipe.ingredients.filter(function (it) { return !isSeasoning(it.name); });
    if (!mains.length) return { recipe: recipe, score: 0, matched: [], missing: [], total: 0 };
    var matched = [], missing = [];
    mains.forEach(function (it) {
      var n = normalize(it.name), hit = !!set[n];
      if (!hit) {
        Object.keys(set).some(function (k) {
          if (k.length >= 2 && (k.indexOf(n) >= 0 || n.indexOf(k) >= 0)) { hit = true; return true; }
          return false;
        });
      }
      (hit ? matched : missing).push(it.name);
    });
    var score = missing.length === 0 ? 1 : Math.round(matched.length / mains.length * 100) / 100;
    return { recipe: recipe, score: score, matched: matched, missing: missing, total: mains.length };
  }
  function matchRecipes(fridge, opts) {
    opts = opts || {};
    var pool = (opts.category && opts.category !== 'all')
      ? RECIPES.filter(function (r) { return r.category === opts.category; }) : RECIPES;
    var results = pool.map(function (r) { return scoreRecipe(r, fridge); })
      .filter(function (x) { return opts.includeZero ? x.total > 0 : x.matched.length > 0; });
    results.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.missing.length !== b.missing.length) return a.missing.length - b.missing.length;
      return a.recipe.name.localeCompare(b.recipe.name, 'zh-CN');
    });
    return typeof opts.limit === 'number' ? results.slice(0, opts.limit) : results;
  }

  /* ---------- 查询 ---------- */
  function getById(id) { return INDEX[id] || null; }
  function getByCategory(cat) {
    return (!cat || cat === 'all') ? RECIPES.slice()
      : RECIPES.filter(function (r) { return r.category === cat; });
  }
  function search(kw) {
    var k = String(kw || '').trim().toLowerCase();
    if (!k) return RECIPES.slice();
    return RECIPES.filter(function (r) {
      return r.name.toLowerCase().indexOf(k) >= 0 ||
        r.tags.some(function (t) { return t.toLowerCase().indexOf(k) >= 0; }) ||
        r.ingredients.some(function (it) { return it.name.toLowerCase().indexOf(k) >= 0; });
    });
  }
  function randomByMeal(meal, count) {
    var map = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner' };
    var pool = getByCategory(map[meal] || 'all');
    var n = Math.min(count || 1, pool.length), picked = [], used = {}, guard = 0;
    while (picked.length < n && guard < 999) {
      guard++;
      var i = Math.floor(Math.random() * pool.length);
      if (!used[i]) { used[i] = true; picked.push(pool[i]); }
    }
    return picked;
  }

  global.Core = {
    RECIPES: RECIPES,
    CATEGORIES: D.categories || [],
    POWER: D.power || {},
    store: store,
    isSeasoning: isSeasoning,
    scaleIngredients: scaleIngredients,
    suggestMinutes: suggestMinutes,
    adjustMinutes: adjustMinutes,
    scoreRecipe: scoreRecipe,
    matchRecipes: matchRecipes,
    getById: getById,
    getByCategory: getByCategory,
    search: search,
    randomByMeal: randomByMeal
  };
})(window);
