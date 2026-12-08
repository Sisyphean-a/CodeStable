// 快照投影、文档导航与异步阅读状态：保护对象身份、键盘焦点和失败反馈。

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createSnapshot } from "../src/dashboard.js";
import { renderOverview } from "../src/web/views/overview.js";

const execFileAsync = promisify(execFile);

const HISTORY_ENTRY = (date) =>
  `- ${date} · [功能] Result. 范围：workspace\n` +
  `  原因：reason\n` +
  `  当前依据：[架构索引](../architecture/INDEX.md)。\n` +
  `  证据：代码锚点 \`dashboard/src/dashboard.js\`。\n`;

async function projectFixture() {
  const root = await mkdtemp(join(tmpdir(), "codestable-views-"));
  await mkdir(join(root, ".codestable", "architecture"), { recursive: true });
  await mkdir(join(root, ".codestable", "architecture", "packages"), {
    recursive: true,
  });
  await mkdir(join(root, ".codestable", "requirements"), { recursive: true });
  await mkdir(join(root, ".codestable", "history"), { recursive: true });
  await mkdir(join(root, ".wayfinding", "sample", "decisions"), {
    recursive: true,
  });
  await mkdir(join(root, ".delivery", "sample", "tickets"), { recursive: true });
  await mkdir(join(root, "skills", "sample-skill"), { recursive: true });

  await writeFile(
    join(root, ".codestable", "architecture", "INDEX.md"),
    "# Fixture Project\n\nA project summary for the overview.\n\n## 范围地图\n- workspace\n\n## 公开边界\n- Fixture dashboard boundary\n\n## 代码锚点\n- `dashboard/src/dashboard.js`\n",
  );
  await writeFile(
    join(root, ".codestable", "architecture", "packages", "dashboard.md"),
    "---\nscope: package:dashboard\ncode-paths:\n  - dashboard/src/dashboard.js\n---\n\n# Dashboard Package\n\n## 公开边界\n- Dashboard package boundary\n\n## 代码锚点\n- `dashboard/src/web/views/overview.js`\n",
  );
  await writeFile(
    join(root, ".codestable", "requirements", "CONTEXT.md"),
    "---\nscope: workspace\n---\n\n# Domain Context\n\nWorkspace domain context.\n",
  );
  await writeFile(
    join(root, ".codestable", "attention.md"),
    "# 注意力规则\n\n暂无规则。\n",
  );
  await writeFile(
    join(root, ".codestable", "history", "2026-08.md"),
    `# 2026-08\n\n${HISTORY_ENTRY("2026-08-01")}${HISTORY_ENTRY("2026-08-02")}\n`,
  );
  await writeFile(
    join(root, ".wayfinding", "sample", "map.md"),
    "# Sample Map\n\n## 迷雾\n- Unresolved area\n",
  );
  await writeFile(
    join(root, ".wayfinding", "sample", "decisions", "01-closed.md"),
    "---\n状态: 关闭\n认领者: \"\"\n硬依赖: []\n---\n\n# Closed Item\n",
  );
  await writeFile(
    join(root, ".wayfinding", "sample", "decisions", "02-ready.md"),
    "---\n状态: 打开\n认领者: \"\"\n硬依赖: [01-closed.md]\n---\n\n# Ready Item\n",
  );
  await writeFile(
    join(root, ".delivery", "sample", "spec.md"),
    "# Sample Spec\n",
  );
  await writeFile(
    join(root, ".delivery", "sample", "tickets", "01-closed.md"),
    "---\n交付类型: 重构\n状态: 关闭\n认领者: \"\"\n硬依赖: []\n---\n\n# Closed Ticket\n",
  );
  await writeFile(
    join(root, ".delivery", "sample", "tickets", "02-ready.md"),
    "---\n交付类型: 功能\n状态: 打开\n认领者: \"\"\n硬依赖: [01-closed.md]\n---\n\n# Ready Ticket\n",
  );
  await writeFile(
    join(root, ".delivery", "sample", "tickets", "03-claimed.md"),
    "---\n交付类型: 功能\n状态: 打开\n认领者: alice\n硬依赖: []\n---\n\n# Claimed Ticket\n",
  );
  await writeFile(
    join(root, ".delivery", "sample", "tickets", "04-blocked.md"),
    "---\n交付类型: 缺陷\n状态: 打开\n认领者: \"\"\n硬依赖: [missing-ticket.md]\n---\n\n# Blocked Ticket\n",
  );
  await writeFile(
    join(root, "skills", "sample-skill", "SKILL.md"),
    "---\nname: sample-skill\ndescription: A skill\n---\n\n# Skill\n",
  );
  await writeFile(join(root, "README.md"), "# Fixture Project\n");
  return root;
}

function navigationDom() {
  const documentListeners = new Map();
  const document = {
    activeElement: null,
    title: "",
    addEventListener(type, listener) {
      const listeners = documentListeners.get(type) ?? [];
      listeners.push(listener);
      documentListeners.set(type, listeners);
    },
    dispatchEvent(event) {
      for (const listener of documentListeners.get(event.type) ?? []) {
        listener(event);
      }
    },
  };

  const createElement = (tagName) => {
    const listeners = new Map();
    const attributes = new Map();
    const classes = new Set();
    const element = {
      tagName: tagName.toUpperCase(),
      getClientRects() { return [{}]; },
      style: { setProperty() {} },
      hasAttribute(name) { return attributes.has(name); },
      children: [],
      dataset: {},
      innerHTML: "",
      textContent: "",
      addEventListener(type, listener) {
        const handlers = listeners.get(type) ?? [];
        handlers.push(listener);
        listeners.set(type, handlers);
      },
      dispatchEvent(event) {
        event.target ??= element;
        event.currentTarget = element;
        for (const listener of listeners.get(event.type) ?? []) {
          listener(event);
        }
      },
      click() {
        element.dispatchEvent({ type: "click", target: element });
      },
      focus() {
        document.activeElement = element;
      },
      setAttribute(name, value) {
        attributes.set(name, String(value));
      },
      getAttribute(name) {
        return attributes.get(name) ?? null;
      },
      removeAttribute(name) {
        attributes.delete(name);
      },
      classList: {
        toggle(name, force) {
          const next = force ?? !classes.has(name);
          if (next) classes.add(name);
          else classes.delete(name);
          return next;
        },
        contains(name) {
          return classes.has(name);
        },
      },
      querySelector(selector) {
        if (selector === "a[href]") {
          return element.children.find((child) => child.tagName === "A") ?? null;
        }
        return null;
      },
      querySelectorAll(selector) {
        if (selector.includes("a[href]")) {
          return element.children.filter((child) => child.tagName === "A");
        }
        return [];
      },
      contains(target) {
        return target === element || element.children.some((child) => child.contains(target));
      },
      closest(selector) {
        if (selector === "a[href]" && element.tagName === "A") return element;
        if (selector === "#nav" && element.parent === nav) return nav;
        return null;
      },
    };
    return element;
  };

  const app = createElement("main");
  const snapshotState = createElement("div");
  const nav = createElement("nav");
  const navToggle = createElement("button");
  const links = ["overview", "state", "wayfinding", "delivery", "history", "documents", "relations"].map(
    (view) => {
      const link = createElement("a");
      link.dataset.view = view;
      link.setAttribute("href", `?view=${view}`);
      link.parent = nav;
      nav.children.push(link);
      return link;
    },
  );

  document.querySelector = (selector) => {
    if (selector === "#app") return app;
    if (selector === "#snapshot-state") return snapshotState;
    if (selector === "#nav") return nav;
    if (selector === "#nav-toggle") return navToggle;
    return null;
  };
  document.querySelectorAll = (selector) =>
    selector === "#nav a" ? links : [];

  const window = {
    location: { search: "" },
    scrollY: 0,
    scrollTo() {},
    history: {
      state: null,
      pushState(state, _, url) { this.state = state; window.location.search = url; },
      replaceState(state, _, url) { this.state = state; if (url) window.location.search = url; }
    },
    addEventListener() {},
  };
  return { document, window, app, nav, navToggle, links };
}

test("overview projection follows the guided reading order and honors unconfigured sources", async (t) => {
  const root = await projectFixture();
  t.after(() =>
    rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }),
  );
  const snapshot = await createSnapshot(root);

  assert.equal(snapshot.schemaVersion, 2);
  assert.equal(snapshot.snapshot.status, "fresh");
  assert.equal(snapshot.project.root, ".");

  const overview = snapshot.overview;
  assert.equal(overview.identity.name, "Fixture Project");
  assert.equal(overview.identity.summary, "A project summary for the overview.");
  assert.equal(overview.identity.root, ".");
  assert.deepEqual(overview.identity.packages, ["package:dashboard"]);
  assert.deepEqual(overview.identity.scopes, ["package:dashboard", "workspace"]);
  assert.ok(!JSON.stringify(overview).includes("C:\\\\"));
  assert.ok(overview.identity.git.available === false || overview.identity.git.available === true);
  assert.equal(overview.attention.configured, true);
  assert.ok(overview.attention.summary.includes("暂无规则"));

  // 权威阅读路径：注意力 → 架构索引 → 领域入口。
  assert.deepEqual(
    overview.readingPath.map((item) => item.kind),
    ["AttentionDocument", "ArchitectureIndex", "ArchitectureDocument", "RequirementIndex"],
  );
  assert.ok(overview.readingPath.every((item) => item.reason));
  assert.equal(overview.readingPath[0].path, ".codestable/attention.md");

  // 当前项目地图来自当前态入口，而不是探路地图统计。
  assert.equal(overview.currentMap.configured, true);
  assert.ok(
    overview.currentMap.entries.some(
      (entry) =>
        entry.scope === "package:dashboard" &&
        entry.publicBoundary.includes("Dashboard package boundary") &&
        entry.codeAnchors.includes("dashboard/src/web/views/overview.js"),
    ),
  );

  // 语义演变保留近期有效条目的六个字段与当前依据。
  assert.equal(overview.hasHistory, true);
  assert.equal(overview.evolution.entries.length, 2);
  assert.equal(overview.evolution.entries[0].date, "2026-08-02");
  assert.equal(overview.evolution.entries[0].tag, "功能");
  assert.equal(overview.evolution.entries[0].result, "Result.");
  assert.equal(overview.evolution.entries[0].range, "workspace");
  assert.equal(overview.evolution.entries[0].reason, "reason");
  assert.ok(
    overview.evolution.entries[0].currentBasis.items.some(
      (item) => item.targetId === "ArchitectureIndex:.codestable/architecture/INDEX.md",
    ),
  );

  // 当前注意力显示对象、状态、直接原因和诊断，而不是只显示计数。
  const attentionStatuses = overview.attention.items.map((item) => item.status);
  assert.ok(attentionStatuses.includes("当前前沿"));
  assert.ok(attentionStatuses.includes("Ready"));
  assert.ok(attentionStatuses.includes("已认领"));
  assert.ok(attentionStatuses.includes("被阻塞"));
  assert.ok(
    overview.attention.items.some(
      (item) => item.kind === "Diagnostic" && item.reason.includes("missing-ticket.md"),
    ),
  );

  // 继续入口来自真实 readiness。
  assert.deepEqual(
    overview.continue.map((item) => item.reason),
    ["当前前沿", "Ready"],
  );

  // entities 摘要可定位且不含绝对路径。
  const decision = snapshot.entities.find((entity) => entity.kind === "Decision");
  assert.equal(decision.id, "Decision:.wayfinding/sample/decisions/01-closed.md");
  assert.equal(decision.path, ".wayfinding/sample/decisions/01-closed.md");
  assert.ok(!JSON.stringify(snapshot).includes("C:\\\\"));
});

test("unconfigured sources render as unconfigured, not zero progress", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "codestable-views-min-"));
  t.after(() =>
    rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }),
  );
  await mkdir(join(root, ".codestable", "architecture"), { recursive: true });
  await writeFile(
    join(root, ".codestable", "architecture", "INDEX.md"),
    "# Minimal\n",
  );
  const snapshot = await createSnapshot(root);

  assert.equal(snapshot.overview.hasWayfinding, false);
  assert.equal(snapshot.overview.hasHistory, false);
  assert.equal(snapshot.overview.attention.configured, false);
  assert.equal(snapshot.overview.currentMap.configured, true);
  assert.equal(snapshot.overview.currentMap.entries.length, 1);
  assert.equal(snapshot.overview.readingPath.length, 1);

  const html = renderOverview(snapshot, {});
  assert.match(html, /overview-landing/);
  assert.match(html, /Minimal/);
  assert.match(html, /包与能力/);
  assert.match(html, /项目历史：未配置\/无资料/);
  assert.match(html, /全部文档/);
  assert.doesNotMatch(html, /工作台指标|当前项目地图|当前注意力|最近变化条目/);
});

test("overview attention locates workspace changes", async (t) => {
  const root = await projectFixture();
  t.after(() =>
    rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }),
  );
  await execFileAsync("git", ["init"], { cwd: root });
  await execFileAsync("git", ["config", "user.email", "test@example.com"], { cwd: root });
  await execFileAsync("git", ["config", "user.name", "Test User"], { cwd: root });
  await execFileAsync("git", ["add", "."], { cwd: root });
  await execFileAsync("git", ["commit", "-m", "fixture"], { cwd: root });
  await writeFile(join(root, "README.md"), "# Fixture Project\nchanged\n");

  const snapshot = await createSnapshot(root);
  const change = snapshot.overview.attention.items.find(
    (item) => item.kind === "WorkspaceChange" && item.path === "README.md",
  );
  assert.ok(change);
  assert.equal(change.status, "已修改");
  assert.equal(snapshot.overview.identity.git.changes[0].path, "README.md");
  assert.match(renderOverview(snapshot), /README\.md/);
});
test("global navigation groups real documents and opens entities directly", async (t) => {
  const root = await projectFixture();
  t.after(() =>
    rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }),
  );
  const snapshot = await createSnapshot(root);
  const { buildNavigation } = await import("../src/web/app.js");
  const html = buildNavigation(snapshot);

  assert.match(html, /href="\?view=reader&amp;entity=ArchitectureDocument%3A\.codestable%2Farchitecture%2Fpackages%2Fdashboard\.md"/);
});

test("mobile navigation drawer supports keyboard state and focus return", async () => {
  const { createWorkbench } = await import("../src/web/app.js");
  const dom = navigationDom();
  dom.nav.children.push({ ...dom.links.at(-1), getClientRects() { return []; } });
  createWorkbench(dom);

  dom.navToggle.focus();
  let enterPrevented = false;
  dom.navToggle.dispatchEvent({
    type: "keydown",
    key: "Enter",
    preventDefault() {
      enterPrevented = true;
    },
  });
  assert.equal(enterPrevented, true);
  assert.equal(dom.navToggle.getAttribute("aria-expanded"), "true");
  assert.equal(dom.navToggle.getAttribute("aria-label"), "关闭导航");
  assert.equal(dom.nav.classList.contains("is-open"), true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(dom.document.activeElement, dom.links[0]);

  dom.document.activeElement = dom.links.at(-1);
  let tabPrevented = false;
  dom.document.dispatchEvent({
    type: "keydown",
    key: "Tab",
    shiftKey: false,
    preventDefault() {
      tabPrevented = true;
    },
  });
  assert.equal(tabPrevented, true);
  assert.equal(dom.document.activeElement, dom.links[0]);

  dom.document.activeElement = dom.links[0];
  let reverseTabPrevented = false;
  dom.document.dispatchEvent({
    type: "keydown",
    key: "Tab",
    shiftKey: true,
    preventDefault() {
      reverseTabPrevented = true;
    },
  });
  assert.equal(reverseTabPrevented, true);
  assert.equal(dom.document.activeElement, dom.links.at(-1));

  let escapePrevented = false;
  dom.document.dispatchEvent({
    type: "keydown",
    key: "Escape",
    preventDefault() {
      escapePrevented = true;
    },
  });
  assert.equal(escapePrevented, true);
  assert.equal(dom.navToggle.getAttribute("aria-expanded"), "false");
  assert.equal(dom.navToggle.getAttribute("aria-label"), "打开导航");
  assert.equal(dom.nav.classList.contains("is-open"), false);
  assert.equal(dom.document.activeElement, dom.navToggle);

  let spacePrevented = false;
  dom.navToggle.dispatchEvent({
    type: "keydown",
    key: " ",
    preventDefault() {
      spacePrevented = true;
    },
  });
  assert.equal(spacePrevented, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(dom.document.activeElement, dom.links[0]);

  let linkPrevented = false;
  dom.document.dispatchEvent({
    type: "click",
    target: dom.links[1],
    preventDefault() {
      linkPrevented = true;
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(linkPrevented, true);
  assert.equal(dom.nav.classList.contains("is-open"), false);
  assert.equal(dom.document.activeElement, dom.app);
});

test("URL state parsing keeps view, entity, query, filters and depth", async () => {
  const { parseUrl, buildUrl } = await import("../src/web/app.js");
  const parsed = parseUrl(
    "?view=delivery&entity=Ticket%3Ax&query=abc&filters=state%3Aopen&depth=2",
  );
  assert.equal(parsed.view, "delivery");
  assert.equal(parsed.entity, "Ticket:x");
  assert.equal(parsed.query, "abc");
  assert.equal(parsed.filters, "state:open");
  assert.equal(parsed.depth, "2");
  assert.equal(buildUrl({ view: "overview", entity: "", query: "", filters: "", depth: "" }), "?view=overview");
  assert.equal(
    buildUrl({ view: "reader", entity: "Decision:x", query: "", filters: "", depth: "" }),
    "?view=reader&entity=Decision%3Ax",
  );
  // 未知 view 回退到 overview。
  assert.equal(parseUrl("?view=nope").view, "overview");
});

test("snapshot load failure renders a retry page instead of crashing", async () => {
  const { createWorkbench } = await import("../src/web/app.js");
  const makeEl = () => ({
    classList: { toggle() {} },
    style: { setProperty() {} },
    contains() { return false; },
    getClientRects() { return [{}]; },
    innerHTML: "",
    textContent: "",
    hidden: false,
    dataset: {},
    addEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    focus() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    closest() {
      return null;
    },
  });
  const app = makeEl();
  const snapshotState = makeEl();
  const dom = {
    document: {
      querySelector: (selector) => (selector === "#app" ? app : snapshotState),
      querySelectorAll: () => [],
      addEventListener() {},
      title: "",
    },
    window: {
      location: { search: "" },
      scrollY: 0,
      scrollTo() {},
      history: { pushState() {}, replaceState() {} },
      addEventListener() {},
    },
    // 模拟 window.fetch 的 this 绑定约束：this 不是 window 时抛 Illegal invocation。
    fetch: async function () {
      if (this !== dom.window) {
        throw new TypeError("Illegal invocation");
      }
      throw new Error("snapshot fetch failed");
    },
    EventSource: function EventSourceStub() {
      this.addEventListener = () => {};
    },
  };
  const workbench = createWorkbench(dom);
  await workbench.boot();
  assert.match(app.innerHTML, /无法加载项目快照/);
  assert.match(app.innerHTML, /重试/);
  assert.doesNotMatch(app.innerHTML, /undefined/);
});


test("late reader responses cannot replace the current document", async (t) => {
  const root = await projectFixture();
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }));
  const snapshot = await createSnapshot(root);
  const { buildProjectIndex } = await import("../src/project/index.js");
  const { entityDetailProjection } = await import("../src/project/entity-detail.js");
  const { createWorkbench } = await import("../src/web/app.js");
  const index = await buildProjectIndex(root);
  const first = "ArchitectureIndex:.codestable/architecture/INDEX.md";
  const second = "ArchitectureDocument:.codestable/architecture/packages/dashboard.md";
  const dom = navigationDom();
  dom.window.location.search = `?view=reader&entity=${encodeURIComponent(first)}`;
  const pending = new Map();
  let announceFirst, announceSecond;
  const firstStarted = new Promise((resolve) => { announceFirst = resolve; });
  const secondStarted = new Promise((resolve) => { announceSecond = resolve; });
  dom.fetch = async (path) => {
    if (path === "/api/snapshot") return { ok: true, json: async () => snapshot };
    const id = decodeURIComponent(path.slice("/api/entities/".length));
    return new Promise((resolve) => {
      pending.set(id, () => resolve({ ok: true, json: async () => entityDetailProjection(index, id) }));
      if (id === first) announceFirst();
      else announceSecond();
    });
  };
  const reader = createWorkbench(dom);
  const booting = reader.boot();
  await firstStarted;
  const link = {
    getAttribute(name) { return name === "href" ? `?view=reader&entity=${encodeURIComponent(second)}` : null; },
    hasAttribute() { return false; },
    closest() { return this; },
  };
  dom.document.dispatchEvent({ type: "click", target: link, preventDefault() {} });
  await secondStarted;
  pending.get(second)();
  await new Promise((resolve) => setTimeout(resolve, 0));
  pending.get(first)();
  await booting;
  assert.match(dom.app.innerHTML, /<h1\b[^>]*>Dashboard Package<\/h1>/);
  assert.doesNotMatch(dom.app.innerHTML, /<h1\b[^>]*>Fixture Project<\/h1>/);
  assert.equal(dom.app.getAttribute("aria-busy"), "false");
});

test("history failures are explicit and keep the last successful timeline", async (t) => {
  const root = await projectFixture();
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }));
  const snapshot = await createSnapshot(root);
  const { buildProjectIndex } = await import("../src/project/index.js");
  const { historyProjection } = await import("../src/project/history.js");
  const { createWorkbench } = await import("../src/web/app.js");
  const history = historyProjection(await buildProjectIndex(root));
  const dom = navigationDom();
  dom.window.location.search = "?view=history";
  let calls = 0, rejectReload, announceReload;
  const reloadStarted = new Promise((resolve) => { announceReload = resolve; });
  dom.fetch = async (path) => {
    if (path === "/api/snapshot") return { ok: true, json: async () => snapshot };
    calls++;
    if (calls === 1) throw new Error("history unavailable");
    if (calls === 2) return { ok: true, json: async () => history };
    return new Promise((_, reject) => { rejectReload = reject; announceReload(); });
  };
  const reader = createWorkbench(dom);
  await reader.boot();
  assert.match(dom.app.innerHTML, /history unavailable/);
  assert.doesNotMatch(dom.app.innerHTML, /class="loading-state"/);
  await reader.navigate();
  assert.match(dom.app.innerHTML, /2026-08-01/);
  const refreshing = reader.refresh();
  await reloadStarted;
  assert.match(dom.app.innerHTML, /2026-08-01/);
  assert.equal(dom.app.getAttribute("aria-busy"), "true");
  rejectReload(new Error("reload unavailable"));
  await refreshing;
  assert.match(dom.app.innerHTML, /2026-08-01/);
  assert.match(dom.app.innerHTML, /reload unavailable/);
  assert.equal(dom.app.getAttribute("aria-busy"), "false");
});

test("reader format changes keep the original return target and reset only the content viewport", async (t) => {
  const root = await projectFixture();
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }));
  const snapshot = await createSnapshot(root);
  const { buildProjectIndex } = await import("../src/project/index.js");
  const { entityDetailProjection } = await import("../src/project/entity-detail.js");
  const { createWorkbench, parseUrl } = await import("../src/web/app.js");
  const index = await buildProjectIndex(root);
  const dom = navigationDom();
  const viewport = { scrollTop: 0, setAttribute() {}, focus() { dom.document.activeElement = this; } };
  const query = dom.app.querySelector;
  dom.app.querySelector = (selector) => selector === "[data-view-scroll]" ? viewport : query(selector);
  const pushes = [];
  const push = dom.window.history.pushState.bind(dom.window.history);
  dom.window.history.pushState = (...args) => { pushes.push(args[0]); push(...args); };
  dom.fetch = async (path) => ({ ok: true, json: async () => path === "/api/snapshot" ? snapshot : entityDetailProjection(index, decodeURIComponent(path.slice("/api/entities/".length))) });
  const reader = createWorkbench(dom);
  await reader.boot();
  const activate = (href) => {
    const link = { getAttribute(name) { return name === "href" ? href : null; }, hasAttribute() { return false; }, closest() { return this; } };
    dom.document.dispatchEvent({ type: "click", target: link, preventDefault() {} });
  };
  const id = "HistoryDocument:.codestable/history/2026-08.md";
  activate(`?view=reader&entity=${encodeURIComponent(id)}`);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const origin = dom.window.history.state.readerFrom;
  assert.equal(origin.url, "?view=documents");
  viewport.scrollTop = 260;
  dom.app.scrollTop = 99;
  activate(`?view=reader&entity=${encodeURIComponent(id)}&format=source`);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(pushes.length, 1);
  assert.deepEqual(dom.window.history.state.readerFrom, origin);
  assert.equal(parseUrl(dom.window.location.search).format, "source");
  assert.equal(viewport.scrollTop, 0);
  assert.equal(dom.document.activeElement, viewport);
  assert.equal(dom.app.scrollTop, 99);
});
