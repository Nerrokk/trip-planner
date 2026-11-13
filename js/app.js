/* 应用视图与交互 */

import {
  CITIES, CITY_MAP, STYLE_TAGS, AVAILABILITY_OPTIONS, EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_MAP, ITEM_TYPES
} from "./data.js";
import {
  subscribe, getState, currentTrip, currentView, setView, setCurrentTrip,
  me, meId, memberById, cityOf, money, rangeText, countdown, todayISO,
  addDays, fmtDate, weekday, endDateOf, uid, round2, clamp,
  rankedCities, cityInsight, consensusTags, budgetRange, balanceTable,
  expenseStats, settlementPlan, itineraryStats, myBalance,
  toggleCityVote, setDestination, regenerateItinerary, addItineraryItem,
  removeItineraryItem, moveItineraryItem, toggleItemVote, addExpense,
  removeExpense, updateExpense, removeMember, toggleSettled,
  saveMember, joinTrip, createTrip, switchMe, resetDemo,
  updateTripSettings, parseISO, scoreCityForMember,
  decideDestination, reopenDestination, confirmItinerary, isOrganizer,
  setCloudUser, mergeCloudTrips, upsertCloudTrip, dropTripLocal
} from "./store.js";
import {
  cloud, initCloud, fetchCloudTrips, queueCloudSave, subscribeCloudTrip,
  unsubscribeCloudTrip, onCloudStatus, cloudStatusLabel, cloudErrorMessage,
  removeCloudMember, cloudTripPayload
} from "./cloud.js";

/* ---------- 常量与小工具 ---------- */

const VIEWS = [
  { id: "overview", label: "总览", icon: "i-home", desc: "一眼看清这次旅行" },
  { id: "team", label: "组队", icon: "i-users", desc: "把大家拉进同一支队伍" },
  { id: "destinations", label: "目的地", icon: "i-compass", desc: "让分歧变成共识" },
  { id: "itinerary", label: "行程", icon: "i-route", desc: "统一每一个人的期待" },
  { id: "expenses", label: "分摊", icon: "i-wallet", desc: "把钱算得明明白白" }
];

const TYPE_COLORS = {
  spot: "#E4572E", food: "#E9A03B", fun: "#2A9D8F", night: "#6C63C7", transport: "#6B7A8F", stay: "#4C9F70"
};

let activeDay = 1;
let destFilter = "all";
let assistantLog = [];
let pendingConfirm = null;
const syncedHashes = new Map();

function tripHash(trip) {
  try { return JSON.stringify(cloudTripPayload(trip)); } catch (e) { return ""; }
}

function applyRemoteTrip(serverTrip, silent = false) {
  const local = currentTrip();
  if (!local || local.id !== serverTrip.id) {
    upsertCloudTrip(serverTrip);
    syncedHashes.set(serverTrip.id, tripHash(serverTrip));
    render();
    return;
  }
  if ((serverTrip._version || 0) <= (local._version || 0)) return;
  syncedHashes.set(serverTrip.id, tripHash(serverTrip));
  upsertCloudTrip(serverTrip);
  render();
  if (!silent) toast("已同步队友的最新修改");
}

function scheduleCloudSync() {
  const trip = currentTrip();
  if (!cloud.enabled) return;
  if (!trip || !trip.cloud) {
    unsubscribeCloudTrip();
    return;
  }
  if (cloud.status !== "online") return;
  subscribeCloudTrip(trip.id, (remote) => applyRemoteTrip(remote));

  const hash = tripHash(trip);
  if (syncedHashes.get(trip.id) === hash) return;
  syncedHashes.set(trip.id, hash);
  const snapshot = trip;
  queueCloudSave(snapshot, {
    onSaved: (saved) => { snapshot._version = saved._version; },
    onConflict: (server) => {
      if (currentTrip() && currentTrip().id === server.id) {
        applyRemoteTrip(server, true);
        toast("检测到队友更新，已载入最新版本", "warn");
      }
    },
    onError: (error) => {
      syncedHashes.delete(snapshot.id);
      const msg = cloudErrorMessage(error);
      if (msg.includes("不在这个队伍") || msg.includes("not_member")) {
        dropTripLocal(snapshot.id);
        unsubscribeCloudTrip();
        toast("你已被移出这趟旅行", "warn");
        render();
        return;
      }
      toast("云端同步失败：" + msg, "warn");
    }
  });
}

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(str) {
  return String(str == null ? "" : str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

const icon = (name, cls = "") => `<svg class="icon ${cls}" aria-hidden="true"><use href="#${name}"></use></svg>`;

const avatar = (m, size = "") => `<span class="avatar ${size}" style="--c:${m.color}" title="${esc(m.name)}">${esc((m.name || "?").slice(0, 1))}</span>`;

function avatarStack(members, max = 5, size = "") {
  const list = members.slice(0, max);
  const rest = members.length - list.length;
  return `<div class="avatar-stack">${list.map((m) => avatar(m, size)).join("")}${rest > 0 ? `<span class="avatar more ${size}">+${rest}</span>` : ""}</div>`;
}

function toast(msg, type = "ok") {
  const root = $("#toastRoot");
  while (root.children.length >= 2) root.firstElementChild.remove();
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.innerHTML = (type === "ok" ? icon("i-check") : "") + `<span>${esc(msg)}</span>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 260);
  }, 2400);
}

async function copyText(text, msg = "已复制到剪贴板") {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      toast(msg);
    } catch (err) {
      toast("复制失败，请手动选择", "warn");
    }
    ta.remove();
  }
}

function scoreTone(score) {
  if (score >= 82) return "#2A9D8F";
  if (score >= 68) return "#E9A03B";
  return "#B48C7A";
}

function exportExpensesCSV() {
  const trip = currentTrip();
  const rows = [["日期", "支出项目", "分类", "金额（元）", "付款人", "参与人", "备注"]];
  trip.expenses.forEach((e) => {
    const cat = EXPENSE_CATEGORY_MAP[e.category] || EXPENSE_CATEGORY_MAP.other;
    const payer = memberById(trip, e.payerId);
    const names = (e.participants || []).map((id) => memberById(trip, id)?.name).filter(Boolean).join(" / ");
    rows.push([e.date, e.title, cat.name, e.amount, payer?.name || "", names, e.note || ""]);
  });
  const cell = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "同行-" + trip.name.replace(/[\\/:*?"<>|]/g, "") + "-账单.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast("账单已导出为 CSV");
}

const cityMonths = (city) => city.bestMonths.map((m) => m + "月").join(" / ");

function coverArt(city, suffix = "") {
  const [c1, c2] = city?.palette || ["#F6B26B", "#E4572E"];
  const id = "g_" + (city?.id || "x") + suffix;
  return `
  <svg class="cover-art" viewBox="0 0 640 320" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="640" height="320" fill="url(#${id})"/>
    <circle cx="505" cy="88" r="44" fill="#FFF8EC" opacity=".9"/>
    <path d="M-20 236 C110 190 180 252 300 222 C420 192 500 246 660 206 L660 330 L-20 330Z" fill="#FFF8EC" opacity=".18"/>
    <path d="M-20 268 C130 224 220 292 350 254 C480 216 560 282 660 248 L660 330 L-20 330Z" fill="#1C1917" opacity=".16"/>
    <path d="M66 152c58-42 98-30 140-52" stroke="#FFF8EC" stroke-width="3" stroke-dasharray="2 9" opacity=".75" fill="none"/>
    <circle cx="66" cy="152" r="4.5" fill="#FFF8EC"/><circle cx="206" cy="100" r="4.5" fill="#FFF8EC"/>
  </svg>`;
}

/* ---------- 模态框 ---------- */

function openModal(html, opts = {}) {
  const root = $("#modalRoot");
  const card = $("#modalCard");
  card.className = "modal-card " + (opts.size || "");
  card.innerHTML = html;
  root.hidden = false;
  document.body.classList.add("modal-open");
  requestAnimationFrame(() => root.classList.add("open"));
  const first = card.querySelector("input,select,textarea");
  if (first && window.innerWidth > 700) setTimeout(() => first.focus(), 120);
}

function closeModal() {
  const root = $("#modalRoot");
  root.classList.remove("open");
  document.body.classList.remove("modal-open");
  setTimeout(() => { root.hidden = true; $("#modalCard").innerHTML = ""; }, 180);
}

function modalHead(title, sub = "") {
  return `<div class="modal-head">
    <div><h3>${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ""}</div>
    <button class="icon-btn" type="button" data-action="close-modal" aria-label="关闭">${icon("i-close")}</button>
  </div>`;
}

function confirmModal({ title, text, confirmText = "确认", danger = false, onConfirm }) {
  pendingConfirm = onConfirm;
  openModal(`
    ${modalHead(title)}
    <div class="modal-body"><p class="confirm-text">${esc(text)}</p></div>
    <div class="modal-foot">
      <button class="btn ghost" type="button" data-action="close-modal">再想想</button>
      <button class="btn ${danger ? "danger" : "primary"}" type="button" data-action="confirm-yes">${esc(confirmText)}</button>
    </div>
  `, { size: "sm" });
}

/* ---------- 渲染：框架 ---------- */

function pendingPrefs(trip) {
  return trip.members.filter((m) => !m.prefDone);
}

function viewLabel(view, trip) {
  if (view === "destinations") return trip.destinationStatus === "decided" ? "目的地攻略" : "选目的地";
  const meta = VIEWS.find((v) => v.id === view);
  return meta ? meta.label : "总览";
}

function renderNav(trip) {
  const view = currentView();
  const pending = pendingPrefs(trip).length;
  const html = VIEWS.map((v) => {
    const badge = v.id === "team" && pending ? `<span class="nav-badge">${pending}</span>` : "";
    return `<button class="nav-item ${view === v.id ? "active" : ""}" data-view="${v.id}" type="button">
      ${icon(v.icon)}<span>${viewLabel(v.id, trip)}</span>${badge}
    </button>`;
  }).join("");
  const navEl = $("#nav");
  if (navEl.innerHTML !== html) navEl.innerHTML = html;
  const tabHtml = VIEWS.map((v) => `
    <button class="tab-item ${view === v.id ? "active" : ""}" data-view="${v.id}" type="button">
      ${icon(v.icon)}<span>${viewLabel(v.id, trip)}</span>
    </button>`).join("");
  const tabEl = $("#tabbar");
  if (tabEl.innerHTML !== tabHtml) tabEl.innerHTML = tabHtml;
}

function renderTripSwitcher(trip) {
  $("#tripSwitchLabel").textContent = trip.name;
  $("#inviteCodeMini").textContent = trip.inviteCode;
  const menu = $("#tripMenu");
  menu.innerHTML = getState().trips.map((t) => `
    <button class="trip-menu-item ${t.id === trip.id ? "active" : ""}" data-trip="${t.id}" type="button">
      <span>${esc(t.name)}</span>
      <small>${t.members.length} 人 · ${t.days} 天${t.cloud ? " · 云端" : t.demo ? " · 示例" : ""}</small>
    </button>`).join("") + `
    <div class="trip-menu-sep"></div>
    <button class="trip-menu-item action" data-action="open-create" type="button">${icon("i-plus")} 新建一次旅行</button>
    <button class="trip-menu-item action" data-action="open-join" type="button">${icon("i-user-plus")} 用邀请码加入</button>
    <button class="trip-menu-item action" data-action="open-settings" type="button">${icon("i-calendar")} 旅行设置</button>
    <button class="trip-menu-item action" data-action="reset-demo" type="button">${icon("i-close")} 重置演示数据</button>`;
}

function renderMeChip() {
  const m = me();
  if (!m) return;
  $("#meChip").innerHTML = `
    ${avatar(m)}
    <div class="me-text">
      <strong>${esc(m.name)}${m.role === "organizer" ? " · 组织者" : ""}</strong>
      <span>${esc(m.origin || "未填出发地")}${currentTrip().cloud ? " · 云端身份" : ""}</span>
    </div>
    <button class="icon-btn tiny" data-action="open-switch" title="${currentTrip().cloud ? "云端身份不可切换" : "切换演示身份"}" ${currentTrip().cloud ? "disabled style=\"opacity:.35\"" : ""} type="button">${icon("i-chevron")}</button>`;
}

function renderTopbar(trip) {
  const city = trip.destinationId ? cityOf(trip) : null;
  const cd = countdown(trip);
  const topbarHtml = `
    <div class="topbar-left">
      <div class="topbar-title">${viewLabel(currentView(), trip)}</div>
      <button class="topbar-sub topbar-trip-btn" data-action="open-trip-menu" type="button" title="切换旅行"><span class="trip-btn-text">${esc(trip.name)} · ${rangeText(trip)}</span>${icon("i-chevron")}</button>
    </div>
    <div class="topbar-meta">
      <span class="meta-pill">${icon("i-pin")}${city ? esc(city.name) : "目的地待定"}</span>
      <span class="meta-pill hide-sm">${icon("i-calendar")}${rangeText(trip)}</span>
      <span class="meta-pill accent">${cd.label}${cd.value ? " " + cd.value + cd.unit : ""}</span>
    </div>
    <div class="topbar-actions">
      <span class="sync-pill ${cloud.status}" title="${esc(cloud.error || cloudStatusLabel())}"><i></i><span>${cloudStatusLabel()}</span></span>
      <button class="icon-btn mobile-ai" data-action="open-assistant" title="AI 助手" type="button">${icon("i-spark")}</button>
      <button class="btn ghost hide-sm" data-action="open-join" type="button">${icon("i-user-plus")} 加入</button>
      <button class="btn primary" data-action="open-create" type="button">${icon("i-plus")} 新建</button>
    </div>`;
  const topbarEl = $("#topbar");
  if (topbarEl.innerHTML !== topbarHtml) topbarEl.innerHTML = topbarHtml;
}

function render(trip) {
  trip = trip || currentTrip();
  if (activeDay > trip.days) activeDay = trip.days;
  if (activeDay < 1) activeDay = 1;
  renderNav(trip);
  renderTripSwitcher(trip);
  renderMeChip();
  renderTopbar(trip);
  const view = $("#view");
  view.innerHTML = renderView(trip);
  view.classList.remove("enter");
  void view.offsetWidth;
  view.classList.add("enter");
  document.title = trip.name + " · 同行";
  const m = me();
  if (m) $("#meChip").setAttribute("title", "当前身份：" + m.name);
  scheduleCloudSync();
}

function renderView(trip) {
  switch (currentView()) {
    case "team": return viewTeam(trip);
    case "destinations": return trip.destinationStatus === "decided" ? viewDestinationGuide(trip) : viewDestinations(trip);
    case "itinerary": return viewItinerary(trip);
    case "expenses": return viewExpenses(trip);
    default: return viewOverview(trip);
  }
}

/* ---------- 总览 ---------- */

function nextStepInfo(trip) {
  const pending = pendingPrefs(trip);
  const itin = itineraryStats(trip);
  const transfers = settlementPlan(trip);
  const settledSet = new Set(trip.settledKeys || []);
  const settledCount = transfers.filter((t) => settledSet.has(t.key)).length;

  if (!me()?.prefDone) {
    return { eyebrow: "下一步", title: "先花 1 分钟填偏好", sub: "你的预算、风格和心愿会直接影响目的地推荐和行程安排。", label: "填我的偏好", action: "open-pref" };
  }
  if (trip.destinationStatus !== "decided") {
    if (pending.length) {
      return { eyebrow: "下一步", title: `还有 ${pending.length} 位队友没填偏好`, sub: "把邀请链接发到群里，人齐了目的地和行程才更准。", label: "复制邀请链接", action: "copy-invite-link" };
    }
    return { eyebrow: "下一步", title: "目的地还没定", sub: "看看大家的投票和匹配度，组织者确认后锁定。", label: "去选目的地", view: "destinations" };
  }
  if (!trip.itineraryConfirmed) {
    if (!itin.items) {
      return isOrganizer(trip)
        ? { eyebrow: "下一步", title: "目的地定了，开始排行程", sub: "让 AI 生成一版草稿，或手动加第一项。", label: "去排行程", view: "itinerary" }
        : { eyebrow: "下一步", title: "等组织者排出第一版", sub: "你可以先去行程页手动加一项，或者等组织者生成草稿。", label: "去行程页", view: "itinerary" };
    }
    return isOrganizer(trip)
      ? { eyebrow: "下一步", title: "行程草稿已生成，等你们确认", sub: `${itin.items} 项安排，确认后队友就知道最终版。`, label: "查看并确认", view: "itinerary" }
      : { eyebrow: "下一步", title: "行程草稿已生成，等组织者确认", sub: `${itin.items} 项安排，确认后就是最终版。`, label: "查看行程", view: "itinerary" };
  }
  if (!trip.expenses.length) {
    return { eyebrow: "下一步", title: "还没有账目", sub: "第一笔可以从住宿或车票开始，之后自动算出谁该给谁钱。", label: "记第一笔", action: "open-expense" };
  }
  if (transfers.length && settledCount < transfers.length) {
    return { eyebrow: "下一步", title: `还有 ${transfers.length - settledCount} 笔转账`, sub: "按最少转账次数算好的方案，转完点一下标记。", label: "去结算", view: "expenses" };
  }
  if (pending.length) {
    return { eyebrow: "下一步", title: `还有 ${pending.length} 位队友没填偏好`, sub: "行程和账目都齐了，可以提醒他们补上偏好留个纪念。", label: "复制邀请链接", action: "copy-invite-link" };
  }
  return { eyebrow: "下一步", title: "都安排好了，准备出发", sub: "把邀请链接再发一次，确认每个人都知道最终行程。", label: "复制邀请链接", action: "copy-invite-link" };
}

function currentStepView(trip) {
  const pending = pendingPrefs(trip).length;
  const itin = itineraryStats(trip);
  const transfers = settlementPlan(trip);
  const settledSet = new Set(trip.settledKeys || []);
  const settledCount = transfers.filter((t) => settledSet.has(t.key)).length;

  if (!me()?.prefDone) return "team";
  if (trip.destinationStatus !== "decided") return pending ? "team" : "destinations";
  if (!trip.itineraryConfirmed) return "itinerary";
  if (!trip.expenses.length) return "expenses";
  if (transfers.length && settledCount < transfers.length) return "expenses";
  return pending ? "team" : "";
}

function viewOverview(trip) {
  const city = trip.destinationId ? cityOf(trip) : null;
  const cd = countdown(trip);
  const ranked = rankedCities(trip);
  const top = ranked[0];
  const prefs = trip.members.filter((m) => m.prefDone);
  const pending = trip.members.length - prefs.length;
  const stats = expenseStats(trip);
  const perPerson = trip.members.length ? stats.total / trip.members.length : 0;
  const itin = itineraryStats(trip);
  const budget = trip.budgetPerPerson || 0;
  const budgetActualPct = budget ? Math.round((perPerson / budget) * 100) : 0;
  const topVoters = top.voters;
  const day1 = (trip.itinerary[1] || []).slice(0, 3);
  const tags = consensusTags(trip).slice(0, 8);
  const br = budgetRange(trip);
  const uniqueVoters = new Set(trip.candidates.flatMap((c) => c.votes));
  const votedCount = uniqueVoters.size;
  const transfers = settlementPlan(trip);
  const settledSet = new Set(trip.settledKeys || []);
  const settledCount = transfers.filter((t) => settledSet.has(t.key)).length;
  const destinationDecided = trip.destinationStatus === "decided";
  const next = nextStepInfo(trip);
  const heroCta = !city
    ? { view: "destinations", label: "去选目的地" }
    : itin.items
      ? { view: "itinerary", label: "看行程" }
      : { view: "itinerary", label: isOrganizer(trip) ? "开始排行程" : "看行程" };
  const currentStep = currentStepView(trip);
  const steps = [
    { title: "收齐偏好", desc: `${prefs.length}/${trip.members.length} 人已填`, done: prefs.length === trip.members.length, view: "team" },
    { title: destinationDecided ? "目的地已定" : "一起定目的地", desc: destinationDecided ? (city ? city.name : "已确认") : `${votedCount}/${trip.members.length} 人已投票`, done: destinationDecided, view: "destinations" },
    { title: "确认行程", desc: itin.items ? (trip.itineraryConfirmed ? `${itin.items} 项 · 已确认` : `${itin.items} 项 · 待确认`) : "待生成", done: Boolean(trip.itineraryConfirmed && itin.items), view: "itinerary" },
    { title: "费用结清", desc: trip.expenses.length ? (transfers.length ? `${settledCount}/${transfers.length} 笔已转账` : "账目已平") : "还没有账目", done: trip.expenses.length > 0 && (transfers.length === 0 || settledCount === transfers.length), view: "expenses" }
  ];

  return `
    <section class="hero">
      <div class="hero-art">${city ? coverArt(city) : coverArt({ palette: ["#E9B44C", "#8D5B4C"] }, "_hero")}</div>
      <div class="hero-inner">
        <div class="hero-main">
          <div class="hero-eyebrow">${icon("i-spark")} 毕业旅行 · 拼团计划${trip.demo ? `<span class="demo-pill">示例旅行</span>` : ""}</div>
          <h1>${esc(trip.name)}</h1>
          <div class="hero-meta">
            <span>${icon("i-pin")}${city ? esc(city.name) + " · " + esc(city.region) : "目的地还没定"}</span>
            <span>${icon("i-calendar")}${rangeText(trip)} · ${trip.days} 天</span>
          </div>
          <div class="hero-foot">
            ${avatarStack(trip.members, 6)}
            <span class="hero-people">${trip.members.length} 人已组队${pending ? ` · ${pending} 人待填偏好` : " · 偏好已齐"}</span>
            <div class="hero-btns">
              <button class="btn light" data-view="${heroCta.view}" type="button">${heroCta.label} ${icon("i-arrow")}</button>
              <button class="btn glass" data-action="copy-invite" type="button">${icon("i-copy")} 邀请码 ${trip.inviteCode}</button>
            </div>
          </div>
        </div>
        <div class="hero-side">
          <div class="countdown-card">
            <span>${cd.label}</span>
            <strong>${cd.value || "—"}${cd.unit}</strong>
            <small>${cd.state === "before" ? "准备好出发了吗" : cd.state === "during" ? "正在路上" : "愿回忆常新"}</small>
          </div>
          <button class="btn glass full" data-action="open-pref" type="button">${pending && !me()?.prefDone ? "先填我的偏好" : "更新我的偏好"}</button>
        </div>
      </div>
    </section>

    ${trip.demo ? `<div class="demo-strip"><span>${icon("i-spark")} 这是示例旅行，所有数据都可以随意体验。</span><button class="btn ghost sm" data-action="open-create" type="button">创建我的旅行</button></div>` : ""}

    <section class="next-action">
      <div class="next-action-copy">
        <div class="eyebrow">${next.eyebrow}</div>
        <h3>${esc(next.title)}</h3>
        <p>${esc(next.sub)}</p>
      </div>
      ${next.view
        ? `<button class="btn primary" data-view="${next.view}" type="button">${esc(next.label)} ${icon("i-arrow")}</button>`
        : `<button class="btn primary" data-action="${next.action}" type="button">${esc(next.label)} ${icon("i-arrow")}</button>`}
    </section>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-top"><span>队伍成色</span><span class="stat-tag">${prefs.length}/${trip.members.length}</span></div>
        <div class="stat-value">${prefs.length}<small> 人已填偏好</small></div>
        <div class="mini-bar"><i style="width:${trip.members.length ? (prefs.length / trip.members.length) * 100 : 0}%"></i></div>
        <p>${pending ? "还差 " + pending + " 人，去提醒一下 TA" : "全员到齐，可以定案了"}</p>
      </div>
      <div class="stat-card">
        <div class="stat-top"><span>预算使用</span><span class="stat-tag">已记账 ${money(perPerson)} / 人</span></div>
        <div class="stat-value">${budgetActualPct}<small>%</small></div>
        <div class="mini-bar ${budgetActualPct > 100 ? "warn" : ""}"><i style="width:${Math.min(100, budgetActualPct)}%"></i></div>
        <p>行程预计 ${money(itin.cost)} / 人 · 预算 ${money(budget)}</p>
      </div>
      <div class="stat-card">
        <div class="stat-top"><span>目的地</span><span class="stat-tag">${destinationDecided ? "已确认" : votedCount + " 人投票"}</span></div>
        <div class="stat-value">${destinationDecided && city ? esc(city.name) : "待定"}${destinationDecided ? "" : `<small> ${votedCount}/${trip.members.length}</small>`}</div>
        <div class="mini-bar teal"><i style="width:${destinationDecided ? 100 : (trip.members.length ? (votedCount / trip.members.length) * 100 : 0)}%"></i></div>
        <p>${destinationDecided ? esc(trip.destinationDecidedBy || "组织者") + " 确认" + (votedCount ? " · " + votedCount + " 人投过票" : "") : "组织者确认后锁定"}</p>
      </div>
    </div>

    <section class="next-steps">
      <div class="next-head">
        <span class="next-label">行动清单</span>
        <p>${steps.filter((s) => s.done).length}/4 已完成</p>
      </div>
      <div class="step-track">
        ${steps.map((s, i) => `<button class="step ${s.done ? "done" : ""} ${s.view === currentStep ? "current" : ""}" data-view="${s.view}" type="button">
          <span class="step-dot">${s.done ? icon("i-check") : i + 1}</span>
          <span class="step-text"><strong>${s.title}</strong><small>${s.desc}</small></span>
        </button>`).join("")}
      </div>
    </section>

    <div class="overview-grid">
      ${destinationDecided && city ? `
      <section class="panel recommend">
        <div class="panel-head">
          <div>
            <div class="eyebrow">${icon("i-pin")} 目的地已定</div>
            <h3>${esc(city.name)} <span class="score-pill" style="--tone:#2A9D8F">已确认</span></h3>
          </div>
          <button class="link-btn" data-view="destinations" type="button">目的地攻略 ${icon("i-arrow")}</button>
        </div>
        <p class="panel-sub">${esc(city.tagline)}</p>
        <ul class="reason-list">
          <li>${icon("i-check")}${esc(trip.destinationDecidedBy || "组织者")} 已确认，${rangeText(trip)} 出发</li>
          <li>${icon("i-check")}${trip.itineraryConfirmed ? "行程已确认，" + itin.items + " 项安排" : itin.items ? "行程草稿待确认，" + itin.items + " 项安排" : isOrganizer(trip) ? "还没有行程，去生成第一版" : "还没有行程，等组织者生成第一版"}</li>
          <li>${icon("i-check")}${votedCount ? votedCount + " 人参与过投票" : "创建时直接确定"} · 人均预算 ${money(budget)}</li>
        </ul>
        <div class="recommend-foot">
          <div class="vote-inline">${avatarStack(trip.members, 5, "sm")}<span>${trip.members.length} 人组队</span></div>
          <div class="row-btns">
            <button class="btn ghost sm" data-view="destinations" type="button">查看攻略</button>
            <button class="btn primary sm" data-view="itinerary" type="button">看行程</button>
          </div>
        </div>
      </section>
      ` : !prefs.length ? `
      <section class="panel recommend">
        <div class="panel-head">
          <div><div class="eyebrow">${icon("i-spark")} 目的地共识</div><h3>先收齐偏好，再推荐</h3></div>
          <button class="link-btn" data-view="destinations" type="button">看候选 ${icon("i-arrow")}</button>
        </div>
        <p class="panel-sub">现在还差 ${pending} 人填偏好。填完后会按预算、风格、心愿和季节计算匹配度。</p>
        <div class="recommend-foot">
          <div class="vote-inline"><span>${votedCount} 人投过票</span></div>
          <div class="row-btns">
            <button class="btn ghost sm" data-action="open-pref" type="button">填我的偏好</button>
            <button class="btn primary sm" data-view="destinations" type="button">看候选</button>
          </div>
        </div>
      </section>
      ` : `
      <section class="panel recommend">
        <div class="panel-head">
          <div>
            <div class="eyebrow">${icon("i-spark")} AI 推荐</div>
            <h3>${esc(top.city.name)} <span class="score-pill" style="--tone:${scoreTone(top.score)}">匹配 ${top.score}</span></h3>
          </div>
          <button class="link-btn" data-view="destinations" type="button">全部候选 ${icon("i-arrow")}</button>
        </div>
        <p class="panel-sub">${esc(top.city.tagline)}</p>
        <ul class="reason-list">${top.reasons.slice(0, 3).map((r) => `<li>${icon("i-check")}${esc(r)}</li>`).join("")}</ul>
        <div class="recommend-foot">
          <div class="vote-inline">${avatarStack(topVoters, 5, "sm")}<span>${topVoters.length} 人投票</span></div>
          <div class="row-btns">
            <button class="btn ghost sm" data-action="vote-city" data-city="${top.city.id}" type="button">${top.votedByMe ? "取消投票" : "投它一票"}</button>
            ${isOrganizer(trip)
              ? `<button class="btn primary sm" data-action="set-dest" data-city="${top.city.id}" type="button">确认为目的地</button>`
              : `<span class="muted small">等组织者确认</span>`}
          </div>
        </div>
      </section>
      `}

      <section class="panel">
        <div class="panel-head">
          <div><div class="eyebrow">${icon("i-route")} 行程速览</div><h3>Day 1 · 出发</h3></div>
          <button class="link-btn" data-view="itinerary" type="button">完整行程 ${icon("i-arrow")}</button>
        </div>
        ${day1.length ? `<div class="mini-timeline">${day1.map((i) => `
          <div class="mini-item">
            <span class="mini-time">${esc(i.time)}</span>
            <span class="mini-dot" style="background:${TYPE_COLORS[i.type] || "#E4572E"}"></span>
            <div><strong>${esc(i.title)}</strong><small>${esc(i.place || "自由活动")}${i.cost ? " · " + money(i.cost) + "/人" : ""}</small></div>
          </div>`).join("")}</div>` : `<div class="empty sm"><p>${city ? (isOrganizer(trip) ? "还没有行程，去生成第一版草稿，或手动加一项。" : "还没有行程，等组织者生成第一版，或你先手动加一项。") : "还没有行程，先定目的地，再开始排。"}</p><button class="btn ghost sm" data-view="${city ? "itinerary" : "destinations"}" type="button">${city ? "去行程页" : "去选目的地"}</button></div>`}
      </section>

      <section class="panel">
        <div class="panel-head"><div><div class="eyebrow">${icon("i-users")} 组内共识</div><h3>我们的共同点</h3></div><button class="link-btn" data-view="team" type="button">队伍 ${icon("i-arrow")}</button></div>
        <div class="budget-range">
          ${br ? `<div class="budget-range-labels"><span>最低 ${money(br.min)}</span><span>中位 ${money(br.median)}</span><span>最高 ${money(br.max)}</span></div>
          <div class="budget-track"><i></i><b style="left:${br.max ? ((br.median - br.min) / (br.max - br.min || 1)) * 100 : 50}%"></b></div>` : `<p class="panel-sub">等大家填完偏好后，这里会显示预算交集</p>`}
        </div>
        <div class="tag-cloud">${tags.map((t) => `<span class="tag-pill">${esc(t.tag)}<em>${t.n}</em></span>`).join("") || `<span class="muted">还没有人填偏好</span>`}</div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><div class="eyebrow">${icon("i-clock")} 最近动态</div><h3>队伍在发生什么</h3></div></div>
        <div class="activity-list">
          ${(trip.activity || []).slice(0, 5).map((a) => `<div class="activity"><span class="act-dot ${a.kind}"></span><p>${esc(a.text)}</p><time>${timeAgo(a.at)}</time></div>`).join("")}
        </div>
      </section>
    </div>
  `;
}

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return min + " 分钟前";
  const h = Math.floor(min / 60);
  if (h < 24) return h + " 小时前";
  return Math.floor(h / 24) + " 天前";
}

/* ---------- 组队 ---------- */

function memberCard(trip, m) {
  const isMe = m.id === meId();
  return `
    <article class="member-card ${m.prefDone ? "" : "incomplete"} ${isMe ? "is-me" : ""}" data-action="open-member" data-id="${m.id}">
      <div class="member-top">
        ${avatar(m, "lg")}
        <div class="member-name">
          <strong>${esc(m.name)}${isMe ? '<em class="me-tag">我</em>' : ""}</strong>
          <span>${m.role === "organizer" ? "组织者" : "队员"} · ${esc(m.origin || "出发地待填")}</span>
        </div>
        <span class="pref-pill ${m.prefDone ? "done" : "wait"}">${m.prefDone ? "偏好已填" : "待填偏好"}</span>
      </div>
      <div class="member-metrics">
        <div><span>预算</span><strong>${m.budget ? money(m.budget) : "—"}</strong></div>
        <div><span>时间</span><strong>${esc(m.availability || "待定")}</strong></div>
      </div>
      <div class="member-tags">${(m.styles || []).length ? m.styles.map((s) => `<span class="tag-pill sm">${esc(s)}</span>`).join("") : `<span class="muted small">还没有选择旅行风格</span>`}</div>
      ${m.note ? `<p class="member-note">“${esc(m.note)}”</p>` : ""}
      <div class="member-foot">
        <span>${m.prefDone ? "匹配计算已纳入" : "填写后才能参与匹配"}</span>
        <span class="link">${isMe ? "编辑" : "查看"} ${icon("i-arrow")}</span>
      </div>
    </article>`;
}

function viewTeam(trip) {
  const prefs = trip.members.filter((m) => m.prefDone);
  const pending = pendingPrefs(trip);
  const br = budgetRange(trip);
  const tags = consensusTags(trip);
  const fullTime = trip.members.filter((m) => m.availability === "全程参与").length;
  return `
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon("i-users")} 组队中</div>
        <h2>把散落的我们，拼成一支队伍</h2>
        <p>${trip.members.length} 位同学 · ${prefs.length} 人已填偏好 · ${pending.length ? pending.length + " 人待补" : "全员就位"}</p>
      </div>
      <div class="page-actions">
        <button class="btn ghost" data-action="open-join" type="button">${icon("i-user-plus")} 加入旅行</button>
        <button class="btn primary" data-action="open-pref" type="button">${icon("i-check")} 填写我的偏好</button>
      </div>
    </div>

    <section class="invite-banner">
      <div class="invite-main">
        <div class="invite-label">专属邀请码</div>
        <div class="invite-code" data-action="copy-invite">${trip.inviteCode}<button class="icon-btn" type="button" data-action="copy-invite" title="复制邀请码">${icon("i-copy")}</button></div>
        <p>同学打开邀请链接，或输入邀请码 → 填写偏好，就能自动进入同一支队伍。</p>
      </div>
      <div class="invite-actions">
        <button class="btn light" data-action="share-invite" type="button">${icon("i-share")} 分享给同学</button>
        <button class="btn glass" data-action="copy-invite-link" type="button">${icon("i-copy")} 复制邀请链接</button>
        <div class="invite-note">${pending.length ? pending.map((m) => esc(m.name)).join("、") + " 还没填偏好" : "所有成员的偏好都已收集完成"}</div>
      </div>
    </section>

    <div class="team-grid">
      ${trip.members.map((m) => memberCard(trip, m)).join("")}
      <button class="member-card add-card" data-action="open-join" type="button">
        <div class="add-icon">${icon("i-user-plus")}</div>
        <strong>邀请一位同学</strong>
        <span>分享邀请码，一起出发</span>
      </button>
    </div>

    <div class="consensus-grid">
      <section class="panel">
        <div class="eyebrow">预算交集</div>
        ${br ? `<h3>${money(br.min)} — ${money(br.max)}</h3>
        <p class="panel-sub">中位数 ${money(br.median)}，建议把人均控制在 ${money(br.median)} 以内</p>
        <div class="budget-track big"><i style="left:0;width:100%"></i><b style="left:${br.max ? ((br.median - br.min) / (br.max - br.min || 1)) * 100 : 50}%"></b></div>
        <div class="budget-scale"><span>${money(br.min)}</span><span>${money(br.median)}</span><span>${money(br.max)}</span></div>` : `<h3>暂无数据</h3>
        <p class="panel-sub">等大家填完偏好，就能算出预算交集</p>`}
      </section>
      <section class="panel">
        <div class="eyebrow">旅行风格</div>
        <h3>我们偏爱什么</h3>
        <div class="tag-cloud">${tags.length ? tags.map((t) => `<span class="tag-pill">${esc(t.tag)}<em>${t.n}</em></span>`).join("") : `<span class="muted">暂时没有数据</span>`}</div>
      </section>
      <section class="panel">
        <div class="eyebrow">时间协调</div>
        <h3>${fullTime} / ${trip.members.length} 人全程参与</h3>
        <div class="avail-list">
          ${AVAILABILITY_OPTIONS.map((opt) => {
            const list = trip.members.filter((m) => m.availability === opt);
            if (!list.length) return "";
            return `<div class="avail-row"><span>${esc(opt)}</span><div>${list.map((m) => avatar(m, "xs")).join("")}</div><em>${list.length} 人</em></div>`;
          }).join("")}
        </div>
      </section>
    </div>
  `;
}

/* ---------- 目的地 ---------- */

function cityCard(insight, trip) {
  const { city, score, voters, votedByMe, reasons } = insight;
  const isDest = trip.destinationId === city.id;
  const hasScore = score != null;
  const canManage = isOrganizer(trip);
  return `
    <article class="city-card ${isDest ? "is-dest" : ""}">
      <div class="city-cover">
        ${coverArt(city, "_card_" + city.id)}
        ${isDest ? `<span class="dest-badge">${icon("i-pin")} 当前目的地</span>` : ""}
        <div class="score-ring ${hasScore ? "" : "neutral"}" style="--p:${hasScore ? score : 0};--tone:${hasScore ? scoreTone(score) : "#B9AB9A"}"><span>${hasScore ? score : "—"}</span><small>${hasScore ? "匹配" : "待评估"}</small></div>
      </div>
      <div class="city-body">
        <div class="city-head">
          <div><h3>${esc(city.name)}</h3><span>${esc(city.region)}</span></div>
        </div>
        <p class="city-tagline">${esc(city.tagline)}</p>
        <div class="tag-cloud tight">${city.tags.map((t) => `<span class="tag-pill sm">${esc(t)}</span>`).join("")}</div>
        <div class="city-facts">
          <span>${icon("i-wallet")} 人均约 ${money(city.avgCost)}</span>
          <span>${icon("i-calendar")} 最佳 ${city.bestMonths[0]}—${city.bestMonths[city.bestMonths.length - 1]} 月</span>
        </div>
        <div class="city-reason">${icon("i-spark")} ${esc(reasons[0] || "等待更多偏好数据")}</div>
        <div class="city-foot">
          <div class="vote-inline">${voters.length ? avatarStack(voters, 4, "xs") : `<span class="muted small">还没有人投票</span>`}<span>${voters.length} 票</span></div>
          <div class="row-btns">
            <button class="btn tiny ${votedByMe ? "voted" : "ghost"}" data-action="vote-city" data-city="${city.id}" type="button" ${isDest ? "disabled" : ""}>${votedByMe ? "已投票" : "投票"}</button>
            ${canManage ? `<button class="btn tiny ${isDest ? "ghost" : "primary"}" data-action="set-dest" data-city="${city.id}" type="button" ${isDest ? "disabled" : ""}>${isDest ? "已定" : "设为目的地"}</button>` : ""}
          </div>
        </div>
      </div>
    </article>`;
}

function viewDestinations(trip) {
  const all = rankedCities(trip);
  const list = destFilter === "all" ? all : all.filter((i) => i.city.tags.includes(destFilter));
  const top = all[0];
  const prefs = trip.members.filter((m) => m.prefDone);
  const votedCount = new Set(trip.candidates.flatMap((c) => c.votes)).size;
  const canManage = isOrganizer(trip);
  const hasPrefs = prefs.length > 0;
  const topVoters = top.voters;

  return `
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon("i-compass")} 目的地共识</div>
        <h2>一起决定，去哪儿都行</h2>
        <p>${CITIES.length} 个候选城市 · ${votedCount}/${trip.members.length} 人已投票 · ${prefs.length}/${trip.members.length} 人已填偏好</p>
      </div>
      <div class="page-actions">
        <button class="btn ghost" data-action="open-pref" type="button">改我的偏好</button>
      </div>
    </div>

    ${hasPrefs ? `
      <section class="ai-banner">
        <div class="ai-glow"></div>
        <div class="ai-content">
          <div class="ai-label">${icon("i-spark")} 基于 ${prefs.length} 位成员的偏好</div>
          <h2>${esc(top.city.name)}<span class="ai-score">${top.score}<small> 匹配度</small></span></h2>
          <p>${esc(top.city.tagline)}</p>
          <ul class="reason-list light">${top.reasons.slice(0, 3).map((r) => `<li>${icon("i-check")}${esc(r)}</li>`).join("")}</ul>
          <div class="ai-actions">
            ${canManage
              ? `<button class="btn light" data-action="set-dest" data-city="${top.city.id}" type="button">确认为目的地</button>`
              : `<button class="btn light" data-action="vote-city" data-city="${top.city.id}" type="button">${top.votedByMe ? "已投票" : "投它一票"}</button>`}
            <div class="vote-inline light">${avatarStack(topVoters, 5, "sm")}<span>${topVoters.length} 人已投票</span></div>
          </div>
          ${canManage
            ? `<p class="ai-note">确认后锁定，原行程会清空并等待重新生成。</p>`
            : `<p class="ai-note">投票是参考，最终由组织者确认后锁定。</p>`}
        </div>
        <div class="ai-stamp">
          <span>已投票</span>
          <strong>${votedCount}/${trip.members.length}</strong>
          <span>${canManage ? "确认后锁定" : "等组织者"}</span>
        </div>
      </section>
    ` : `
      <section class="panel collect-banner">
        <div class="eyebrow">还差一步</div>
        <h3>先收齐大家的偏好</h3>
        <p>预算、风格和心愿填完后，匹配度才有参考价值。现在 ${prefs.length}/${trip.members.length} 人填了偏好，${votedCount}/${trip.members.length} 人投过票。</p>
        <div class="row-btns">
          <button class="btn primary sm" data-action="open-pref" type="button">填我的偏好</button>
          <button class="btn ghost sm" data-action="copy-invite-link" type="button">邀请队友</button>
        </div>
      </section>
    `}

    <div class="filter-row">
      <span class="filter-label">${icon("i-filter")} 按风格筛选</span>
      <button class="chip ${destFilter === "all" ? "active" : ""}" data-action="filter-dest" data-tag="all" type="button">全部</button>
      ${STYLE_TAGS.map((t) => `<button class="chip ${destFilter === t ? "active" : ""}" data-action="filter-dest" data-tag="${t}" type="button">${t}</button>`).join("")}
    </div>

    <div class="city-grid">
      ${list.length ? list.map((ins) => cityCard(ins, trip)).join("") : `<div class="empty"><p>没有符合「${esc(destFilter)}」的目的地，试试别的风格。</p></div>`}
    </div>
  `;
}

function viewDestinationGuide(trip) {
  const city = cityOf(trip);
  const prefs = trip.members.filter((m) => m.prefDone);
  const members = trip.members.length;
  const votedCount = new Set(trip.candidates.flatMap((c) => c.votes)).size;
  const canManage = isOrganizer(trip);
  const itin = itineraryStats(trip);
  const month = parseISO(trip.startDate).getMonth() + 1;
  const inSeason = city.bestMonths.includes(month);
  const confirmed = trip.itineraryConfirmed && itin.items > 0;
  const other = rankedCities(trip).filter((x) => x.city.id !== city.id && x.voters.length).slice(0, 3);

  return `
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon("i-pin")} 目的地已定</div>
        <h2>${esc(city.name)} · ${esc(city.tagline)}</h2>
        <p>${esc(trip.destinationDecidedBy || "组织者")} 确认 · ${rangeText(trip)} · ${trip.days} 天 · ${prefs.length}/${members} 人已填偏好</p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-view="itinerary" type="button">${icon("i-route")} ${itin.items ? "查看行程" : canManage ? "去生成行程" : "去行程页"}</button>
        ${canManage ? `<button class="btn ghost" data-action="reopen-destination" type="button">重新讨论</button>` : ""}
      </div>
    </div>

    <section class="dest-guide">
      <div class="dest-guide-art">${coverArt(city, "_guide")}</div>
      <div class="dest-guide-body">
        <div class="tag-cloud tight">${city.tags.map((t) => `<span class="tag-pill sm">${esc(t)}</span>`).join("")}</div>
        <h3>${esc(city.tagline)}</h3>
        <div class="city-facts">
          <span>${icon("i-wallet")} 人均约 ${money(city.avgCost)}</span>
          <span>${icon("i-calendar")} 最佳 ${city.bestMonths[0]}—${city.bestMonths[city.bestMonths.length - 1]} 月</span>
          <span>${icon("i-clock")} ${trip.days} 天</span>
        </div>
        <p class="panel-sub">${inSeason ? month + " 月正值最佳旅行季，天气和价格都相对友好。" : month + " 月不在最佳季节，出发前记得看天气和价格。"}</p>
      </div>
    </section>

    <div class="stat-grid">
      <div class="stat-card"><div class="stat-top"><span>人均预估</span></div><div class="stat-value">${money(city.avgCost)}</div><p>不含往返大交通</p></div>
      <div class="stat-card"><div class="stat-top"><span>投票参与</span></div><div class="stat-value">${votedCount}<small> / ${members} 人</small></div><p>${trip.destinationMode === "known" ? "创建时已确定目的地" : "组织者确认后锁定"}</p></div>
      <div class="stat-card"><div class="stat-top"><span>行程状态</span></div><div class="stat-value">${confirmed ? "已确认" : itin.items ? "待确认" : "待生成"}</div><p>${itin.items} 项安排 · 预计 ${money(itin.cost)}/人</p></div>
    </div>

    <div class="overview-grid">
      <section class="panel">
        <div class="panel-head"><div><div class="eyebrow">出发前</div><h3>接下来做什么</h3></div></div>
        <ul class="tip-list">
          <li>${prefs.length < members ? `还有 ${members - prefs.length} 人没填偏好，去催一催` : "偏好已收齐，可以按大家的口味排行程"}</li>
          <li>${confirmed ? "行程已确认，出发前再对一遍时间" : itin.items ? "行程还是草稿，确认后队友才知道最终版" : canManage ? "还没有行程，先让 AI 生成一版草稿" : "还没有行程，等组织者生成第一版"}</li>
          <li>${trip.expenses.length ? "已记 " + trip.expenses.length + " 笔账，出发前把预算再对一遍" : "还没有账目，第一笔可以从住宿或车票开始"}</li>
        </ul>
        <div class="row-btns">
          <button class="btn primary sm" data-view="itinerary" type="button">去行程页</button>
          <button class="btn ghost sm" data-action="open-expense" type="button">记一笔</button>
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><div class="eyebrow">投票回顾</div><h3>大家还想去</h3></div></div>
        ${other.length ? other.map((x) => `<div class="guide-other"><span>${esc(x.city.name)}</span><small>${x.voters.length} 票 · 人均约 ${money(x.city.avgCost)}</small></div>`).join("") : `<p class="panel-sub">没有其他城市获得投票。</p>`}
      </section>
    </div>
  `;
}

/* ---------- 行程 ---------- */

function viewItinerary(trip) {
  const city = trip.destinationId ? cityOf(trip) : null;
  const itin = itineraryStats(trip);
  const dayItems = trip.itinerary[activeDay] || [];
  const dayDate = addDays(trip.startDate, activeDay - 1);
  const perPersonBudget = trip.budgetPerPerson || 0;
  const pct = perPersonBudget ? Math.min(100, Math.round((itin.cost / perPersonBudget) * 100)) : 0;
  const voterIds = new Set(dayItems.flatMap((i) => i.votes || []));
  const canManage = isOrganizer(trip);
  const hasItems = itin.items > 0;
  const confirmed = Boolean(trip.itineraryConfirmed && hasItems);

  const actions = [];
  if (!city) {
    actions.push(`<button class="btn primary" data-view="destinations" type="button">${icon("i-pin")} 先去选目的地</button>`);
  } else if (!hasItems) {
    if (canManage) actions.push(`<button class="btn primary" data-action="regen-itinerary" type="button">${icon("i-spark")} AI 生成草稿</button>`);
    else actions.push(`<span class="pill">等待组织者生成</span>`);
    actions.push(`<button class="btn ghost" data-action="open-add-item" type="button">${icon("i-plus")} 手动添加</button>`);
  } else {
    if (confirmed) actions.push(`<span class="pill ok">行程已确认</span>`);
    else if (canManage) actions.push(`<button class="btn primary" data-action="confirm-itinerary" type="button">${icon("i-check")} 确认行程</button>`);
    else actions.push(`<span class="pill">等待组织者确认</span>`);
    if (canManage) actions.push(`<button class="btn ghost" data-action="regen-itinerary" type="button">重新生成</button>`);
    actions.push(`<button class="btn ghost" data-action="open-add-item" type="button">${icon("i-plus")} 加一项</button>`);
  }

  return `
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon("i-route")} 统一行程</div>
        <h2>${city ? esc(city.name) : "目的地待定"} · ${trip.days} 天</h2>
        <p>${rangeText(trip)} · ${itin.items} 个安排 · 行程预计人均 ${money(itin.cost)}</p>
      </div>
      <div class="page-actions">${actions.join("")}</div>
    </div>

    ${!city
      ? `<div class="status-banner warn"><span>目的地还没定，定完才能生成行程。</span><button class="link-btn" data-view="destinations" type="button">去选目的地 ${icon("i-arrow")}</button></div>`
      : !hasItems
        ? `<div class="status-banner"><span>${canManage ? "还没有行程。先让 AI 生成一版草稿，或手动加第一项。" : "还没有行程。等组织者生成第一版，或你先手动加一项。"}</span></div>`
        : !confirmed
          ? `<div class="status-banner"><span>这是行程草稿，${canManage ? "确认后" : "等组织者确认后"}队友就知道最终版。</span></div>`
          : `<div class="status-banner ok"><span>行程已确认${trip.itineraryConfirmedBy ? " · " + esc(trip.itineraryConfirmedBy) : ""}${trip.itineraryConfirmedAt ? " · " + fmtDate(trip.itineraryConfirmedAt.slice(0, 10)) : ""}</span></div>`}

    <div class="day-strip">
      <div class="day-tabs">
        ${Array.from({ length: trip.days }, (_, k) => {
          const d = k + 1;
          return `<button class="day-tab ${activeDay === d ? "active" : ""}" data-action="set-day" data-day="${d}" type="button">
            <span>D${d}</span><small>${fmtDate(addDays(trip.startDate, k))} ${weekday(addDays(trip.startDate, k))}</small>
          </button>`;
        }).join("")}
      </div>
      <div class="day-summary">
        <span>${icon("i-users")} ${voterIds.size} 人参与过这天</span>
        <span>${icon("i-wallet")} ${money(dayItems.reduce((s, i) => s + (Number(i.cost) || 0), 0))}/人</span>
      </div>
    </div>

    <div class="content-grid">
      <section class="timeline-wrap">
        <div class="day-title">
          <div><strong>Day ${activeDay}</strong><span>${fmtDate(dayDate, true)}</span></div>
          <span class="muted small">${dayItems.length} 项安排</span>
        </div>
        ${dayItems.length ? `<div class="timeline">
          ${dayItems.map((item) => timelineItem(item, trip)).join("")}
        </div>` : `<div class="empty">
          <div class="empty-icon">${icon("i-route")}</div>
          <h4>${city ? "这一天还是空白的" : "先定目的地，再排行程"}</h4>
          <p>${city ? (canManage ? "让 AI 根据目的地和大家的偏好铺一版草稿，或者自己加一项。" : "等组织者生成第一版，或者你先手动加一项。") : "目的地定了之后，AI 才能按城市和偏好生成行程。"}</p>
          <div class="row-btns center">
            ${city
              ? `${canManage ? `<button class="btn ghost sm" data-action="regen-itinerary" type="button">AI 生成草稿</button>` : ""}<button class="btn primary sm" data-action="open-add-item" type="button">手动添加</button>`
              : `<button class="btn primary sm" data-view="destinations" type="button">去选目的地</button>`}
          </div>
        </div>`}
      </section>

      <aside class="itin-side">
        <section class="panel">
          <div class="eyebrow">预算对照</div>
          <h3>${money(itin.cost)} <small class="muted">/ 人 · 行程部分</small></h3>
          <div class="progress big ${pct > 90 ? "warn" : ""}"><i style="width:${pct}%"></i></div>
          <p class="panel-sub">人均总预算 ${money(perPersonBudget)}，剩余 ${money(Math.max(0, perPersonBudget - itin.cost))} 可用于住宿与交通。</p>
        </section>
        <section class="panel">
          <div class="eyebrow">${icon("i-spark")} 小提示</div>
          <ul class="tip-list">
            <li>${confirmed ? "行程已确认；新增或调整安排后会重新变为待确认。" : "行程还是草稿，确认后队友就知道最终版。"}</li>
            <li>${dayItems.some((i) => (i.votes || []).length) ? "这天有 " + dayItems.filter((i) => (i.votes || []).length).length + " 项收到了队友支持。" : "还没有人对具体安排表态，点「想去」让队友看到偏好。"}</li>
            <li>${trip.members.filter((m) => m.availability !== "全程参与").length ? trip.members.filter((m) => m.availability !== "全程参与").map((m) => esc(m.name)).join("、") + " 的到达时间不同，首日安排尽量轻松。" : "全员全程参与，可以放心排满。"}</li>
          </ul>
        </section>
      </aside>
    </div>
  `;
}

function timelineItem(item, trip) {
  const typeInfo = ITEM_TYPES[item.type] || ITEM_TYPES.spot;
  const voters = (item.votes || []).map((id) => memberById(trip, id)).filter(Boolean);
  const voted = (item.votes || []).includes(meId());
  return `
    <div class="tl-item">
      <div class="tl-time">${esc(item.time)}</div>
      <div class="tl-rail"><span class="tl-dot" style="--dot:${typeInfo.color}"></span></div>
      <div class="tl-card">
        <div class="tl-top">
          <span class="type-badge" style="--tc:${typeInfo.color}">${typeInfo.name}</span>
          <h4>${esc(item.title)}</h4>
          ${item.cost ? `<span class="tl-cost">${money(item.cost)}<small>/人</small></span>` : `<span class="tl-cost free">免费</span>`}
        </div>
        <div class="tl-meta">
          ${item.place ? `<span>${icon("i-pin")}${esc(item.place)}</span>` : ""}
          ${item.duration ? `<span>${icon("i-clock")}${esc(item.duration)}</span>` : ""}
        </div>
        ${item.note ? `<p class="tl-note">${esc(item.note)}</p>` : ""}
        <div class="tl-foot">
          <div class="vote-inline">
            ${voters.length ? avatarStack(voters, 4, "xs") : `<span class="muted small">还没人表态</span>`}
            <span>${voters.length} 人想去</span>
          </div>
          <div class="tl-actions">
            <button class="btn tiny ${voted ? "voted" : "ghost"}" data-action="item-vote" data-item="${item.id}" type="button">${icon("i-thumb")} ${voted ? "已支持" : "想去"}</button>
            <button class="icon-btn tiny" data-action="expense-from-item" data-item="${item.id}" title="按这一项记一笔" type="button">${icon("i-wallet")}</button>
            <button class="icon-btn tiny" data-action="item-up" data-item="${item.id}" title="上移" type="button">${icon("i-arrow-up")}</button>
            <button class="icon-btn tiny" data-action="item-down" data-item="${item.id}" title="下移" type="button">${icon("i-arrow-down")}</button>
            <button class="icon-btn tiny danger" data-action="item-del" data-item="${item.id}" title="删除" type="button">${icon("i-trash")}</button>
          </div>
        </div>
      </div>
    </div>`;
}

/* ---------- 费用 ---------- */

function viewExpenses(trip) {
  const stats = expenseStats(trip);
  const rows = balanceTable(trip);
  const transfers = settlementPlan(trip);
  const settledSet = new Set(trip.settledKeys || []);
  const settledCount = transfers.filter((t) => settledSet.has(t.key)).length;
  const mine = myBalance(trip);
  const itin = itineraryStats(trip);
  const perPerson = trip.members.length ? stats.total / trip.members.length : 0;
  const budget = trip.budgetPerPerson || 0;
  const actualPct = budget ? Math.round((perPerson / budget) * 100) : 0;

  const catTotal = stats.categories.reduce((s, c) => s + c.amount, 0) || 1;
  let acc = 0;
  const stops = stats.categories.map((c) => {
    const start = (acc / catTotal) * 100;
    acc += c.amount;
    const end = (acc / catTotal) * 100;
    return `${c.color} ${start}% ${end}%`;
  });

  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.balance)));

  return `
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon("i-wallet")} 费用分摊</div>
        <h2>先谈钱，再谈感情</h2>
        <p>${trip.expenses.length} 笔支出 · ${trip.members.length} 人参与 · 每一笔都算得清楚</p>
      </div>
      <div class="page-actions">
        <button class="btn ghost" data-action="export-csv" type="button">${icon("i-ticket")} 导出账单</button>
        <button class="btn primary" data-action="open-expense" type="button">${icon("i-plus")} 记一笔</button>
      </div>
    </div>

    <div class="expense-stats">
      <div class="stat-card"><div class="stat-top"><span>总支出</span></div><div class="stat-value">${money(stats.total)}</div><p>${trip.expenses.length} 笔 · 已含垫付</p></div>
      <div class="stat-card"><div class="stat-top"><span>人均分摊</span></div><div class="stat-value">${money(perPerson)}</div><p>预算 ${money(budget)} · 已用 ${actualPct}%</p></div>
      <div class="stat-card"><div class="stat-top"><span>我已垫付</span></div><div class="stat-value">${money(mine?.paid || 0)}</div><p>${esc(me()?.name || "")} 的支出</p></div>
      <div class="stat-card highlight">
        <div class="stat-top"><span>${mine && mine.balance >= 0 ? "我应收" : "我应付"}</span></div>
        <div class="stat-value" style="color:${mine && mine.balance >= 0 ? "#2A9D8F" : "#C0472B"}">${money(Math.abs(mine?.balance || 0))}</div>
        <p>${mine && mine.balance >= 0 ? "等大家转给你" : "记得转账给垫付的同学"}</p>
      </div>
    </div>

    <div class="expense-grid">
      <section class="panel">
        <div class="panel-head"><div><div class="eyebrow">支出结构</div><h3>钱都花在哪了</h3></div></div>
        <div class="donut-wrap">
          <div class="donut" style="background:conic-gradient(${stops.join(",") || "#EFE7DA 0 100%"})">
            <div class="donut-hole"><strong>${money(stats.total)}</strong><span>总支出</span></div>
          </div>
          <div class="legend">
            ${stats.categories.map((c) => `<div class="legend-row"><i style="background:${c.color}"></i><span>${c.icon} ${esc(c.name)}</span><em>${money(c.amount)}</em></div>`).join("") || `<span class="muted">还没有支出</span>`}
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><div class="eyebrow">预算看板</div><h3>人均已发生 ${money(perPerson)} / ${money(budget)}</h3></div></div>
        <div class="progress big ${actualPct > 100 ? "danger" : actualPct > 85 ? "warn" : ""}"><i style="width:${Math.min(100, actualPct)}%"></i></div>
        <div class="budget-scale"><span>已发生 ${money(perPerson)}</span><span>行程预计 +${money(itin.cost)}</span><span>${actualPct}%</span></div>
        <p class="panel-sub">${actualPct > 100
          ? "已发生支出已经超出人均预算，建议压缩行程中的付费项目，或把预算上调到 " + money(Math.ceil(perPerson / 100) * 100) + "。"
          : "已发生 " + money(perPerson) + "，行程还有约 " + money(itin.cost) + " 的预估；如果全部发生，预计合计 " + money(perPerson + itin.cost) + "。建议留出 10% 应急。"}</p>
      </section>
    </div>

    <section class="panel">
      <div class="panel-head">
        <div><div class="eyebrow">${icon("i-spark")} 智能结算</div><h3>谁该给谁钱 <span class="pill">最少 ${transfers.length} 笔</span>${transfers.length ? `<span class="pill soft">${settledCount}/${transfers.length} 已结清</span>` : ""}</h3></div>
        <button class="link-btn" data-action="copy-settle" type="button">${icon("i-copy")} 复制方案</button>
      </div>
      ${transfers.length ? `<div class="settle-list">
        ${transfers.map((t) => {
          const done = settledSet.has(t.key);
          return `<div class="settle-row ${done ? "done" : ""}">
          <button class="settle-check ${done ? "done" : ""}" data-action="toggle-settled" data-key="${esc(t.key)}" type="button" title="${done ? "标记为未结清" : "标记为已结清"}">${done ? icon("i-check") : ""}</button>
          <span class="settle-person"><i style="background:${t.fromColor}"></i>${esc(t.from)}</span>
          <span class="settle-arrow">${icon("i-arrow")}</span>
          <span class="settle-person"><i style="background:${t.toColor}"></i>${esc(t.to)}</span>
          <strong>${money(t.amount)}</strong>
        </div>`;
        }).join("")}
      </div>` : trip.expenses.length ? `<div class="empty sm"><p>账目已经平了，不需要任何转账。</p></div>` : `<div class="empty sm"><p>还没有账目，记第一笔后会自动生成结算方案。</p><button class="btn ghost sm" data-action="open-expense" type="button">记第一笔</button></div>`}
      <p class="panel-sub">基于每笔支出的付款人与参与人自动计算，并按最少转账次数匹配。转账完成后点左侧圆点标记，修改账目会自动重算。</p>
    </section>

    <section class="panel">
      <div class="panel-head"><div><div class="eyebrow">成员账本</div><h3>每个人的付出与分摊</h3></div></div>
      <div class="ledger">
        <div class="ledger-head"><span>成员</span><span>垫付</span><span>应分摊</span><span>差额</span></div>
        ${rows.map((r) => `<div class="ledger-row">
          <div class="ledger-person">${avatar(r.member, "xs")}<span>${esc(r.member.name)}${r.member.id === meId() ? '<em class="me-tag">我</em>' : ""}</span></div>
          <span>${money(r.paid)}</span>
          <span>${money(r.share)}</span>
          <span class="ledger-diff ${r.balance > 0.01 ? "pos" : r.balance < -0.01 ? "neg" : ""}">${r.balance > 0.01 ? "+" : ""}${money(r.balance)}</span>
          <div class="ledger-bar"><i style="width:${Math.abs(r.balance) / maxAbs * 100}%;background:${r.balance >= 0 ? "#2A9D8F" : "#E4572E"}"></i></div>
        </div>`).join("")}
      </div>
    </section>

    <section class="panel">
      <div class="panel-head"><div><div class="eyebrow">流水</div><h3>全部支出</h3></div></div>
      <div class="expense-list">
        ${trip.expenses.length ? trip.expenses.map((e) => {
          const cat = EXPENSE_CATEGORY_MAP[e.category] || EXPENSE_CATEGORY_MAP.other;
          const payer = memberById(trip, e.payerId);
          return `<div class="expense-row">
            <span class="cat-icon" style="--cc:${cat.color}">${cat.icon}</span>
            <div class="exp-title"><strong>${esc(e.title)}</strong><small>${fmtDate(e.date)} · ${esc(payer?.name || "已退出")} 付款 · ${e.participants.length} 人参与${e.note ? " · " + esc(e.note) : ""}</small></div>
            <div class="exp-cat">${esc(cat.name)}</div>
            <strong class="exp-amount">${money(e.amount)}</strong>
            <button class="icon-btn tiny" data-action="edit-expense" data-id="${e.id}" title="编辑" type="button">${icon("i-edit")}</button>
            <button class="icon-btn tiny danger" data-action="del-expense" data-id="${e.id}" title="删除" type="button">${icon("i-trash")}</button>
          </div>`;
        }).join("") : `<div class="empty sm"><p>还没有支出记录，记下第一笔吧。</p></div>`}
      </div>
    </section>
  `;
}

/* ---------- 弹层：各类表单 ---------- */

function memberModal(id) {
  const trip = currentTrip();
  const m = memberById(trip, id);
  if (!m) return;
  const isMe = m.id === meId();
  const canRemove = !isMe && me()?.role === "organizer";
  const cityNames = (m.wishes || []).map((c) => CITY_MAP[c]?.name).filter(Boolean);
  openModal(`
    ${modalHead(m.name + (isMe ? " · 我的偏好" : " 的出行偏好"), isMe ? "这些信息会参与目的地匹配与行程规划" : "只读视图，可临时切换身份体验")}
    <div class="modal-body">
      <div class="member-hero">
        ${avatar(m, "xl")}
        <div>
          <h4>${esc(m.name)}<span class="pref-pill ${m.prefDone ? "done" : "wait"}">${m.prefDone ? "偏好已填" : "待填偏好"}</span></h4>
          <p>${esc(m.origin || "出发地未填")} · ${esc(m.availability || "时间待定")} · ${m.role === "organizer" ? "组织者" : "队员"}</p>
        </div>
      </div>
      <div class="detail-grid">
        <div><span>人均预算</span><strong>${m.budget ? money(m.budget) : "未填写"}</strong></div>
        <div><span>出发城市</span><strong>${esc(m.origin || "未填写")}</strong></div>
        <div><span>可用时间</span><strong>${esc(m.availability || "待定")}</strong></div>
        <div><span>心愿目的地</span><strong>${cityNames.length ? cityNames.join("、") : "未填写"}</strong></div>
      </div>
      <div class="detail-block"><span>旅行风格</span><div class="tag-cloud tight">${(m.styles || []).length ? m.styles.map((s) => `<span class="tag-pill sm">${esc(s)}</span>`).join("") : `<span class="muted small">还没有选择</span>`}</div></div>
      ${m.note ? `<div class="detail-block"><span>备注</span><p class="quote">“${esc(m.note)}”</p></div>` : ""}
    </div>
    <div class="modal-foot">
      ${canRemove ? `<button class="btn ghost danger-text" type="button" data-action="remove-member" data-id="${m.id}" style="margin-right:auto">移出队伍</button>` : ""}
      ${isMe ? `<button class="btn primary" type="button" data-action="open-pref">编辑我的偏好</button>` : (trip.cloud ? `<span class="muted small">云端旅行不能切换成员身份</span>` : `<button class="btn ghost" type="button" data-action="switch-me" data-id="${m.id}">切换为 TA 体验</button>`)}
    </div>
  `);
}

function prefsModal() {
  const trip = currentTrip();
  const m = me();
  if (!m) return;
  const selectedStyles = m.styles || [];
  const wishes = m.wishes || [];
  openModal(`
    ${modalHead("我的出行偏好", "填得越真实，AI 的目的地匹配越准")}
    <form data-form="prefs" class="modal-form">
      <div class="modal-body">
        <div class="field-row">
          <label class="field"><span>昵称</span><input name="name" value="${esc(m.name)}" required maxlength="12" /></label>
          <label class="field"><span>出发城市</span><input name="origin" value="${esc(m.origin || "")}" placeholder="如：武汉" maxlength="12" /></label>
        </div>
        <div class="field-row">
          <label class="field"><span>人均预算（元）</span><input name="budget" type="number" min="0" step="50" value="${m.budget || ""}" placeholder="如：3000" /></label>
          <label class="field"><span>可用时间</span>
            <select name="availability">${AVAILABILITY_OPTIONS.map((o) => `<option ${m.availability === o ? "selected" : ""}>${o}</option>`).join("")}</select>
          </label>
        </div>
        <div class="field">
          <span>旅行风格 <small>可多选</small></span>
          <div class="choice-grid">
            ${STYLE_TAGS.map((t) => `<label class="choice"><input type="checkbox" name="styles" value="${t}" ${selectedStyles.includes(t) ? "checked" : ""}/><span>${t}</span></label>`).join("")}
          </div>
        </div>
        <div class="field">
          <span>心愿目的地 <small>可多选，不影响投票</small></span>
          <div class="choice-grid">
            ${CITIES.map((c) => `<label class="choice"><input type="checkbox" name="wishes" value="${c.id}" ${wishes.includes(c.id) ? "checked" : ""}/><span>${esc(c.name)}</span></label>`).join("")}
          </div>
        </div>
        <label class="field"><span>想说的话</span><textarea name="note" rows="2" maxlength="60" placeholder="比如：想在洱海边拍一组毕业照">${esc(m.note || "")}</textarea></label>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn primary" type="submit">保存偏好</button>
      </div>
    </form>
  `);
}

function createModal() {
  openModal(`
    ${modalHead("新建一次毕业旅行", "先决定去哪，再决定怎么玩")}
    <form data-form="create" class="modal-form">
      <div class="modal-body">
        <div class="mode-choice">
          <label class="mode-card">
            <input type="radio" name="destinationMode" value="known" checked />
            <strong>已经定好去哪</strong>
            <span>直接进入行程规划，AI 生成或手动添加</span>
          </label>
          <label class="mode-card">
            <input type="radio" name="destinationMode" value="decide" />
            <strong>还没定，一起决定</strong>
            <span>先收偏好和心愿，再投票选目的地</span>
          </label>
        </div>
        <label class="field" id="createDestField">
          <span>目的地</span>
          <select name="destinationId" required>
            <option value="">选一个城市</option>
            ${CITIES.map((c) => `<option value="${c.id}">${esc(c.name)} · 人均约 ${money(c.avgCost)}</option>`).join("")}
          </select>
        </label>
        <label class="field"><span>旅行名称</span><input name="tripName" required maxlength="24" value="毕业旅行 · 我们的夏天" /></label>
        <div class="field-row">
          <label class="field"><span>出发日期</span><input name="startDate" type="date" required value="${addDays(todayISO(), 30)}" /></label>
          <label class="field"><span>天数</span><input name="days" type="number" min="1" max="7" value="4" required /></label>
        </div>
        <div class="field-row">
          <label class="field"><span>人均预算（元）</span><input name="budget" type="number" min="0" step="100" value="3000" /></label>
          <label class="field"><span>我的昵称</span><input name="name" required maxlength="12" placeholder="如：林一" value="${esc(me()?.name || "")}" /></label>
        </div>
        <label class="field"><span>我的出发城市</span><input name="origin" maxlength="12" placeholder="如：北京" value="${esc(me()?.origin || "")}" /></label>
        <p class="form-hint">创建后会生成专属邀请码。已定目的地会直接进入行程页；待定目的地会先带你去邀请队友、收偏好。</p>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn primary" type="submit">创建旅行</button>
      </div>
    </form>
  `);
}

function onDocumentChange(e) {
  if (!e.target || e.target.name !== "destinationMode") return;
  const known = e.target.value === "known";
  const field = $("#createDestField");
  if (!field) return;
  field.hidden = !known;
  const select = field.querySelector("select");
  if (select) {
    select.required = known;
    if (!known) select.value = "";
  }
}

function joinModal(prefill = "") {
  openModal(`
    ${modalHead("加入一趟旅行", "输入同学发给你的 6 位邀请码")}
    <form data-form="join" class="modal-form">
      <div class="modal-body">
        <label class="field"><span>邀请码</span><input name="code" required maxlength="8" value="${esc(prefill)}" placeholder="例如 GRAD26" style="text-transform:uppercase;letter-spacing:.18em;font-weight:700" /></label>
        <div class="field-row">
          <label class="field"><span>我的昵称</span><input name="name" required maxlength="12" placeholder="如：唐果" /></label>
          <label class="field"><span>出发城市</span><input name="origin" maxlength="12" placeholder="如：长沙" /></label>
        </div>
        <label class="field"><span>人均预算（元）</span><input name="budget" type="number" min="0" step="100" placeholder="如：3000" /></label>
        <p class="form-hint">提示：当前演示队伍的邀请码是 <strong>${esc(currentTrip().inviteCode)}</strong>，也可以输入它体验加入流程。</p>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn primary" type="submit">加入队伍</button>
      </div>
    </form>
  `);
}

let editingExpenseId = null;

function expenseModal(expenseId = null, prefill = null) {
  const trip = currentTrip();
  const my = me();
  const e = expenseId ? trip.expenses.find((x) => x.id === expenseId) : null;
  editingExpenseId = e ? e.id : null;
  const p = prefill || {};
  const title = e ? e.title : (p.title || "");
  const amount = e ? e.amount : (Number(p.amount) > 0 ? p.amount : "");
  const category = e ? e.category : (p.category || EXPENSE_CATEGORIES[0].id);
  const note = e ? (e.note || "") : (p.note || "");
  const selected = new Set(e ? e.participants : trip.members.map((m) => m.id));
  openModal(`
    ${modalHead(e ? "编辑这笔支出" : "记一笔支出", e ? "修改后会自动重新计算分摊与结算" : "谁付的钱、谁参与了，决定最后怎么摊")}
    <form data-form="expense" class="modal-form">
      <div class="modal-body">
        <div class="field-row">
          <label class="field"><span>支出名称</span><input name="title" required maxlength="24" placeholder="如：民宿尾款" value="${esc(title)}" /></label>
          <label class="field"><span>金额（元）</span><input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00" value="${amount}" /></label>
        </div>
        <div class="field">
          <span>分类</span>
          <div class="choice-grid compact">
            ${EXPENSE_CATEGORIES.map((c) => `<label class="choice"><input type="radio" name="category" value="${c.id}" ${category === c.id ? "checked" : ""}/><span>${c.icon} ${c.name}</span></label>`).join("")}
          </div>
        </div>
        <div class="field-row">
          <label class="field"><span>谁付的钱</span>
            <select name="payerId">${trip.members.map((m) => `<option value="${m.id}" ${(e ? e.payerId === m.id : m.id === (my?.id || "")) ? "selected" : ""}>${esc(m.name)}</option>`).join("")}</select>
          </label>
          <label class="field"><span>日期</span><input name="date" type="date" value="${e ? e.date : todayISO()}" /></label>
        </div>
        <div class="field">
          <span>参与分摊的人 <small>默认全员</small></span>
          <div class="choice-grid people">
            ${trip.members.map((m) => `<label class="choice"><input type="checkbox" name="participants" value="${m.id}" ${selected.has(m.id) ? "checked" : ""}/><span>${esc(m.name)}</span></label>`).join("")}
          </div>
        </div>
        <label class="field"><span>备注</span><input name="note" maxlength="30" placeholder="可选" value="${esc(note)}" /></label>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn primary" type="submit">${e ? "保存修改" : "保存这笔"}</button>
      </div>
    </form>
  `);
}

function addItemModal() {
  const city = currentTrip().destinationId ? cityOf(currentTrip()) : null;
  openModal(`
    ${modalHead("添加行程安排", "Day " + activeDay + " · " + fmtDate(addDays(currentTrip().startDate, activeDay - 1), true))}
    <form data-form="item" class="modal-form">
      <div class="modal-body">
        <div class="field-row">
          <label class="field"><span>时间</span><input name="time" type="time" value="12:00" required /></label>
          <label class="field"><span>类型</span>
            <select name="type">${Object.entries(ITEM_TYPES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select>
          </label>
        </div>
        <label class="field"><span>安排名称</span><input name="title" required maxlength="30" placeholder="如：沙坡尾看日落" /></label>
        <div class="field-row">
          <label class="field"><span>地点</span><input name="place" maxlength="20" placeholder="${city ? esc(city.name) : "地点"}" /></label>
          <label class="field"><span>人均花费（元）</span><input name="cost" type="number" min="0" step="1" placeholder="0" /></label>
        </div>
        <label class="field"><span>备注</span><input name="note" maxlength="40" placeholder="提示、预约信息或集合点" /></label>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn primary" type="submit">加入行程</button>
      </div>
    </form>
  `);
}

function tripMenuModal() {
  const trip = currentTrip();
  const trips = getState().trips;
  openModal(`
    ${modalHead("切换旅行", "你在同行的所有旅行")}
    <div class="modal-body">
      <div class="switch-list">
        ${trips.map((t) => `<button class="switch-row ${t.id === trip.id ? "active" : ""}" data-action="switch-trip" data-trip="${t.id}" type="button">
          <div><strong>${esc(t.name)}</strong><small>${t.members.length} 人 · ${t.days} 天 · ${t.cloud ? "云端" : t.demo ? "示例" : "本地"}</small></div>
          ${t.id === trip.id ? `<span class="current-tag">当前</span>` : icon("i-arrow")}
        </button>`).join("")}
      </div>
      <div class="row-btns" style="margin-top:12px">
        <button class="btn ghost" data-action="open-create" type="button">新建旅行</button>
        <button class="btn ghost" data-action="open-join" type="button">用邀请码加入</button>
        <button class="btn ghost" data-action="open-settings" type="button">旅行设置</button>
      </div>
    </div>
    <div class="modal-foot"><button class="btn ghost" data-action="close-modal" type="button">关闭</button></div>
  `, { size: "sm" });
}

function switchModal() {
  const trip = currentTrip();
  openModal(`
    ${modalHead("切换演示身份", "演示用：切换成不同成员，体验各自视角")}
    <div class="modal-body">
      <div class="switch-list">
        ${trip.members.map((m) => `<button class="switch-row ${m.id === meId() ? "active" : ""}" data-action="switch-me" data-id="${m.id}" type="button">
          ${avatar(m)}<div><strong>${esc(m.name)}</strong><small>${esc(m.origin || "未填出发地")} · ${m.prefDone ? "偏好已填" : "待填偏好"}</small></div>
          ${m.id === meId() ? `<span class="current-tag">当前</span>` : icon("i-arrow")}
        </button>`).join("")}
      </div>
    </div>
    <div class="modal-foot"><button class="btn ghost" type="button" data-action="close-modal">关闭</button></div>
  `);
}

function assistantAnswer(q) {
  const trip = currentTrip();
  const ranked = rankedCities(trip);
  const top = ranked[0];
  const stats = expenseStats(trip);
  const itin = itineraryStats(trip);
  const perPerson = trip.members.length ? stats.total / trip.members.length : 0;
  const budget = trip.budgetPerPerson || 0;
  const prefs = trip.members.filter((m) => m.prefDone);
  const pending = trip.members.filter((m) => !m.prefDone);
  const transfers = settlementPlan(trip);

  if (q === "budget") {
    const remaining = budget - perPerson;
    return `目前已记账的人均支出是 <strong>${money(perPerson)}</strong>，人均预算 ${money(budget)}，${remaining >= 0 ? `还剩 <strong>${money(remaining)}</strong>` : `已经超出 <strong>${money(-remaining)}</strong>`}。行程里还有约 ${money(itin.cost)} 的预估；如果这些也发生，预计人均合计 <strong>${money(perPerson + itin.cost)}</strong>。`;
  }
  if (q === "city") {
    if (!prefs.length) return "还没有人填偏好。先收齐预算、风格和心愿，再让匹配度说话，否则推荐没有依据。";
    return `综合 ${prefs.length} 位成员的预算、风格、心愿目的地和出行季节，<strong>${esc(top.city.name)}</strong> 匹配度最高，为 <strong>${top.score} 分</strong>，已经有 ${top.voters.length} 人投票。主要原因：${top.reasons.slice(0, 2).join("；")}。`;
  }
  if (q === "pending") {
    if (!pending.length) return "所有成员都已经填完偏好，可以直接进入目的地投票和行程定案了。";
    return `还有 <strong>${pending.map((m) => esc(m.name)).join("、")}</strong> 没填偏好（${pending.length} 人）。他们填完后，目的地匹配度会重新计算，建议在定目的地之前催一下。`;
  }
  if (q === "settle") {
    if (!transfers.length) return "目前账目是平的，不需要任何转账。";
    return `按最少转账原则，只需要 <strong>${transfers.length} 笔</strong>就能结清：` + transfers.slice(0, 4).map((t) => `${esc(t.from)} → ${esc(t.to)} ${money(t.amount)}`).join("；") + (transfers.length > 4 ? " 等" : "") + "。";
  }
  if (q === "plan") {
    const days = Object.entries(trip.itinerary || {}).map(([d, items]) => ({ d: Number(d), n: items.length }));
    const busy = days.sort((a, b) => b.n - a.n)[0];
    return `目前行程共 <strong>${itin.items} 项</strong>，${busy ? `Day ${busy.d} 最满（${busy.n} 项）` : "还没有具体安排"}。如果只有 ${trip.days} 天，建议每天保留 1 个空白时段，给临时起意和堵车留余地。`;
  }
  return "试试问我预算、目的地、偏好收集或结算的问题。";
}

function assistantModal() {
  const chips = [
    { q: "budget", label: "我们的预算够吗？" },
    { q: "city", label: "现在最适合去哪？" },
    { q: "pending", label: "还有谁没填偏好？" },
    { q: "settle", label: "怎么转账最省事？" },
    { q: "plan", label: "行程排得合理吗？" }
  ];
  openModal(`
    ${modalHead("旅途小助手", "基于当前队伍数据实时回答，不编造")}
    <div class="modal-body assistant">
      <div class="assistant-log">
        ${assistantLog.length ? assistantLog.map((x) => `<div class="bubble me">${esc(x.q)}</div><div class="bubble bot">${icon("i-bot")}<div>${x.a}</div></div>`).join("") : `<div class="bubble bot">${icon("i-bot")}<div>我是这趟旅行的小助手。预算、目的地、偏好、结算，都可以问我。</div></div>`}
      </div>
      <div class="assistant-chips">
        ${chips.map((c) => `<button class="chip" data-action="ask" data-q="${c.q}" type="button">${c.label}</button>`).join("")}
      </div>
    </div>
    <div class="modal-foot"><button class="btn ghost" type="button" data-action="close-modal">收起</button></div>
  `, { size: "sm" });
}

function settingsModal() {
  const trip = currentTrip();
  openModal(`
    ${modalHead("旅行设置", "修改名称、日期与预算")}
    <form data-form="settings" class="modal-form">
      <div class="modal-body">
        <label class="field"><span>旅行名称</span><input name="name" value="${esc(trip.name)}" required maxlength="24" /></label>
        <div class="field-row">
          <label class="field"><span>出发日期</span><input name="startDate" type="date" value="${trip.startDate}" required /></label>
          <label class="field"><span>天数</span><input name="days" type="number" min="1" max="7" value="${trip.days}" required /></label>
        </div>
        <label class="field"><span>人均预算（元）</span><input name="budgetPerPerson" type="number" min="0" step="100" value="${trip.budgetPerPerson}" /></label>
        <p class="form-hint">修改日期或天数会让行程变为待确认；需要重排时去行程页重新生成。</p>
      </div>
      <div class="modal-foot">
        <button class="btn ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn primary" type="submit">保存设置</button>
      </div>
    </form>
  `);
}

/* ---------- 事件 ---------- */

function onDocumentClick(e) {
  const trip = currentTrip();

  const closeBtn = e.target.closest("[data-close-modal]");
  if (closeBtn) { closeModal(); return; }

  const viewBtn = e.target.closest("[data-view]");
  if (viewBtn) {
    const view = viewBtn.dataset.view;
    if (VIEWS.some((v) => v.id === view)) {
      setView(view);
      try { history.replaceState(null, "", "?view=" + view); } catch (err) { /* ignore */ }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    return;
  }

  const tripBtn = e.target.closest("[data-trip]");
  if (tripBtn) {
    setCurrentTrip(tripBtn.dataset.trip);
    $("#tripMenu").hidden = true;
    if (tripBtn.dataset.action === "switch-trip") {
      closeModal();
      toast("已切换旅行");
    }
    return;
  }

  const actionEl = e.target.closest("[data-action]");
  if (!actionEl) return;
  const action = actionEl.dataset.action;

  switch (action) {
    case "close-modal": closeModal(); break;
    case "open-create": $("#tripMenu").hidden = true; createModal(); break;
    case "open-join": $("#tripMenu").hidden = true; joinModal(); break;
    case "open-trip-menu": $("#tripMenu").hidden = true; tripMenuModal(); break;
    case "switch-trip":
      setCurrentTrip(actionEl.dataset.trip);
      closeModal();
      toast("已切换旅行");
      break;
    case "open-pref": prefsModal(); break;
    case "open-switch":
      if (trip.cloud) { toast("云端旅行使用当前登录身份，不能切换成员", "warn"); break; }
      switchModal();
      break;
    case "open-settings": $("#tripMenu").hidden = true; settingsModal(); break;
    case "open-member": memberModal(actionEl.dataset.id); break;
    case "switch-me":
      if (trip.cloud) { toast("云端旅行不能切换成员身份", "warn"); break; }
      switchMe(actionEl.dataset.id);
      closeModal();
      toast("已切换为 " + (me()?.name || ""));
      break;
    case "copy-invite":
      copyText(trip.inviteCode, "邀请码 " + trip.inviteCode + " 已复制");
      break;
    case "copy-invite-mini":
      copyText(trip.inviteCode, "邀请码已复制");
      break;
    case "share-invite": {
      const link = location.origin + location.pathname + "?join=" + encodeURIComponent(trip.inviteCode);
      const text = `「${trip.name}」邀请你加入毕业旅行拼团，打开链接直接入队：${link}`;
      if (navigator.share) {
        navigator.share({ title: trip.name, text, url: link }).catch(() => {});
      } else {
        copyText(text, "邀请链接已复制，发给同学吧");
      }
      break;
    }
    case "copy-invite-link": {
      const link = location.origin + location.pathname + "?join=" + encodeURIComponent(trip.inviteCode);
      copyText(link, "邀请链接已复制");
      break;
    }
    case "vote-city": {
      const cityId = actionEl.dataset.city;
      const voted = toggleCityVote(cityId);
      toast(voted ? "已为 " + CITY_MAP[cityId].name + " 投票" : "已取消投票");
      break;
    }
    case "filter-dest":
      destFilter = actionEl.dataset.tag;
      render();
      break;
    case "set-dest": {
      const cityId = actionEl.dataset.city;
      const city = CITY_MAP[cityId];
      if (!city) break;
      if (!isOrganizer(trip)) { toast("只有组织者可以确认目的地", "warn"); break; }
      if (trip.destinationStatus === "decided" && trip.destinationId === cityId) { toast("已经是当前目的地了"); break; }
      const hasPlan = Object.values(trip.itinerary || {}).some((list) => list.length);
      const apply = () => {
        const res = decideDestination(cityId);
        if (!res.ok) { toast(res.error, "warn"); return; }
        closeModal();
        setView("itinerary");
        toast("目的地已定为 " + city.name + (res.hadPlan ? "，原行程已清空" : "") + "，去生成行程吧", "ok");
      };
      confirmModal({
        title: "把目的地定为 " + city.name + "？",
        text: hasPlan
          ? "现有 " + trip.days + " 天行程会被清空，需要按新目的地重新生成。"
          : "确认后目的地会锁定，进入行程规划；其他成员会看到这个结果。",
        confirmText: hasPlan ? "确定并清空行程" : "确认目的地",
        onConfirm: apply
      });
      break;
    }
    case "set-day":
      activeDay = Number(actionEl.dataset.day);
      render();
      break;
    case "regen-itinerary":
      if (!trip.destinationId) { toast("先选一个目的地", "warn"); setView("destinations"); break; }
      if (!isOrganizer(trip)) { toast("只有组织者可以重新生成行程", "warn"); break; }
      confirmModal({
        title: "重新生成一版行程草稿？",
        text: "会按当前目的地和成员偏好重排 " + trip.days + " 天，现有安排会被覆盖。",
        confirmText: "重新生成",
        onConfirm: () => {
          const res = regenerateItinerary();
          closeModal();
          if (!res.ok) { toast(res.error, "warn"); return; }
          toast("行程草稿已生成，确认后生效");
        }
      });
      break;
    case "confirm-itinerary": {
      const res = confirmItinerary();
      if (!res.ok) { toast(res.error, "warn"); break; }
      toast("行程已确认，队友可以看到最终版了");
      break;
    }
    case "reopen-destination": {
      if (!isOrganizer(trip)) { toast("只有组织者可以重新讨论目的地", "warn"); break; }
      const count = Object.values(trip.itinerary || {}).reduce((n, list) => n + list.length, 0);
      confirmModal({
        title: "重新讨论目的地？",
        text: "当前目的地和 " + count + " 项行程都会被清空，回到投票阶段。",
        confirmText: "重新讨论",
        danger: true,
        onConfirm: () => {
          const res = reopenDestination();
          closeModal();
          if (!res.ok) { toast(res.error, "warn"); return; }
          setView("destinations");
          toast("已回到目的地投票");
        }
      });
      break;
    }
    case "expense-from-item": {
      const item = (trip.itinerary[activeDay] || []).find((i) => i.id === actionEl.dataset.item);
      if (!item) break;
      const catMap = { food: "food", transport: "transport", stay: "stay", ticket: "ticket", fun: "fun", spot: "fun", night: "fun" };
      expenseModal(null, { title: item.title, amount: item.cost, category: catMap[item.type] || "other", note: item.place || "" });
      break;
    }
    case "open-add-item": addItemModal(); break;
    case "item-vote":
      toggleItemVote(activeDay, actionEl.dataset.item);
      break;
    case "item-up":
      moveItineraryItem(activeDay, actionEl.dataset.item, -1);
      break;
    case "item-down":
      moveItineraryItem(activeDay, actionEl.dataset.item, 1);
      break;
    case "item-del":
      confirmModal({
        title: "移除这个安排？",
        text: "该安排会从 Day " + activeDay + " 中删除，其他成员也不可见。",
        confirmText: "删除",
        danger: true,
        onConfirm: () => {
          removeItineraryItem(activeDay, actionEl.dataset.item);
          closeModal();
          toast("已移除");
        }
      });
      break;
    case "open-expense": expenseModal(); break;
    case "edit-expense": expenseModal(actionEl.dataset.id); break;
    case "export-csv": exportExpensesCSV(); break;
    case "toggle-settled": {
      const nowDone = toggleSettled(actionEl.dataset.key);
      toast(nowDone ? "已标记为结清" : "已取消结清标记");
      break;
    }
    case "remove-member": {
      const target = memberById(trip, actionEl.dataset.id);
      if (!target) break;
      confirmModal({
        title: "把 " + target.name + " 移出队伍？",
        text: "TA 的偏好、投票与分摊记录会一起移除，费用会自动重新结算。",
        confirmText: "移出队伍",
        danger: true,
        onConfirm: async () => {
          if (trip.cloud) {
            try {
              await removeCloudMember(trip.id, target.id);
            } catch (error) {
              closeModal();
              toast("移出失败：" + cloudErrorMessage(error), "warn");
              return;
            }
          }
          const ok = removeMember(target.id);
          closeModal();
          toast(ok ? "已将 " + target.name + " 移出队伍" : "无法移出该成员", ok ? "ok" : "warn");
        }
      });
      break;
    }
    case "del-expense":
      confirmModal({
        title: "删除这笔支出？",
        text: "删除后会重新计算所有人的分摊与结算方案。",
        confirmText: "删除",
        danger: true,
        onConfirm: () => {
          removeExpense(actionEl.dataset.id);
          closeModal();
          toast("已删除并重新结算");
        }
      });
      break;
    case "copy-settle": {
      const transfers = settlementPlan(trip);
      const text = transfers.length
        ? "【结算方案】" + trip.name + "\n" + transfers.map((t) => t.from + " → " + t.to + "  ¥" + t.amount).join("\n")
        : "【结算方案】" + trip.name + "\n账目已平，无需转账。";
      copyText(text, "结算方案已复制");
      break;
    }
    case "confirm-yes":
      if (pendingConfirm) {
        const fn = pendingConfirm;
        pendingConfirm = null;
        fn();
      }
      break;
    case "ask":
      assistantLog.push({ q: { budget: "我们的预算够吗？", city: "现在最适合去哪？", pending: "还有谁没填偏好？", settle: "怎么转账最省事？", plan: "行程排得合理吗？" }[actionEl.dataset.q], a: assistantAnswer(actionEl.dataset.q) });
      assistantModal();
      break;
    case "open-assistant": assistantModal(); break;
    case "reset-demo":
      $("#tripMenu").hidden = true;
      confirmModal({
        title: "重置为演示数据？",
        text: "当前浏览器里新建的旅行和修改都会被清除，恢复成示例队伍。",
        confirmText: "确认重置",
        danger: true,
        onConfirm: () => {
          resetDemo();
          closeModal();
          assistantLog = [];
          toast("已恢复演示数据");
        }
      });
      break;
    case "toggle-trip-menu":
      $("#tripMenu").hidden = !$("#tripMenu").hidden;
      break;
    default: break;
  }
}

async function onDocumentSubmit(e) {
  const form = e.target.closest("form[data-form]");
  if (!form) return;
  e.preventDefault();
  const fd = new FormData(form);
  const type = form.dataset.form;

  if (type === "prefs") {
    const styles = fd.getAll("styles");
    const wishes = fd.getAll("wishes");
    const name = String(fd.get("name") || "").trim();
    if (!name) { toast("昵称不能为空", "warn"); return; }
    const budgetRaw = String(fd.get("budget") || "").trim();
    saveMember(meId(), {
      name,
      origin: String(fd.get("origin") || "").trim(),
      budget: budgetRaw ? Number(budgetRaw) : null,
      availability: String(fd.get("availability") || "时间待定"),
      styles,
      wishes,
      note: String(fd.get("note") || "").trim()
    });
    closeModal();
    toast("偏好已保存，匹配度已更新");
    return;
  }

  if (type === "create") {
    const mode = String(fd.get("destinationMode") || "known");
    const destinationId = mode === "known" ? String(fd.get("destinationId") || "") : null;
    if (mode === "known" && !destinationId) {
      toast("选一个目的地，或改成「一起决定」", "warn");
      return;
    }
    const trip = await createTrip({
      tripName: String(fd.get("tripName") || "毕业旅行").trim(),
      startDate: String(fd.get("startDate")),
      days: Number(fd.get("days")),
      budget: Number(fd.get("budget")),
      destinationMode: mode,
      destinationId,
      name: String(fd.get("name") || "我").trim(),
      origin: String(fd.get("origin") || "").trim()
    });
    if (trip.cloud) syncedHashes.set(trip.id, tripHash(trip));
    closeModal();
    setView(mode === "known" ? "itinerary" : "team");
    if (trip._cloudError) {
      toast("已保存在本地（云端创建失败：" + trip._cloudError + "）", "warn");
    } else {
      toast(mode === "known" ? "旅行已创建，去生成第一版行程" : "旅行已创建，去邀请队友并收偏好", "ok");
    }
    return;
  }

  if (type === "join") {
    const res = await joinTrip(fd.get("code"), {
      name: String(fd.get("name") || "").trim(),
      origin: String(fd.get("origin") || "").trim(),
      budget: fd.get("budget") ? Number(fd.get("budget")) : null
    });
    if (!res.ok) { toast(res.error, "warn"); return; }
    closeModal();
    setView("team");
    toast("已加入「" + res.trip.name + "」，先填一下偏好");
    setTimeout(() => prefsModal(), 350);
    return;
  }

  if (type === "expense") {
    const amount = Number(fd.get("amount"));
    if (!amount || amount <= 0) { toast("金额需要大于 0", "warn"); return; }
    const participants = fd.getAll("participants");
    if (!participants.length) { toast("至少选择一位参与分摊的人", "warn"); return; }
    const payload = {
      title: String(fd.get("title") || "").trim(),
      amount,
      category: String(fd.get("category") || "other"),
      payerId: String(fd.get("payerId")),
      participants,
      date: String(fd.get("date") || todayISO()),
      note: String(fd.get("note") || "").trim()
    };
    if (editingExpenseId) {
      updateExpense(editingExpenseId, payload);
      editingExpenseId = null;
      closeModal();
      toast("已更新，分摊方案重新计算");
    } else {
      addExpense(payload);
      closeModal();
      toast("已记账，分摊方案已更新");
    }
    return;
  }

  if (type === "item") {
    addItineraryItem(activeDay, {
      time: String(fd.get("time") || "12:00"),
      title: String(fd.get("title") || "").trim(),
      place: String(fd.get("place") || "").trim(),
      type: String(fd.get("type") || "spot"),
      cost: Number(fd.get("cost")) || 0,
      note: String(fd.get("note") || "").trim()
    });
    closeModal();
    toast("已加入 Day " + activeDay);
    return;
  }

  if (type === "settings") {
    updateTripSettings({
      name: String(fd.get("name") || "").trim(),
      startDate: String(fd.get("startDate")),
      days: Number(fd.get("days")),
      budgetPerPerson: Number(fd.get("budgetPerPerson")) || 0
    });
    closeModal();
    toast("设置已保存");
  }
}

/* ---------- 启动 ---------- */

function boot() {
  const params = new URLSearchParams(location.search);
  const initial = params.get("view");
  const joinCode = (params.get("join") || "").trim().toUpperCase();
  if (joinCode) {
    setView("team");
  } else if (initial && VIEWS.some((v) => v.id === initial)) {
    setView(initial);
  }
  render();
  subscribe(() => render());

  const openJoin = (message) => {
    if (!joinCode) return;
    joinModal(joinCode);
    toast(message || "邀请码已填好，确认昵称就能加入");
  };

  if (joinCode) {
    try { history.replaceState(null, "", location.pathname + "?view=team"); } catch (err) { /* ignore */ }
  }

  if (!cloud.enabled) {
    setTimeout(() => openJoin(), 260);
  } else {
    initCloud()
      .then(async () => {
        setCloudUser(cloud.uid);
        const trips = await fetchCloudTrips();
        mergeCloudTrips(trips);
        trips.forEach((t) => syncedHashes.set(t.id, tripHash(t)));
        const invited = joinCode ? getState().trips.find((t) => t.inviteCode.toUpperCase() === joinCode) : null;
        if (invited) setCurrentTrip(invited.id);
        render();
        openJoin();
      })
      .catch((error) => {
        console.warn("云端初始化失败", error);
        toast("云端未连接（" + cloudErrorMessage(error) + "），已进入本地模式", "warn");
        render();
        openJoin("当前为本地模式，邀请链接可能无法跨设备加入");
      });
  }

  onCloudStatus(() => {
    if (cloud.status === "online" || cloud.status === "error") render();
  });

  document.addEventListener("click", onDocumentClick);
  document.addEventListener("submit", onDocumentSubmit);
  document.addEventListener("change", onDocumentChange);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#modalRoot").hidden) closeModal();
  });

  $("#tripSwitchBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    $("#tripMenu").hidden = !$("#tripMenu").hidden;
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#tripSwitcher")) $("#tripMenu").hidden = true;
  });
  $("#brand").addEventListener("click", () => {
    setView("overview");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("#copyInviteMini").addEventListener("click", (e) => {
    e.stopPropagation();
    copyText(currentTrip().inviteCode, "邀请码已复制");
  });

  const fab = document.createElement("button");
  fab.className = "ai-fab";
  fab.type = "button";
  fab.innerHTML = `${icon("i-spark")}<span>AI 助手</span>`;
  fab.addEventListener("click", assistantModal);
  document.body.appendChild(fab);
}

boot();
