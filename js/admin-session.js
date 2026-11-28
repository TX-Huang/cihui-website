// 樞理管理頁的密碼記到分頁關掉為止（sessionStorage）。規格在 test/household.test.mjs 第 7 點。
const KEY = "cihui-lamp-admin-password";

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
  } catch {
    // 本來就沒存
  }
}
