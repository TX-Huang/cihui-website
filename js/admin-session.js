// 樞理管理頁的密碼記到分頁關掉為止（sessionStorage）。規格在 test/household.test.mjs 第 7 點。
const KEY = "cihui-lamp-admin-password";
const LIST_KEY = "cihui-lamp-admin-list";

export function sessionStore() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null; // 私密瀏覽不給存：照舊每次登入
  }
}

export function rememberPassword(storage, password) {
  try {
    storage?.setItem(KEY, password);
  } catch {
    // 存不了就算了：只是下次要再打一次
  }
}

export function recallPassword(storage) {
  try {
    return storage?.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function forgetPassword(storage) {
  try {
    storage?.removeItem(KEY);
    storage?.removeItem(LIST_KEY);
  } catch {
    // 本來就沒存
  }
}

// 上次讀到的各戶列表（test/source-sheet.test.mjs 12c）：回管理頁先秀這個，再在背景拿最新的
export function rememberList(storage, list) {
  try {
    storage?.setItem(LIST_KEY, JSON.stringify(list));
  } catch {
    // 存不了：下次就等試算表
  }
}

export function recallList(storage) {
  try {
    const list = JSON.parse(storage?.getItem(LIST_KEY) ?? "null");
    return Array.isArray(list?.households) ? list : null;
  } catch {
    return null;
  }
}
