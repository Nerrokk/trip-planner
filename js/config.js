/* Supabase 配置：publishable key 可公开在浏览器使用，访问由 RLS 控制 */

export const SUPABASE_URL = "https://evqyjhswopwacvqkkvgm.supabase.co";
export const SUPABASE_KEY = "sb_publishable_cr_6Bi2zdwO-Dd8QvHeU4w_guEe5RAY";
export const CLOUD_ENABLED = Boolean(SUPABASE_URL && SUPABASE_KEY);
