/* 数据存储、计算与业务逻辑 */

import { CITIES, CITY_MAP, STYLE_TAGS, EXPENSE_CATEGORY_MAP } from "./data.js";
import { cloud, createCloudTrip, joinCloudTrip, cloudErrorMessage } from "./cloud.js";

const STORAGE_KEY = "tongxing_trip_v1";
const DAY_MS = 86400000;

const listeners = new Set();

/* ---------- 基础工具 ---------- */

export const uid = (prefix = "id") =>
  prefix + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export const money = (n) => {
  const v = round2(n || 0);
  const abs = Math.abs(v);
  const fixed = Number.isInteger(abs) ? abs.toLocaleString("zh-CN") : abs.toLocaleString("zh-CN", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return (v < 0 ? "-" : "") + "¥" + fixed;
};

export const parseISO = (iso) => {
  if (!iso) return new Date();
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

export const toISO = (date) => {
  const d = new Date(date);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
};

export const todayISO = () => toISO(new Date());

export const addDays = (iso, n) => toISO(new Date(parseISO(iso).getTime() + n * DAY_MS));

export const diffDays = (a, b) => Math.round((parseISO(a) - parseISO(b)) / DAY_MS);

export const fmtDate = (iso, withWeek = false) => {
  const d = parseISO(iso);
  const base = d.getMonth() + 1 + "月" + d.getDate() + "日";
  if (!withWeek) return base;
  return base + " · 周" + "日一二三四五六"[d.getDay()];
};

export const weekday = (iso) => "周" + "日一二三四五六"[parseISO(iso).getDay()];

export const endDateOf = (trip) => addDays(trip.startDate, Math.max(1, trip.days) - 1);

export const rangeText = (trip) => {
  const s = parseISO(trip.startDate);
  const e = parseISO(endDateOf(trip));
  if (s.getMonth() === e.getMonth()) {
    return s.getMonth() + 1 + "月" + s.getDate() + "日 — " + e.getDate() + "日";
  }
  return s.getMonth() + 1 + "月" + s.getDate() + "日 — " + (e.getMonth() + 1) + "月" + e.getDate() + "日";
};

export function countdown(trip) {
  const start = parseISO(trip.startDate);
  const today = parseISO(todayISO());
  const end = parseISO(endDateOf(trip));
  if (today < start) return { label: "距出发", value: Math.ceil((start - today) / DAY_MS), unit: "天", state: "before" };
  if (today > end) return { label: "旅行已结束", value: 0, unit: "", state: "after" };
  return { label: "旅行进行中", value: Math.floor((today - start) / DAY_MS) + 1, unit: "天", state: "during" };
}

export function genInviteCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

const median = (arr) => {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

/* ---------- 示例数据 ---------- */

const MEMBER_COLORS = ["#E4572E", "#2A9D8F", "#6C63C7", "#E9A03B", "#4C9F70", "#C05C7E", "#3D7EA6", "#8D6E63"];

function seedMembers() {
  return [
    { id: "m_lin", name: "林一", color: MEMBER_COLORS[0], origin: "北京", budget: 3000, styles: ["摄影", "美食", "公路"], wishes: ["xiamen"], availability: "全程参与", note: "想把毕业照拍成电影感", prefDone: true, role: "organizer" },
    { id: "m_su", name: "苏晴", color: MEMBER_COLORS[1], origin: "上海", budget: 3500, styles: ["海滨", "文艺", "摄影"], wishes: ["xiamen", "dali"], availability: "全程参与", note: "想在海边发一天呆", prefDone: true },
    { id: "m_chen", name: "陈望", color: MEMBER_COLORS[2], origin: "广州", budget: 2800, styles: ["美食", "夜生活", "城市"], wishes: ["chongqing"], availability: "晚到 1 天", note: "美食攻略我包了", prefDone: true },
    { id: "m_zhou", name: "周舟", color: MEMBER_COLORS[3], origin: "成都", budget: 2200, styles: ["山川", "徒步", "躺平"], wishes: ["chuanxi"], availability: "全程参与", note: "预算有限，但体力管够", prefDone: true },
    { id: "m_he", name: "何苗", color: MEMBER_COLORS[4], origin: "武汉", budget: 3200, styles: ["海滨", "美食", "摄影"], wishes: ["qingdao", "xiamen"], availability: "全程参与", note: "带了 3 卷胶片", prefDone: true },
    { id: "m_jiang", name: "江野", color: MEMBER_COLORS[5], origin: "杭州", budget: 2600, styles: ["文艺", "躺平", "古城"], wishes: ["dali"], availability: "早走 1 天", note: "想住带院子的民宿", prefDone: true },
    { id: "m_xu", name: "许知", color: MEMBER_COLORS[6], origin: "南京", budget: 1900, styles: ["美食", "城市", "夜生活"], wishes: ["changsha"], availability: "全程参与", note: "学生党预算，能省则省", prefDone: true },
    { id: "m_tang", name: "唐果", color: MEMBER_COLORS[7], origin: "长沙", budget: null, styles: [], wishes: [], availability: "时间待定", note: "", prefDone: false }
  ];
}

function seedExpenses() {
  const all = ["m_lin", "m_su", "m_chen", "m_zhou", "m_he", "m_jiang", "m_xu", "m_tang"];
  const t = todayISO();
  return [
    { id: "e1", title: "民宿包栋定金", amount: 2400, payerId: "m_lin", participants: all, category: "stay", date: addDays(t, -8), note: "曾厝垵 4 室小院" },
    { id: "e2", title: "去程高铁票", amount: 2960, payerId: "m_chen", participants: all, category: "transport", date: addDays(t, -6), note: "8 人 · 二等座" },
    { id: "e3", title: "民宿尾款", amount: 3600, payerId: "m_lin", participants: all, category: "stay", date: addDays(t, -5), note: "" },
    { id: "e4", title: "鼓浪屿往返船票", amount: 400, payerId: "m_su", participants: all, category: "ticket", date: addDays(t, -4), note: "" },
    { id: "e5", title: "环岛路电动车", amount: 480, payerId: "m_he", participants: ["m_lin", "m_su", "m_he", "m_jiang", "m_tang", "m_xu"], category: "fun", date: addDays(t, -3), note: "6 人 · 半天" },
    { id: "e6", title: "沙坡尾咖啡", amount: 320, payerId: "m_tang", participants: ["m_lin", "m_su", "m_he", "m_tang"], category: "food", date: addDays(t, -2), note: "拍胶片顺便续命" },
    { id: "e7", title: "海鲜大排档", amount: 1280, payerId: "m_chen", participants: all, category: "food", date: addDays(t, -2), note: "八市加工" },
    { id: "e8", title: "日光岩门票", amount: 400, payerId: "m_jiang", participants: all, category: "ticket", date: addDays(t, -1), note: "" },
    { id: "e9", title: "特产伴手礼", amount: 560, payerId: "m_xu", participants: all, category: "other", date: addDays(t, -1), note: "给室友的" },
    { id: "e10", title: "机场拼车", amount: 240, payerId: "m_zhou", participants: ["m_lin", "m_su", "m_chen", "m_zhou", "m_he", "m_xu"], category: "transport", date: addDays(t, -1), note: "" }
  ];
}

function makeMainDemo() {
  const start = addDays(todayISO(), 42);
  const trip = {
    id: "trip_demo",
    name: "毕业旅行 · 去看海",
    demo: true,
    destinationId: "xiamen",
    destinationMode: "known",
    destinationStatus: "decided",
    destinationDecidedBy: "林一",
    destinationDecidedAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    decisionRule: "organizer",
    itineraryConfirmed: true,
    itineraryConfirmedBy: "林一",
    itineraryConfirmedAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
    startDate: start,
    days: 4,
    budgetPerPerson: 3000,
    inviteCode: "GRAD26",
    createdAt: new Date().toISOString(),
    members: seedMembers(),
    candidates: [
      { cityId: "xiamen", votes: ["m_lin", "m_su", "m_he", "m_tang"] },
      { cityId: "dali", votes: ["m_jiang", "m_su", "m_he"] },
      { cityId: "qingdao", votes: ["m_he", "m_lin"] },
      { cityId: "chuanxi", votes: ["m_zhou", "m_chen"] },
      { cityId: "chongqing", votes: ["m_chen", "m_xu"] },
      { cityId: "changsha", votes: ["m_xu", "m_tang"] }
    ],
    itinerary: {},
    expenses: seedExpenses(),
    activity: [
      { id: "a1", text: "林一 创建了这次毕业旅行，目的地定为「厦门」", at: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(), kind: "team" },
      { id: "a2", text: "苏晴、何苗 补全了出行偏好", at: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(), kind: "pref" },
      { id: "a3", text: "陈望 支付了去程高铁票 ¥2,960", at: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(), kind: "money" },
      { id: "a4", text: "林一 确认了 4 天行程", at: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(), kind: "plan" }
    ]
  };
  trip.itinerary = generateItinerary(trip, CITY_MAP.xiamen, trip.members, { seedVotes: true });
  return trip;
}

function makeDecideDemo() {
  const members = [
    { id: "d2_zhou", name: "周野", color: MEMBER_COLORS[0], origin: "北京", budget: 2600, styles: ["海滨", "摄影", "美食"], wishes: ["qingdao"], availability: "全程参与", note: "想拍一组海边胶片", prefDone: true, role: "organizer" },
    { id: "d2_man", name: "林小满", color: MEMBER_COLORS[1], origin: "上海", budget: 2800, styles: ["文艺", "躺平", "海滨"], wishes: ["dali"], availability: "全程参与", note: "住得舒服比打卡重要", prefDone: true },
    { id: "d2_ke", name: "陈可", color: MEMBER_COLORS[2], origin: "广州", budget: 2200, styles: ["美食", "城市", "夜生活"], wishes: ["chongqing"], availability: "晚到 1 天", note: "火锅和夜景必须安排", prefDone: true },
    { id: "d2_da", name: "苏打", color: MEMBER_COLORS[3], origin: "成都", budget: 3200, styles: ["摄影", "山川", "公路"], wishes: ["chuanxi"], availability: "全程参与", note: "想走一条人少的线", prefDone: true },
    { id: "d2_he", name: "何一", color: MEMBER_COLORS[4], origin: "武汉", budget: 2400, styles: ["海滨", "美食"], wishes: ["xiamen", "qingdao"], availability: "全程参与", note: "", prefDone: true },
    { id: "d2_tang", name: "唐唐", color: MEMBER_COLORS[5], origin: "长沙", budget: null, styles: [], wishes: [], availability: "时间待定", note: "", prefDone: false }
  ];
  return {
    id: "trip_demo_decide",
    name: "毕业旅行 · 去哪儿都行",
    demo: true,
    destinationId: null,
    destinationMode: "decide",
    destinationStatus: "undecided",
    destinationDecidedBy: null,
    destinationDecidedAt: null,
    decisionRule: "organizer",
    itineraryConfirmed: false,
    startDate: addDays(todayISO(), 68),
    days: 5,
    budgetPerPerson: 2500,
    inviteCode: "GRAD27",
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
    members,
    candidates: [
      { cityId: "qingdao", votes: ["d2_zhou", "d2_he"] },
      { cityId: "dali", votes: ["d2_man"] },
      { cityId: "chongqing", votes: ["d2_ke"] },
      { cityId: "chuanxi", votes: ["d2_da"] },
      { cityId: "xiamen", votes: ["d2_he"] },
      { cityId: "changsha", votes: [] }
    ],
    itinerary: {},
    expenses: [],
    activity: [
      { id: "b1", text: "周野 创建了这次毕业旅行，等大家一起定目的地", at: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(), kind: "team" },
      { id: "b2", text: "5 位成员填完了偏好，正在等唐唐", at: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(), kind: "pref" },
      { id: "b3", text: "目的地共识已更新，青岛暂时领先", at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), kind: "ai" }
    ]
  };
}

function seedState() {
  const main = makeMainDemo();
  const decide = makeDecideDemo();
  return {
    version: 1,
    currentTripId: main.id,
    meByTrip: { [main.id]: "m_lin", [decide.id]: "d2_zhou" },
    trips: [main, decide]
  };
}

export function normalizeTrip(trip) {
  if (!trip) return trip;
  if (!trip.destinationMode) trip.destinationMode = trip.destinationId ? "known" : "decide";
  if (!trip.destinationStatus) trip.destinationStatus = trip.destinationId ? "decided" : "undecided";
  if (!trip.decisionRule) trip.decisionRule = "organizer";
  if (typeof trip.itineraryConfirmed !== "boolean") {
    trip.itineraryConfirmed = Boolean(trip.demo && Object.values(trip.itinerary || {}).some((list) => list.length));
  }
  if (trip.destinationStatus === "decided" && !trip.destinationDecidedBy && trip.members && trip.members[0]) {
    trip.destinationDecidedBy = trip.members[0].name;
    trip.destinationDecidedAt = trip.createdAt;
  }
  trip.members = trip.members || [];
  trip.candidates = trip.candidates || [];
  trip.itinerary = trip.itinerary || {};
  trip.expenses = trip.expenses || [];
  trip.activity = trip.activity || [];
  trip.settledKeys = trip.settledKeys || [];
  return trip;
}

function migrate(parsed) {
  parsed.trips = (parsed.trips || []).map(normalizeTrip);
  if (parsed.trips.some((t) => t.id === "trip_demo") && !parsed.trips.some((t) => t.id === "trip_demo_decide")) {
    const decide = makeDecideDemo();
    parsed.trips.push(decide);
    parsed.meByTrip = parsed.meByTrip || {};
    parsed.meByTrip[decide.id] = "d2_zhou";
  }
  return parsed;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.trips && parsed.trips.length) {
        const migrated = migrate(parsed);
        persist(migrated);
        return migrated;
      }
    }
  } catch (e) {
    console.warn("读取本地数据失败", e);
  }
  const seeded = seedState();
  persist(seeded);
  return seeded;
}

/* ---------- 状态管理 ---------- */

let state = load();
let cloudUid = null;

function persist(s = state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch (e) {
    console.warn("保存本地数据失败", e);
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  persist();
  listeners.forEach((fn) => fn());
}

export function getState() {
  return state;
}

export function currentTrip() {
  return state.trips.find((t) => t.id === state.currentTripId) || state.trips[0];
}

export function meId() {
  const trip = currentTrip();
  if (trip.cloud && cloudUid && trip.members.some((m) => m.id === cloudUid)) return cloudUid;
  return state.meByTrip[trip.id] || trip.members[0]?.id;
}

export function me() {
  const trip = currentTrip();
  return trip.members.find((m) => m.id === meId()) || trip.members[0];
}

export function memberById(trip, id) {
  return trip.members.find((m) => m.id === id);
}

export function cityOf(trip) {
  return CITY_MAP[trip.destinationId] || CITIES[0];
}

export function setCurrentTrip(id) {
  state.currentTripId = id;
  emit();
}

export function setView(view) {
  state.ui = state.ui || {};
  state.ui.view = view;
  emit();
}

export function currentView() {
  return (state.ui && state.ui.view) || "overview";
}

export function addActivity(trip, text, kind = "team") {
  trip.activity = trip.activity || [];
  trip.activity.unshift({ id: uid("a"), text, at: new Date().toISOString(), kind });
  trip.activity = trip.activity.slice(0, 24);
}

/* ---------- 行程生成 ---------- */

function voteSeed(members, idx, ratio = 0.72) {
  return members
    .filter((m, j) => ((idx + 1) * 7 + j * 3) % 10 < ratio * 10)
    .map((m) => m.id);
}

export function generateItinerary(trip, city, members, options = {}) {
  if (!city) return {};
  const { seedVotes = false } = options;
  const days = clamp(Number(trip.days) || 3, 1, 7);
  const all = city?.spots || [];
  const daySpots = all.filter((s) => s.type === "spot" || s.type === "fun" || s.type === "transport");
  const foods = all.filter((s) => s.type === "food");
  const nights = all.filter((s) => s.type === "night");
  const result = {};
  let itemIndex = 0;

  const prefs = members.filter((m) => m.prefDone);
  const styleCount = {};
  prefs.forEach((m) => (m.styles || []).forEach((s) => { styleCount[s] = (styleCount[s] || 0) + 1; }));
  const budgets = prefs.map((m) => Number(m.budget) || 0).filter((n) => n > 0);
  const avgBudget = budgets.length ? budgets.reduce((a, b) => a + b, 0) / budgets.length : 0;
  const keywords = {
    "海滨": ["海", "岛", "沙滩", "环岛", "船", "日落", "浪"],
    "文艺": ["书店", "咖啡", "老别墅", "艺术", "文创", "教堂", "街"],
    "美食": ["餐", "小吃", "海鲜", "夜市", "咖啡", "排档", "茶"],
    "摄影": ["日落", "夜景", "拍照", "老城", "环岛", "海"],
    "夜生活": ["夜市", "酒吧", "夜游", "夜景"],
    "山川": ["山", "湖", "徒步", "溪", "草原"],
    "徒步": ["徒步", "山", "步道", "环岛"],
    "古城": ["古城", "古镇", "老街", "寺"],
    "躺平": ["咖啡", "民宿", "沙滩", "公园", "茶馆"],
    "公路": ["环岛", "公路", "骑行", "自驾"],
    "城市": ["街", "市", "广场", "地铁", "夜市"]
  };
  const scoreSpot = (spot) => {
    const text = (spot.title || "") + " " + (spot.place || "") + " " + (spot.desc || "");
    let score = 0;
    Object.entries(styleCount).forEach(([style, n]) => {
      const words = keywords[style] || [style];
      if (words.some((w) => text.includes(w))) score += n * 2;
    });
    if (avgBudget && Number(spot.cost) > avgBudget * 0.22) score -= 1.5;
    if (Number(spot.cost) === 0) score += 0.5;
    return score;
  };
  const sortPool = (arr) => arr
    .map((s, i) => ({ s, i, score: scoreSpot(s) }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((x) => x.s);

  const pools = { spot: sortPool(daySpots), food: sortPool(foods), night: sortPool(nights) };
  const used = { spot: 0, food: 0, night: 0 };

  const take = (kind) => {
    const pool = pools[kind];
    if (!pool || used[kind] >= pool.length) return null;
    return pool[used[kind]++];
  };

  const make = (day, time, kind, fallback) => {
    const spot = take(kind);
    const item = {
      id: uid("i"),
      day,
      time,
      title: spot ? spot.title : fallback.title,
      place: spot ? spot.place : fallback.place || "自由活动",
      type: spot ? spot.type : kind === "food" ? "food" : kind === "night" ? "night" : "fun",
      cost: spot ? spot.cost : fallback.cost || 0,
      duration: spot ? spot.duration : fallback.duration || "1.5h",
      note: spot ? spot.desc : fallback.note || "留给临时起意的时间",
      votes: seedVotes ? voteSeed(members, itemIndex) : []
    };
    itemIndex++;
    return item;
  };

  const lunch = (d) => make(d, "12:00", "food", { title: "午餐 · 本地小吃", place: "住处附近", cost: 55, duration: "1.5h", note: "跟着本地人排队的那家准没错" });
  const dinner = (d) => make(d, "19:00", "food", { title: "晚餐 · 一起下馆子", place: "老城区", cost: 85, duration: "2h", note: "今天想吃点好的" });

  for (let d = 1; d <= days; d++) {
    const list = [];
    if (days === 1) {
      list.push({ id: uid("i"), day: d, time: "09:30", title: "抵达" + city.name + " · 放下行李", place: "车站 / 机场", type: "transport", cost: 30, duration: "1.5h", note: "集合、买杯喝的，开始这趟旅行", votes: seedVotes ? voteSeed(members, 0) : [] });
      itemIndex++;
      list.push(lunch(d));
      list.push(make(d, "14:00", "spot", { title: "城市漫步", cost: 0, duration: "2h" }));
      list.push(dinner(d));
      list.push(make(d, "21:00", "night", { title: "夜色散步", cost: 0, duration: "1.5h" }));
    } else if (d === 1) {
      list.push({ id: uid("i"), day: d, time: "14:00", title: "抵达" + city.name + " · 入住民宿", place: "车站 / 机场", type: "transport", cost: 30, duration: "1.5h", note: "集合、放下行李，先去买杯喝的", votes: seedVotes ? voteSeed(members, 0) : [] });
      itemIndex++;
      list.push(make(d, "16:30", "spot", { title: "老城随便走走", cost: 0, duration: "2h" }));
      list.push(dinner(d));
      if (days >= 3) list.push(make(d, "21:00", "night", { title: "夜色散步", cost: 0, duration: "1.5h" }));
    } else if (d === days) {
      list.push(make(d, "09:00", "spot", { title: "最后的 city walk", cost: 0, duration: "2h" }));
      list.push(lunch(d));
      list.push({ id: uid("i"), day: d, time: "14:00", title: "返程 · 打包一杯咖啡", place: "车站 / 机场", type: "transport", cost: 30, duration: "2h", note: "记得清点证件和充电器", votes: seedVotes ? voteSeed(members, 5) : [] });
      itemIndex++;
    } else {
      list.push(make(d, "09:00", "spot", { title: "早上好 · 慢慢起床", cost: 0, duration: "2h" }));
      list.push(lunch(d));
      list.push(make(d, "14:00", "spot", { title: "下午的重头戏", cost: 0, duration: "2.5h" }));
      list.push(make(d, "16:30", "spot", { title: "顺路的小惊喜", cost: 0, duration: "1.5h" }));
      list.push(dinner(d));
      if (days >= 4) list.push(make(d, "21:00", "night", { title: "夜游 · 不想太早回去", cost: 0, duration: "1.5h" }));
    }
    result[d] = list.sort((a, b) => a.time.localeCompare(b.time));
  }
  return result;
}

/* ---------- 计算：目的地匹配 ---------- */

export function scoreCityForMember(trip, city, member) {
  if (!member || !member.prefDone) return null;
  const budget = Number(member.budget) || 0;
  let budgetScore = 70;
  if (budget > 0) {
    if (city.avgCost <= budget) {
      budgetScore = clamp(100 - Math.max(0, budget - city.avgCost) / 900, 82, 100);
    } else {
      budgetScore = clamp(100 - ((city.avgCost - budget) / Math.max(budget, 1)) * 165, 18, 98);
    }
  }
  const styles = member.styles || [];
  const overlap = styles.filter((s) => city.tags.includes(s));
  let styleScore = 58;
  if (styles.length) styleScore = clamp(45 + (overlap.length / Math.min(3, styles.length)) * 60, 40, 100);
  const wish = (member.wishes || []).includes(city.id) ? 100 : 42;
  const month = parseISO(trip.startDate).getMonth() + 1;
  const season = city.bestMonths.includes(month) ? 100 : 58;
  const raw = budgetScore * 0.4 + styleScore * 0.34 + wish * 0.16 + season * 0.1;
  return Math.round(clamp(raw, 18, 99));
}

export function cityInsight(trip, city) {
  const candidate = trip.candidates.find((c) => c.cityId === city.id) || { votes: [] };
  const voters = candidate.votes.map((id) => memberById(trip, id)).filter(Boolean);
  const prefs = trip.members.filter((m) => m.prefDone);
  const votedByMe = voters.some((m) => m.id === meId());
  if (!prefs.length) {
    return {
      city,
      candidate,
      voters,
      score: null,
      prefAvg: null,
      medianBudget: 0,
      canAfford: 0,
      overBudget: [],
      reasons: ["等大家填完偏好后，生成推荐理由"],
      votedByMe
    };
  }
  const scores = prefs.map((m) => scoreCityForMember(trip, city, m)).filter((n) => n != null);
  const prefAvg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 60;

  const budgets = prefs.map((m) => Number(m.budget) || 0).filter((n) => n > 0);
  const medianBudget = median(budgets);
  const canAfford = prefs.filter((m) => (Number(m.budget) || 0) >= city.avgCost).length;
  const overBudget = prefs.filter((m) => (Number(m.budget) || 0) > 0 && Number(m.budget) < city.avgCost);
  const styleCount = {};
  prefs.forEach((m) => (m.styles || []).forEach((s) => {
    if (city.tags.includes(s)) styleCount[s] = (styleCount[s] || 0) + 1;
  }));
  const topStyles = Object.entries(styleCount).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const wishers = prefs.filter((m) => (m.wishes || []).includes(city.id));
  const month = parseISO(trip.startDate).getMonth() + 1;
  const inSeason = city.bestMonths.includes(month);

  const voteRatio = trip.members.length ? voters.length / trip.members.length : 0;
  const score = Math.round(clamp(prefAvg * 0.88 + voteRatio * 12, 10, 99));

  const reasons = [];
  if (canAfford > 0) reasons.push(canAfford + " 人的预算能覆盖预估人均 " + money(city.avgCost));
  if (overBudget.length && overBudget.length <= 2) reasons.push(overBudget.map((m) => m.name).join("、") + " 需要把预算再抬一点");
  if (topStyles.length) reasons.push(topStyles[0][0] + " / " + (topStyles[1] ? topStyles[1][0] : "在地体验") + " 与 " + topStyles[0][1] + " 人撞个满怀");
  if (wishers.length) reasons.push(wishers.length + " 人把它写进了心愿清单");
  if (inSeason) reasons.push(month + " 月正值最佳旅行季");

  return {
    city,
    candidate,
    voters,
    score,
    prefAvg: Math.round(prefAvg),
    medianBudget,
    canAfford,
    overBudget,
    reasons,
    votedByMe: voters.some((m) => m.id === meId())
  };
}

export function rankedCities(trip) {
  const value = (x) => (x.score == null ? -1 : x.score);
  return CITIES.map((c) => cityInsight(trip, c)).sort((a, b) => value(b) - value(a) || b.voters.length - a.voters.length);
}

export function consensusTags(trip) {
  const count = {};
  trip.members.filter((m) => m.prefDone).forEach((m) => (m.styles || []).forEach((s) => { count[s] = (count[s] || 0) + 1; }));
  return Object.entries(count).sort((a, b) => b[1] - a[1]).map(([tag, n]) => ({ tag, n }));
}

export function budgetRange(trip) {
  const budgets = trip.members.filter((m) => m.prefDone && Number(m.budget) > 0).map((m) => Number(m.budget));
  if (!budgets.length) return null;
  return { min: Math.min(...budgets), max: Math.max(...budgets), median: median(budgets) };
}

/* ---------- 计算：费用 ---------- */

export function balanceTable(trip) {
  const rows = {};
  trip.members.forEach((m) => { rows[m.id] = { member: m, paid: 0, share: 0, balance: 0 }; });
  trip.expenses.forEach((e) => {
    if (rows[e.payerId]) rows[e.payerId].paid += Number(e.amount) || 0;
    const ps = (e.participants || []).filter((id) => rows[id]);
    if (!ps.length) return;
    const per = (Number(e.amount) || 0) / ps.length;
    ps.forEach((id) => { rows[id].share += per; });
  });
  return Object.values(rows).map((r) => {
    r.paid = round2(r.paid);
    r.share = round2(r.share);
    r.balance = round2(r.paid - r.share);
    return r;
  });
}

export function expenseStats(trip) {
  const total = trip.expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const perPerson = trip.members.length ? total / trip.members.length : 0;
  const byCategory = {};
  trip.expenses.forEach((e) => {
    byCategory[e.category] = (byCategory[e.category] || 0) + (Number(e.amount) || 0);
  });
  const categories = Object.entries(byCategory)
    .map(([id, amount]) => ({ ...(EXPENSE_CATEGORY_MAP[id] || { id, name: id, color: "#8D8378", icon: "🧾" }), amount }))
    .sort((a, b) => b.amount - a.amount);
  return { total, perPerson, categories };
}

export function settlementPlan(trip) {
  const rows = balanceTable(trip).map((r) => ({ id: r.member.id, name: r.member.name, color: r.member.color, balance: r.balance }));
  const creditors = rows.filter((r) => r.balance > 0.01).sort((a, b) => b.balance - a.balance);
  const debtors = rows.filter((r) => r.balance < -0.01).sort((a, b) => a.balance - b.balance);
  const transfers = [];
  let i = 0;
  let j = 0;
  let guard = 0;
  while (i < debtors.length && j < creditors.length && guard < 100) {
    guard++;
    const d = debtors[i];
    const c = creditors[j];
    const amount = Math.min(-d.balance, c.balance);
    if (amount > 0.01) {
      transfers.push({
        key: d.id + ">" + c.id,
        fromId: d.id,
        toId: c.id,
        from: d.name,
        fromColor: d.color,
        to: c.name,
        toColor: c.color,
        amount: round2(amount)
      });
      d.balance = round2(d.balance + amount);
      c.balance = round2(c.balance - amount);
    }
    if (-d.balance <= 0.01) i++;
    if (c.balance <= 0.01) j++;
  }
  return transfers;
}

export function itineraryStats(trip) {
  const items = Object.values(trip.itinerary || {}).flat();
  const cost = items.reduce((s, i) => s + (Number(i.cost) || 0), 0);
  return { items: items.length, cost };
}

export function myBalance(trip) {
  const id = meId();
  return balanceTable(trip).find((r) => r.member.id === id);
}

/* ---------- 业务操作 ---------- */

export function toggleCityVote(cityId) {
  const trip = currentTrip();
  if (trip.destinationStatus === "decided") return false;
  const candidate = trip.candidates.find((c) => c.cityId === cityId);
  if (!candidate) return false;
  const id = meId();
  const idx = candidate.votes.indexOf(id);
  if (idx >= 0) candidate.votes.splice(idx, 1);
  else candidate.votes.push(id);
  emit();
  return idx < 0;
}

export function isOrganizer(trip = currentTrip()) {
  if (!trip) return false;
  if (trip.demo) return true;
  if (trip.ownerId && cloudUid && trip.ownerId === cloudUid) return true;
  return me()?.role === "organizer";
}

export function decideDestination(cityId) {
  const trip = currentTrip();
  const city = CITY_MAP[cityId];
  if (!city) return { ok: false, error: "没有找到这个目的地" };
  if (!isOrganizer(trip)) return { ok: false, error: "只有组织者可以确认目的地" };
  const hadPlan = Object.values(trip.itinerary || {}).some((list) => list.length);
  const changed = trip.destinationId !== cityId || trip.destinationStatus !== "decided";
  trip.destinationId = cityId;
  trip.destinationStatus = "decided";
  trip.destinationDecidedBy = me()?.name || "";
  trip.destinationDecidedAt = new Date().toISOString();
  if (changed) {
    trip.itinerary = {};
    trip.itineraryConfirmed = false;
    addActivity(trip, (me()?.name || "组织者") + " 把目的地定为「" + city.name + "」" + (hadPlan ? "，原行程已清空" : ""), "team");
  }
  emit();
  return { ok: true, changed, hadPlan, city };
}

export function setDestination(cityId) {
  return decideDestination(cityId);
}

export function reopenDestination() {
  const trip = currentTrip();
  if (!isOrganizer(trip)) return { ok: false, error: "只有组织者可以重新讨论目的地" };
  if (!trip.destinationId) return { ok: true, changed: false };
  trip.destinationId = null;
  trip.destinationStatus = "undecided";
  trip.destinationMode = "decide";
  trip.itinerary = {};
  trip.itineraryConfirmed = false;
  trip.destinationDecidedBy = null;
  trip.destinationDecidedAt = null;
  addActivity(trip, "重新开始讨论目的地，原行程已清空", "team");
  emit();
  return { ok: true, changed: true };
}

export function regenerateItinerary() {
  const trip = currentTrip();
  if (!trip.destinationId) return { ok: false, error: "先确定目的地" };
  if (!isOrganizer(trip)) return { ok: false, error: "只有组织者可以重新生成行程" };
  const city = cityOf(trip);
  const prefs = trip.members.filter((m) => m.prefDone).length;
  trip.itinerary = generateItinerary(trip, city, trip.members);
  trip.itineraryConfirmed = false;
  addActivity(trip, prefs
    ? "根据 " + prefs + " 位成员的偏好，生成了 " + trip.days + " 天行程草稿，等待确认"
    : "生成了一版行程草稿；大家填完偏好后可以重新生成", "ai");
  emit();
  return { ok: true };
}

export function confirmItinerary() {
  const trip = currentTrip();
  const items = Object.values(trip.itinerary || {}).reduce((n, list) => n + list.length, 0);
  if (!items) return { ok: false, error: "先生成一版行程" };
  if (!isOrganizer(trip)) return { ok: false, error: "只有组织者可以确认行程" };
  trip.itineraryConfirmed = true;
  trip.itineraryConfirmedBy = me()?.name || "";
  trip.itineraryConfirmedAt = new Date().toISOString();
  addActivity(trip, (me()?.name || "组织者") + " 确认了 " + trip.days + " 天行程", "plan");
  emit();
  return { ok: true };
}

export function addItineraryItem(day, payload) {
  const trip = currentTrip();
  trip.itinerary = trip.itinerary || {};
  trip.itinerary[day] = trip.itinerary[day] || [];
  trip.itinerary[day].push({
    id: uid("i"),
    day,
    time: payload.time || "12:00",
    title: payload.title,
    place: payload.place || "",
    type: payload.type || "spot",
    cost: Number(payload.cost) || 0,
    duration: payload.duration || "1.5h",
    note: payload.note || "",
    votes: [meId()]
  });
  trip.itinerary[day].sort((a, b) => a.time.localeCompare(b.time));
  trip.itineraryConfirmed = false;
  addActivity(trip, (me()?.name || "有人") + " 在 D" + day + " 加了一项「" + payload.title + "」", "plan");
  emit();
}

export function removeItineraryItem(day, itemId) {
  const trip = currentTrip();
  const list = trip.itinerary[day] || [];
  const item = list.find((i) => i.id === itemId);
  trip.itinerary[day] = list.filter((i) => i.id !== itemId);
  trip.itineraryConfirmed = false;
  if (item) addActivity(trip, (me()?.name || "有人") + " 移除了「" + item.title + "」", "plan");
  emit();
}

export function moveItineraryItem(day, itemId, dir) {
  const trip = currentTrip();
  const list = trip.itinerary[day] || [];
  const idx = list.findIndex((i) => i.id === itemId);
  const target = idx + dir;
  if (idx < 0 || target < 0 || target >= list.length) return;
  const tmp = list[idx].time;
  list[idx].time = list[target].time;
  list[target].time = tmp;
  trip.itineraryConfirmed = false;
  emit();
}

export function toggleItemVote(day, itemId) {
  const trip = currentTrip();
  const item = (trip.itinerary[day] || []).find((i) => i.id === itemId);
  if (!item) return false;
  item.votes = item.votes || [];
  const id = meId();
  const idx = item.votes.indexOf(id);
  if (idx >= 0) item.votes.splice(idx, 1);
  else item.votes.push(id);
  emit();
  return idx < 0;
}

export function addExpense(payload) {
  const trip = currentTrip();
  const payer = memberById(trip, payload.payerId);
  trip.expenses.unshift({
    id: uid("e"),
    title: payload.title,
    amount: round2(Number(payload.amount) || 0),
    payerId: payload.payerId,
    participants: payload.participants && payload.participants.length ? payload.participants : trip.members.map((m) => m.id),
    category: payload.category || "other",
    date: payload.date || todayISO(),
    note: payload.note || ""
  });
  trip.settledKeys = [];
  addActivity(trip, (payer?.name || "有人") + " 记了一笔「" + payload.title + "」" + money(payload.amount), "money");
  emit();
}

export function updateExpense(id, payload) {
  const trip = currentTrip();
  const e = trip.expenses.find((x) => x.id === id);
  if (!e) return;
  Object.assign(e, {
    title: payload.title,
    amount: round2(Number(payload.amount) || 0),
    payerId: payload.payerId,
    participants: payload.participants && payload.participants.length ? payload.participants : trip.members.map((m) => m.id),
    category: payload.category || "other",
    date: payload.date || todayISO(),
    note: payload.note || ""
  });
  trip.settledKeys = [];
  addActivity(trip, (me()?.name || "有人") + " 修改了费用「" + payload.title + "」", "money");
  emit();
}

export function removeExpense(id) {
  const trip = currentTrip();
  const e = trip.expenses.find((x) => x.id === id);
  trip.expenses = trip.expenses.filter((x) => x.id !== id);
  trip.settledKeys = [];
  if (e) addActivity(trip, (me()?.name || "有人") + " 删除了费用「" + e.title + "」", "money");
  emit();
}

export function toggleSettled(key) {
  const trip = currentTrip();
  trip.settledKeys = trip.settledKeys || [];
  const idx = trip.settledKeys.indexOf(key);
  if (idx >= 0) trip.settledKeys.splice(idx, 1);
  else trip.settledKeys.push(key);
  emit();
  return idx < 0;
}

export function removeMember(memberId) {
  const trip = currentTrip();
  if (memberId === meId()) return false;
  const member = memberById(trip, memberId);
  if (!member) return false;
  const remaining = trip.members.filter((m) => m.id !== memberId);
  if (!remaining.length) return false;
  const fallback = remaining.find((m) => m.role === "organizer") || remaining[0];
  trip.members = remaining;
  trip.candidates.forEach((c) => { c.votes = (c.votes || []).filter((v) => v !== memberId); });
  Object.values(trip.itinerary || {}).forEach((list) => list.forEach((item) => {
    item.votes = (item.votes || []).filter((v) => v !== memberId);
  }));
  trip.expenses.forEach((e) => {
    if (e.payerId === memberId) e.payerId = fallback.id;
    e.participants = (e.participants || []).filter((p) => p !== memberId);
    if (!e.participants.length) e.participants = trip.members.map((m) => m.id);
  });
  trip.settledKeys = [];
  addActivity(trip, (me()?.name || "有人") + " 把 " + member.name + " 移出了队伍", "team");
  emit();
  return true;
}

export function saveMember(memberId, payload) {
  const trip = currentTrip();
  const member = memberById(trip, memberId);
  if (!member) return;
  Object.assign(member, payload);
  member.prefDone = true;
  addActivity(trip, member.name + " 更新了出行偏好", "pref");
  emit();
}

export function setCloudUser(uid) {
  cloudUid = uid || null;
  if (cloudUid) {
    state.trips.forEach((t) => {
      if (t.cloud && t.members.some((m) => m.id === cloudUid)) state.meByTrip[t.id] = cloudUid;
    });
  }
  persist();
}

export function mergeCloudTrips(trips) {
  const normalized = trips.map(normalizeTrip);
  const cloudIds = new Set(normalized.map((t) => t.id));
  const locals = state.trips.filter((t) => !t.cloud && !cloudIds.has(t.id));
  state.trips = [...normalized, ...locals];
  normalized.forEach((t) => {
    if (cloudUid && t.members.some((m) => m.id === cloudUid)) state.meByTrip[t.id] = cloudUid;
  });
  if (!state.trips.some((t) => t.id === state.currentTripId)) {
    state.currentTripId = state.trips[0]?.id;
  }
  persist();
}

export function upsertCloudTrip(trip) {
  trip = normalizeTrip(trip);
  const idx = state.trips.findIndex((t) => t.id === trip.id);
  if (idx >= 0) state.trips[idx] = trip;
  else state.trips.unshift(trip);
  if (cloudUid && trip.members.some((m) => m.id === cloudUid)) state.meByTrip[trip.id] = cloudUid;
  persist();
}

export function dropTripLocal(tripId) {
  state.trips = state.trips.filter((t) => t.id !== tripId);
  delete state.meByTrip[tripId];
  if (state.currentTripId === tripId) state.currentTripId = state.trips[0]?.id;
  persist();
}

function buildTrip(payload, members) {
  const meName = payload.name || "我";
  const mode = payload.destinationMode === "known" && payload.destinationId ? "known" : "decide";
  const destinationId = mode === "known" ? payload.destinationId : null;
  const city = destinationId ? CITY_MAP[destinationId] : null;
  const now = new Date().toISOString();
  return {
    id: uid("trip"),
    name: payload.tripName,
    destinationId,
    destinationMode: mode,
    destinationStatus: destinationId ? "decided" : "undecided",
    destinationDecidedBy: destinationId ? meName : null,
    destinationDecidedAt: destinationId ? now : null,
    decisionRule: "organizer",
    startDate: payload.startDate || addDays(todayISO(), 30),
    days: clamp(Number(payload.days) || 3, 1, 7),
    budgetPerPerson: Number(payload.budget) || 3000,
    inviteCode: genInviteCode(),
    createdAt: now,
    members,
    candidates: CITIES.map((c) => ({ cityId: c.id, votes: [] })),
    itinerary: {},
    itineraryConfirmed: false,
    expenses: [],
    activity: [{
      id: uid("a"),
      text: meName + (city ? " 创建了这次旅行，目的地「" + city.name + "」" : " 创建了这次旅行，等大家一起定目的地"),
      at: now,
      kind: "team"
    }]
  };
}

function newMember(name, payload, isOrganizer = false, id = null) {
  return {
    id: id || uid("m"),
    name,
    color: MEMBER_COLORS[0],
    origin: payload.origin || "",
    budget: Number(payload.budget) || null,
    styles: payload.styles || [],
    wishes: payload.wishes || [],
    availability: payload.availability || (isOrganizer ? "全程参与" : "时间待定"),
    note: payload.note || "",
    prefDone: Boolean(payload.styles && payload.styles.length),
    role: isOrganizer ? "organizer" : "member"
  };
}

export async function joinTrip(code, payload) {
  const normalized = String(code || "").trim().toUpperCase();
  const name = String(payload.name || "").trim();
  if (!name) return { ok: false, error: "先填一个昵称" };

  if (cloud.enabled && cloud.status === "online" && cloudUid) {
    const colorIndex = [...cloudUid].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % MEMBER_COLORS.length;
    const cloudMember = {
      ...newMember(name, payload, false, cloudUid),
      color: MEMBER_COLORS[colorIndex]
    };
    try {
      const serverTrip = await joinCloudTrip(normalized, cloudMember);
      upsertCloudTrip(serverTrip);
      state.currentTripId = serverTrip.id;
      state.meByTrip[serverTrip.id] = cloudUid;
      addActivity(serverTrip, name + " 通过邀请链接加入了队伍", "team");
      emit();
      return {
        ok: true,
        trip: serverTrip,
        member: serverTrip.members.find((m) => m.id === cloudUid) || cloudMember
      };
    } catch (error) {
      const msg = cloudErrorMessage(error);
      if (!msg.includes("邀请码不存在")) return { ok: false, error: msg };
      // 云端没有这个邀请码，继续尝试本地演示队伍
    }
  }

  const target = state.trips.find((t) => t.inviteCode.toUpperCase() === normalized);
  if (!target) return { ok: false, error: "没有找到这个邀请码，检查一下大小写？" };
  if (target.members.some((m) => m.name === name)) {
    return { ok: false, error: "这个昵称已经在队伍里啦，换一个吧" };
  }
  const member = newMember(name, payload, false, null);
  member.color = MEMBER_COLORS[target.members.length % MEMBER_COLORS.length];
  target.members.push(member);
  addActivity(target, member.name + " 通过邀请码加入了队伍", "team");
  state.currentTripId = target.id;
  state.meByTrip[target.id] = member.id;
  emit();
  return { ok: true, trip: target, member };
}

export async function createTrip(payload) {
  const meName = payload.name || "我";
  const meMember = newMember(meName, payload, true, cloudUid || null);

  if (cloud.enabled && cloud.status === "online" && cloudUid) {
    const draft = buildTrip(payload, []);
    try {
      const serverTrip = await createCloudTrip(draft, meMember);
      state.trips.unshift(serverTrip);
      state.currentTripId = serverTrip.id;
      state.meByTrip[serverTrip.id] = cloudUid;
      emit();
      return serverTrip;
    } catch (error) {
      const localTrip = buildTrip(payload, [meMember]);
      localTrip._cloudError = cloudErrorMessage(error);
      state.trips.unshift(localTrip);
      state.currentTripId = localTrip.id;
      state.meByTrip[localTrip.id] = meMember.id;
      emit();
      return localTrip;
    }
  }

  const trip = buildTrip(payload, [meMember]);
  state.trips.unshift(trip);
  state.currentTripId = trip.id;
  state.meByTrip[trip.id] = meMember.id;
  emit();
  return trip;
}

export function switchMe(memberId) {
  const trip = currentTrip();
  if (!trip.members.some((m) => m.id === memberId)) return;
  state.meByTrip[trip.id] = memberId;
  emit();
}

export function resetDemo() {
  state = seedState();
  emit();
}

export function updateTripSettings(payload) {
  const trip = currentTrip();
  Object.assign(trip, payload);
  if (payload.days) trip.days = clamp(Number(payload.days), 1, 7);
  if (payload.days || payload.startDate) trip.itineraryConfirmed = false;
  emit();
}
