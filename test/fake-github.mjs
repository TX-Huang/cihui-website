// tools/asset-sheet.gs 用 UrlFetchApp 打 GitHub 的 Git Data API。這裡做一個記在記憶體裡的假 repo（只有腳本用到的那幾條路）。
// 用的人：test/asset-admin.test.mjs（透過 test/fake-sheet.mjs 的 loadScript({ github })）。
import { createHash } from "node:crypto";

const REPO = "TX-Huang/cihui-website";
const API = `https://api.github.com/repos/${REPO}/git/`;
const sha1 = (text) => createHash("sha1").update(text).digest("hex");

export class FakeGitHub {
  constructor(files = {}) {
    this.blobs = new Map(); // sha → base64
    this.trees = new Map(); // sha → Map(path → blob sha)
    this.commits = new Map(); // sha → { tree, parent, message }
    this.calls = [];
    this.token = "secret-token";
    const tree = new Map();
    for (const [path, bytes] of Object.entries(files)) tree.set(path, this.putBlob(Buffer.from(bytes).toString("base64")));
    this.head = this.putCommit(this.putTree(tree), null, "start");
  }
  putBlob(b64) {
    const sha = sha1(`blob:${b64}`);
    this.blobs.set(sha, b64);
    return sha;
  }
  putTree(map) {
    const sha = sha1(`tree:${JSON.stringify([...map].sort())}`);
    this.trees.set(sha, map);
    return sha;
  }
  putCommit(tree, parent, message) {
    const sha = sha1(`commit:${tree}:${parent}:${message}:${this.commits.size}`);
    this.commits.set(sha, { tree, parent, message });
    return sha;
  }
  files(commit = this.head) {
    return this.trees.get(this.commits.get(commit).tree);
  }
  text(path) {
    const sha = this.files().get(path);
    return sha ? Buffer.from(this.blobs.get(sha), "base64").toString("utf8") : null;
  }
  bytes(path) {
    const sha = this.files().get(path);
    return sha ? Buffer.from(this.blobs.get(sha), "base64") : null;
  }
  // 開發的人在後台不知道的時候 push 了一個 commit
  externalPush(path, bytes) {
    const map = new Map(this.files());
    map.set(path, this.putBlob(Buffer.from(bytes).toString("base64")));
    this.head = this.putCommit(this.putTree(map), this.head, "external");
  }
  commitCount() {
    let n = 0;
    for (let c = this.head; c; c = this.commits.get(c).parent) n++;
    return n - 1;
  }
  fetch(url, opts = {}) {
    const method = (opts.method || "get").toUpperCase();
    const body = opts.payload ? JSON.parse(opts.payload) : null;
    this.calls.push({ method, url, auth: opts.headers?.Authorization });
    const reply = (code, data) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(data) });
    if (opts.headers?.Authorization !== `Bearer ${this.token}`) return reply(401, { message: "Bad credentials" });
    if (!url.startsWith(API)) return reply(404, { message: "Not Found" });
    const route = url.slice(API.length);
    if (method === "GET" && route === "ref/heads/main") return reply(200, { object: { sha: this.head } });
    let m = /^commits\/(\w+)$/.exec(route);
    if (method === "GET" && m) return reply(200, { sha: m[1], tree: { sha: this.commits.get(m[1]).tree } });
    m = /^trees\/(\w+)\?recursive=1$/.exec(route);
    if (method === "GET" && m) {
      const tree = [...this.trees.get(m[1])].map(([path, sha]) => ({ path, type: "blob", mode: "100644", sha }));
      return reply(200, { sha: m[1], tree, truncated: false });
    }
    m = /^blobs\/(\w+)$/.exec(route);
    if (method === "GET" && m) return reply(200, { sha: m[1], content: this.blobs.get(m[1]), encoding: "base64" });
    if (method === "POST" && route === "blobs") {
      if (body.encoding !== "base64") return reply(422, { message: "encoding" });
      return reply(201, { sha: this.putBlob(body.content) });
    }
    if (method === "POST" && route === "trees") {
      const map = new Map(this.trees.get(body.base_tree));
      for (const e of body.tree) {
        if (e.sha === null) map.delete(e.path);
        else if (this.blobs.has(e.sha)) map.set(e.path, e.sha);
        else return reply(422, { message: "missing blob" });
      }
      return reply(201, { sha: this.putTree(map) });
    }
    if (method === "POST" && route === "commits") return reply(201, { sha: this.putCommit(body.tree, body.parents[0], body.message) });
    if (method === "PATCH" && route === "refs/heads/main") {
      const hook = this.beforePatch; // 測試用：在後台更新 main 之前，插進一個別人的 push
      this.beforePatch = null;
      hook?.();
      const parent = this.commits.get(body.sha)?.parent;
      if (!body.force && parent !== this.head) return reply(422, { message: "Update is not a fast forward" });
      this.head = body.sha;
      return reply(200, { object: { sha: body.sha } });
    }
    return reply(404, { message: "Not Found" });
  }
}
