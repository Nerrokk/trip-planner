/* Supabase 云端协作：匿名登录、旅行读写、实时同步 */

import { SUPABASE_URL, SUPABASE_KEY, CLOUD_ENABLED } from "./config.js";

export const cloud = {
  enabled: CLOUD_ENABLED,
  status: CLOUD_ENABLED ? "idle" : "off", // idle | connecting | online | error | off
  uid: null,
  error: null,
  client: null
};

let client = null;
let initPromise = null;
let vendorPromise = null;
const statusListeners = new Set();

function setStatus(status, error = null) {
  cloud.status = status;
  cloud.error = error;
  statusListeners.forEach((fn) => {
    try { fn(cloud); } catch (e) { console.warn(e); }
  });
}

export function onCloudStatus(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

export function cloudStatusLabel() {
  if (!cloud.enabled) return "本地模式";
  if (cloud.status === "online") return "在线协作";
  if (cloud.status === "connecting") return "连接中";
  if (cloud.status === "error") return "离线";
  return "准备中";
}

export function cloudErrorMessage(error) {
  const msg = (error && (error.message || error.error_description)) || String(error || "");
  if (msg.includes("Anonymous sign-ins are disabled")) return "匿名登录未开启，请在 Supabase 控制台打开";
  if (msg.includes("invite_not_found")) return "邀请码不存在，或这趟旅行还没同步到云端";
  if (msg.includes("not_member")) return "你已不在这个队伍里";
  if (msg.includes("not_organizer")) return "只有组织者可以执行这个操作";
  if (msg.includes("duplicate key") || msg.includes("23505")) return "邀请码重复，请重试";
  if (msg.includes("Failed to fetch") || msg.includes("NetworkError")) return "网络连接失败，请稍后重试";
  return msg || "云端操作失败";
}

function loadVendor() {
  if (window.supabase && window.supabase.createClient) return Promise.resolve();
  if (vendorPromise) return vendorPromise;
  vendorPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("vendor/supabase.js", import.meta.url).href;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("云端组件加载失败"));
    document.head.appendChild(script);
  });
  return vendorPromise;
}

export async function initCloud() {
  if (!CLOUD_ENABLED) {
    setStatus("off");
    return null;
  }
  if (initPromise) return initPromise;
  setStatus("connecting");

  initPromise = (async () => {
    await loadVendor();
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error("云端组件未就绪");
    }
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    cloud.client = client;

    let { data: { session } } = await client.auth.getSession();
    if (!session) {
      const { error } = await client.auth.signInAnonymously();
      if (error) throw error;
      const res = await client.auth.getSession();
      session = res.data.session;
    }
    if (!session || !session.user) throw new Error("匿名登录失败");

    cloud.uid = session.user.id;
    setStatus("online");
    return client;
  })()
    .catch((error) => {
      setStatus("error", cloudErrorMessage(error));
      throw error;
    });

  return initPromise;
}

/* ---------- 数据映射 ---------- */

export function rowToTrip(row) {
  const data = { ...(row.data || {}) };
  data.id = row.id;
  data.name = row.name;
  data.inviteCode = row.invite_code;
  data.ownerId = row.owner_id;
  data.cloud = true;
  data._version = row.version;
  data.updatedAt = row.updated_at;
  data.members = data.members || [];
  data.candidates = data.candidates || [];
  data.itinerary = data.itinerary || {};
  data.expenses = data.expenses || [];
  data.activity = data.activity || [];
  data.settledKeys = data.settledKeys || [];
  return data;
}

export function cloudTripPayload(trip) {
  const { id, name, inviteCode, ownerId, cloud: _cloud, _version, updatedAt, demo, ...rest } = trip;
  return rest;
}

function memberPayload(member) {
  const { id, ...rest } = member;
  return rest;
}

/* ---------- 读写 ---------- */

export async function fetchCloudTrips() {
  if (!client) return [];
  const { data, error } = await client
    .from("trips")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(rowToTrip);
}

export async function createCloudTrip(trip, member) {
  if (!client) throw new Error("云端未连接");
  const payload = { ...cloudTripPayload(trip), members: [] };
  const { data, error } = await client.rpc("create_trip", {
    p_name: trip.name,
    p_invite_code: trip.inviteCode,
    p_data: payload,
    p_member: memberPayload(member)
  });
  if (error) throw error;
  return rowToTrip(data);
}

export async function joinCloudTrip(code, member) {
  if (!client) throw new Error("云端未连接");
  const { data, error } = await client.rpc("join_trip", {
    p_code: code,
    p_member: memberPayload(member)
  });
  if (error) throw error;
  return rowToTrip(data);
}

export async function saveCloudTrip(trip) {
  if (!client || !trip.cloud) return null;
  const version = Number(trip._version) || 1;
  const { data, error } = await client.rpc("save_trip", {
    p_trip_id: trip.id,
    p_data: cloudTripPayload(trip),
    p_version: version
  });
  if (error) throw error;
  if (data && data.conflict) {
    return { conflict: true, trip: rowToTrip(data.trip) };
  }
  const serverTrip = rowToTrip(data.trip);
  trip._version = serverTrip._version;
  return { conflict: false, trip: serverTrip };
}

const saveTimers = new Map();
const saveChains = new Map();

export function queueCloudSave(trip, handlers = {}) {
  if (!trip || !trip.cloud || !client) return;
  clearTimeout(saveTimers.get(trip.id));
  saveTimers.set(trip.id, setTimeout(() => {
    saveTimers.delete(trip.id);
    const prev = saveChains.get(trip.id) || Promise.resolve();
    const next = prev
      .then(() => saveCloudTrip(trip))
      .then((result) => {
        if (!result) return;
        if (result.conflict) handlers.onConflict && handlers.onConflict(result.trip);
        else handlers.onSaved && handlers.onSaved(result.trip);
      })
      .catch((error) => {
        handlers.onError && handlers.onError(error);
      });
    saveChains.set(trip.id, next);
  }, 450));
}

/* ---------- 实时订阅 ---------- */

let channel = null;
let channelTripId = null;

export function unsubscribeCloudTrip() {
  if (channel && client) {
    try { client.removeChannel(channel); } catch (e) { console.warn(e); }
  }
  channel = null;
  channelTripId = null;
}

export function subscribeCloudTrip(tripId, onChange, onState) {
  if (!client || !tripId) return;
  if (channelTripId === tripId && channel) return;
  unsubscribeCloudTrip();
  channelTripId = tripId;
  channel = client
    .channel("trip:" + tripId)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "trips", filter: "id=eq." + tripId },
      (payload) => {
        if (payload && payload.new) onChange && onChange(rowToTrip(payload.new));
      }
    )
    .subscribe((state) => {
      if (onState) onState(state);
    });
}

/* ---------- 成员管理 ---------- */

export async function removeCloudMember(tripId, memberId) {
  if (!client) throw new Error("云端未连接");
  const { error } = await client.rpc("remove_trip_member", {
    p_trip: tripId,
    p_member: memberId
  });
  if (error) throw error;
}

export async function leaveCloudTrip(tripId) {
  if (!client) throw new Error("云端未连接");
  const { error } = await client.rpc("leave_trip", { p_trip: tripId });
  if (error) throw error;
}
