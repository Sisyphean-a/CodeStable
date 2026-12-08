// 文档阅读器：URL 承载范围，History 承载来路与位置，请求结果只属于发起时的页面。
import { renderOverview } from "./views/overview.js";
import { renderState } from "./views/state.js";
import { renderWayfinding } from "./views/wayfinding.js";
import { renderDelivery } from "./views/delivery.js";
import { renderHistory } from "./views/history.js";
import { renderDocuments } from "./views/documents.js";
import { renderRelations } from "./views/relations.js";
import { renderReader } from "./views/reader.js";
import { renderMap } from "./views/map.js";
import { escapeHtml, loadingState } from "./views/shared.js";

export const VIEWS = {
  overview: renderOverview, state: renderState, wayfinding: renderWayfinding,
  delivery: renderDelivery, history: renderHistory, documents: renderDocuments,
  map: renderMap, relations: renderRelations, reader: renderReader,
};
const DEFAULT_VIEW = "documents";
const URL_KEYS = ["entity", "query", "filters", "depth", "mapQuery", "theme", "historyFilters", "unindexed", "page", "format", "anchor"];
const VIEW_LABELS = { documents: "全部文档", map: "节点地图", history: "项目历史", reader: "阅读文档", overview: "资料概览", state: "当前态", wayfinding: "探路资料", delivery: "交付资料", relations: "关系探索" };

function failureMessage(error) {
  if (error.name === "AbortError") return "读取已取消，可以重试。";
  if (error.name === "TimeoutError") return "读取超时，请检查本地服务后重试。";
  if (error instanceof TypeError) return "无法连接本地服务，请检查服务是否仍在运行。";
  if (error instanceof SyntaxError) return "服务返回的数据无法读取，请重试。";
  return error.message;
}

export function parseUrl(search) {
  const params = new URLSearchParams(search);
  const requested = params.get("view");
  return {
    view: requested == null ? DEFAULT_VIEW : Object.hasOwn(VIEWS, requested) ? requested : "overview",
    ...Object.fromEntries(URL_KEYS.map((key) => [key, params.get(key) ?? ""])),
  };
}

export function buildUrl(state = {}) {
  const params = new URLSearchParams();
  if (state.view && state.view !== DEFAULT_VIEW) params.set("view", state.view);
  for (const key of URL_KEYS) if (state[key]) params.set(key, state[key]);
  return params.size ? `?${params}` : "?view=documents";
}

export function buildNavigation(snapshot, collapsed = new Set(), selectedId = "") {
  const groups = ["当前态", "包与能力", "工作状态资料", "历史", "读者与技能资料"];
  const moreUrls = ["?filters=category%3Acurrent-state", "?query=.codestable%2Farchitecture%2Fpackages%2F", "?filters=category%3Awork-state", "?filters=category%3Ahistory", "?filters=category%3Areader-document%2Ccategory%3Askill"];
  return groups.map((group, index) => {
    const documents = (snapshot.documents ?? []).filter((document) => document.group === group);
    if (!documents.length) return "";
    const visible = documents.slice(0, 100);
    const selected = documents.find((document) => document.id === selectedId);
    if (selected && !visible.includes(selected)) visible[visible.length - 1] = selected;
    const open = !collapsed.has(String(index));
    return `<section class="nav-group${open ? "" : " is-collapsed"}">
      <button type="button" class="nav-group-toggle" data-nav-group="${index}" aria-expanded="${open}" aria-controls="nav-group-${index}"><span>${group}</span><span class="count">${documents.length}</span></button>
      <div class="nav-group-items" id="nav-group-${index}">${visible.map((document) => `<a class="nav-link" href="?view=reader&amp;entity=${encodeURIComponent(document.id)}" data-entity="${escapeHtml(document.id)}" title="${escapeHtml(document.path)}"><span class="nav-label" title="${escapeHtml(document.title)}">${escapeHtml(document.title)}</span></a>`).join("")}${documents.length > visible.length ? `<a class="nav-link" href="${moreUrls[index]}">浏览更多资料（另 ${documents.length - visible.length} 份）</a>` : ""}</div>
    </section>`;
  }).join("");
}

export function createWorkbench(dom) {
  const { document, window } = dom;
  const app = document.querySelector("#app");
  const nav = document.querySelector("#nav");
  const navContent = document.querySelector("#nav-content");
  const navToggle = document.querySelector("#nav-toggle");
  const navClose = document.querySelector("#nav-close");
  const backdrop = document.querySelector("#nav-backdrop");
  const snapshotState = document.querySelector("#snapshot-state");
  const connectionState = document.querySelector("#connection-state");
  const refreshButton = document.querySelector("#refresh-btn");
  const fetchApi = dom.fetch?.bind(window);
  let snapshot = null;
  let urlState = parseUrl(window.location.search);
  let snapshotError = null;
  let connection = "connecting";
  let drawerOpen = false;
  let renderedSnapshot = null;
  let renderedUrl = null;
  let pendingScroll = null;
  let resource = { key: "", data: null, error: null, busy: false };
  let viewController = null;
  let viewSequence = 0;
  let snapshotSequence = 0;
  let refreshing = null;
  let refreshAgain = false;
  let events = null;
  const collapsedGroups = new Set(["4"]);

  // 主阅读面的位置与键盘焦点都属于对象视口；PageDown 不会从外壳转交给子视口。
  function viewScroller() { return app.querySelector("[data-view-scroll]") ?? app; }

  function savePosition() {
    if (pendingScroll !== null) return;
    window.history.replaceState({ ...window.history.state, csScroll: viewScroller().scrollTop ?? 0 }, "", buildUrl(urlState));
  }

  function focusables() {
    return [...(nav?.querySelectorAll('a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])') ?? [])]
      .filter((element) => element.getClientRects().length > 0);
  }

  function setDrawer(open) {
    drawerOpen = open;
    nav?.classList.toggle("is-open", open);
    navToggle?.setAttribute("aria-expanded", String(open));
    navToggle?.setAttribute("aria-label", open ? "关闭导航" : "打开导航");
    if (backdrop) backdrop.hidden = !open;
    for (const element of [app, document.querySelector(".topbar"), document.querySelector(".statusbar")]) {
      if (element) element.inert = open;
    }
    if (open) {
      nav?.setAttribute("role", "dialog");
      nav?.setAttribute("aria-modal", "true");
      setTimeout(() => { if (drawerOpen) (navClose ?? focusables()[0])?.focus(); }, 0);
    } else {
      nav?.removeAttribute("role");
      nav?.removeAttribute("aria-modal");
      navToggle?.focus();
    }
  }

  function renderNavigation() {
    if (!snapshot) return;
    const activeEntity = resource.data?.document?.id ?? urlState.entity;
    const missingSelected = urlState.view === "reader" && ![...(nav?.querySelectorAll("a[data-entity]") ?? [])].some((link) => link.dataset.entity === activeEntity);
    if (navContent && (renderedSnapshot !== snapshot || missingSelected)) {
      navContent.innerHTML = buildNavigation(snapshot, collapsedGroups, activeEntity);
      renderedSnapshot = snapshot;
    }
    for (const link of nav?.querySelectorAll("a[data-entity]") ?? []) {
      if (urlState.view === "reader" && link.dataset.entity === activeEntity) {
        link.setAttribute("aria-current", "page");
        const group = link.closest(".nav-group");
        const toggle = group?.querySelector(".nav-group-toggle");
        group?.classList.toggle("is-collapsed", false);
        toggle?.setAttribute("aria-expanded", "true");
        if (toggle) collapsedGroups.delete(toggle.dataset.navGroup);
      } else link.removeAttribute("aria-current");
    }
    const readingDocument = resource.data?.document ?? snapshot.documents.find((item) => item.id === activeEntity);
    const primaryView = urlState.view === "reader" ? readingDocument?.kind === "HistoryDocument" ? "history" : "documents" : urlState.view;
    for (const link of document.querySelectorAll("#primary-nav a[data-view]") ?? []) {
      const selected = link.dataset.view === primaryView;
      if (selected) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const projectName = document.querySelector("#project-name");
    if (projectName) projectName.textContent = snapshot.project.directoryName ?? snapshot.project.name;
    const count = document.querySelector("#document-count");
    if (count) count.textContent = `${snapshot.documents.length} 份文档 · 只读`;
  }

  function updateStatus() {
    if (!snapshot) {
      snapshotState.textContent = snapshotError ? "资料索引读取失败" : "正在读取索引…";
    } else if (snapshotError) {
      snapshotState.innerHTML = `<span class="status-error">刷新失败：${escapeHtml(snapshotError)}</span>`;
    } else if (snapshot.snapshot.status === "stale") {
      snapshotState.innerHTML = `<span class="status-error">索引已过期${snapshot.snapshot.lastError ? `：${escapeHtml(snapshot.snapshot.lastError)}` : "，等待重新读取"}</span>`;
    } else {
      snapshotState.textContent = `索引更新于 ${new Date(snapshot.snapshot.generatedAt).toLocaleTimeString()}`;
    }
    if (connectionState) {
      connectionState.textContent = connection === "connected" ? "实时更新已连接" : connection === "disconnected" ? "实时连接中断，正在重连" : "正在连接实时更新";
      connectionState.classList.toggle("status-error", connection === "disconnected");
    }
    refreshButton?.setAttribute("aria-busy", String(Boolean(refreshing)));
    refreshButton?.setAttribute("aria-label", refreshing ? "正在刷新资料" : "刷新资料");
  }

  function setFiltersExpanded(open) {
    const toggle = app.querySelector("form.directory-controls [data-toggle-filters]");
    const panel = toggle?.closest("form").querySelector("[data-filter-panel]");
    if (!toggle || !panel) return;
    toggle.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
  }

  function captureEditing() {
    const active = document.activeElement;
    const fields = [...(app.querySelectorAll("input[name], select[name]") ?? [])].map((element) => ({
      name: element.name, value: element.value, checked: element.checked,
      selected: element.selectedOptions ? [...element.selectedOptions].map((option) => option.value) : null,
    }));
    const toggle = app.querySelector("form.directory-controls [data-toggle-filters]");
    return { fields, details: new Map([...(app.querySelectorAll("details") ?? [])].map((element, index) => [element.dataset.disclosureKey ?? index, element.open])),
      filtersOpen: toggle ? toggle.getAttribute("aria-expanded") === "true" : null,
      focusViewport: active === viewScroller(),
      focus: app.contains(active) && (active.id || active.name) ? { id: active.id, name: active.name, start: active.selectionStart, end: active.selectionEnd } : null };
  }

  function restoreEditing(editing) {
    for (const field of editing.fields) {
      const element = app.querySelector(`[name="${field.name}"]`);
      if (!element) continue;
      if (field.selected) for (const option of element.options) option.selected = field.selected.includes(option.value);
      else { element.value = field.value; if (element.type === "checkbox") element.checked = field.checked; }
    }
    [...app.querySelectorAll("details")].forEach((element, index) => {
      const key = element.dataset.disclosureKey ?? index;
      if (editing.details.has(key)) element.open = editing.details.get(key);
    });
    if (editing.filtersOpen !== null) setFiltersExpanded(editing.filtersOpen);
    if (editing.focusViewport) viewScroller().focus({ preventScroll: true });
    else if (editing.focus) {
      const element = editing.focus.id ? document.getElementById(editing.focus.id) : app.querySelector(`[name="${editing.focus.name}"]`);
      element?.focus({ preventScroll: true });
      if (editing.focus.start != null && ["search", "text"].includes(element?.type)) element.setSelectionRange(editing.focus.start, editing.focus.end);
    }
  }

  function render() {
    const currentUrl = buildUrl(urlState);
    const position = pendingScroll ?? viewScroller().scrollTop ?? 0;
    const editing = renderedUrl === currentUrl ? captureEditing() : null;
    let html;
    if (!snapshot) {
      html = snapshotError
        ? `<section class="reader-state"><h1>无法加载项目快照</h1><div class="empty-panel error-panel" role="alert"><p>${escapeHtml(snapshotError)}</p><button type="button" data-retry>重试读取资料</button></div></section>`
        : `<section class="reader-state"><h1>项目资料</h1>${loadingState()}</section>`;
    } else if (urlState.view === "reader") {
      const from = window.history.state?.readerFrom;
      html = renderReader(snapshot, { ...urlState, backHref: from?.url, backLabel: from?.label }, resource.data, resource.error?.status === 404 ? "not-found" : resource.error?.message);
    } else if (urlState.view === "documents") {
      html = renderDocuments(snapshot, urlState, resource.data ?? (resource.error ? { error: resource.error.message } : null));
    } else if (urlState.view === "history") {
      html = renderHistory(snapshot, urlState, resource.data, resource.error?.message);
    } else if (urlState.view === "map") html = renderMap(snapshot, urlState);
    else if (urlState.view === "relations") html = `<section class="compatibility-view"><header class="page-heading"><h1>关系探索</h1></header>${renderRelations(snapshot, urlState, resource.data, resource.error ? "load-failed" : null)}</section>`;
    else {
      const content = VIEWS[urlState.view](snapshot, urlState, resource.data);
      html = ["state", "wayfinding", "delivery"].includes(urlState.view)
        ? `<section class="compatibility-view"><header class="page-heading"><h1>${VIEW_LABELS[urlState.view]}</h1></header>${content}</section>`
        : content;
    }
    const showError = resource.error && (resource.data || ["wayfinding", "delivery"].includes(urlState.view));
    const errorHtml = showError ? `<div class="view-error" role="alert"><span>${escapeHtml(resource.error.message)}</span><button type="button" data-retry>重试读取</button></div>` : "";
    const bounded = snapshot && ["documents", "map", "history", "reader"].includes(urlState.view);
    app.innerHTML = bounded ? `<div class="view-layout">${errorHtml}${html}</div>` : `<div class="legacy-page">${errorHtml}${html}</div>`;
    app.setAttribute("aria-busy", String(resource.busy || (!snapshot && !snapshotError)));
    const scroller = viewScroller();
    if (scroller !== app) {
      scroller.setAttribute("tabindex", "-1");
      scroller.setAttribute("role", "region");
      scroller.setAttribute("aria-label", "资料内容");
    }
    for (const link of app.querySelectorAll(".unresolved-link")) {
      link.setAttribute("title", `${link.hasAttribute("data-unsafe") ? "目标超出允许范围" : "目标不存在或尚未索引"}：${link.getAttribute("data-original-target") ?? ""}`);
    }
    if (resource.busy && resource.data) {
      const region = app.querySelector(".directory-body, .reader-body, .history-timeline, .page-main");
      region?.classList.add("busy-region");
      region?.insertAdjacentHTML("beforeend", '<div class="busy-mask"><div class="loading-progress" role="status"><span class="spinner" aria-hidden="true"></span>正在刷新资料…<button type="button" class="button-quiet" data-cancel>取消读取</button></div></div>');
    }
    renderedUrl = currentUrl;
    if (editing) restoreEditing(editing);
    if (!editing?.details.has("reader-outline") && window.matchMedia?.("(max-width: 1279px)").matches) {
      app.querySelector(".reader-outline details")?.removeAttribute("open");
    }
    viewScroller().scrollTop = position;
    if (!resource.busy) {
      if (urlState.anchor && pendingScroll === 0) document.getElementById(urlState.anchor)?.scrollIntoView({ block: "start" });
      pendingScroll = null;
    }
    if (snapshot) {
      renderNavigation();
      const title = app.querySelector("h1")?.textContent ?? VIEW_LABELS[urlState.view];
      document.title = `${title} · ${snapshot.project.directoryName ?? snapshot.project.name}`;
      const currentDocument = document.querySelector("#current-document");
      if (currentDocument) {
        currentDocument.hidden = urlState.view !== "reader";
        currentDocument.textContent = title;
        currentDocument.setAttribute("title", `当前文档：${title}`);
        currentDocument.parentElement.classList.toggle("has-document", urlState.view === "reader");
      }
    }
    updateStatus();
  }

  async function requestJson(path, signal) {
    const response = await fetchApi(path, { signal });
    if (!response.ok) {
      const error = new Error(`读取失败（HTTP ${response.status}），请检查本地服务后重试。`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  function resourcePath() {
    if (urlState.view === "reader" && urlState.entity) return `/api/entities/${encodeURIComponent(urlState.entity)}`;
    if (urlState.view === "documents" && (urlState.query || urlState.filters || urlState.unindexed)) {
      return `/api/search?${new URLSearchParams({ mode: "documents", q: urlState.query, filters: urlState.filters, unindexed: urlState.unindexed })}`;
    }
    if (urlState.view === "history") return `/api/history?${new URLSearchParams({ theme: urlState.theme, filters: urlState.historyFilters })}`;
    if (urlState.view === "relations" && urlState.entity) return `/api/relations?${new URLSearchParams({ entity: urlState.entity, depth: urlState.depth || "1", filters: urlState.filters })}`;
    if (["wayfinding", "delivery"].includes(urlState.view) && urlState.entity) return `/api/graph?${new URLSearchParams({ entity: urlState.entity, kind: urlState.view === "delivery" ? "ticket" : "decision", depth: urlState.depth || "1" })}`;
    return null;
  }

  async function navigate({ reload = false } = {}) {
    const sequence = ++viewSequence;
    viewController?.abort();
    if (!snapshot) { render(); return; }
    const path = resourcePath();
    if (!path) {
      resource = { key: "", data: null, error: null, busy: false };
      render();
      return;
    }
    if (!reload && resource.key === path && resource.data && !resource.error && !resource.busy) { render(); return; }
    const previous = resource.key === path ? resource.data : null;
    resource = { key: path, data: previous, error: null, busy: true };
    const controller = new AbortController();
    viewController = controller;
    render();
    try {
      const data = await requestJson(path, AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]));
      if (sequence !== viewSequence) return;
      resource = { key: path, data, error: null, busy: false };
    } catch (error) {
      if (sequence !== viewSequence) return;
      resource = { key: path, data: error.status === 404 ? null : previous, busy: false,
        error: { status: error.status, message: failureMessage(error) } };
    }
    if (sequence === viewSequence) render();
  }

  function follow(next, readerFrom = null) {
    savePosition();
    const sameDocument = urlState.view === "reader" && next.view === "reader" && urlState.entity === next.entity;
    const from = readerFrom ?? (sameDocument ? window.history.state?.readerFrom : next.view === "reader" ? {
      url: buildUrl(urlState), label: urlState.view === "reader" ? "返回上一文档" : urlState.view === "documents" && (urlState.query || urlState.filters) ? "返回搜索结果" : `返回${VIEW_LABELS[urlState.view]}`,
    } : null);
    const entry = { csScroll: 0, ...(from ? { readerFrom: from } : {}) };
    if (sameDocument) window.history.replaceState(entry, "", buildUrl(next));
    else window.history.pushState(entry, "", buildUrl(next));
    urlState = parseUrl(buildUrl(next));
    pendingScroll = 0;
    navigate();
    viewScroller().focus({ preventScroll: true });
  }

  function onLinkClick(event) {
    const anchor = event.target.closest?.("a[href]");
    if (!anchor) return;
    const href = anchor.getAttribute("href");
    if (anchor.getAttribute("aria-disabled") === "true") { event.preventDefault(); return; }
    if (event.defaultPrevented || (event.button != null && event.button !== 0) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || anchor.hasAttribute("download") || anchor.getAttribute("target")) return;
    if (href.startsWith("#") && href.length > 1) {
      const target = document.getElementById(href.slice(1));
      if (!target) return;
      event.preventDefault();
      urlState.anchor = target.id;
      window.history.replaceState(window.history.state, "", buildUrl(urlState));
      target.scrollIntoView({ block: "start" });
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      return;
    }
    if (!href.startsWith("?")) return;
    event.preventDefault();
    if (drawerOpen) setDrawer(false);
    if (anchor.hasAttribute("data-history-back") && window.history.state?.readerFrom) { window.history.back(); return; }
    follow(parseUrl(href));
  }

  function onSubmit(event) {
    const form = event.target;
    const value = (name) => form.querySelector(`[name="${name}"]`)?.value.trim() ?? "";
    const filters = () => [...form.querySelectorAll("select[name]")].filter((select) => select.name !== "entity")
      .flatMap((select) => [...select.selectedOptions].filter((option) => option.value).map((option) => `${select.name}:${option.value}`)).join(",");
    let next;
    if (form.id === "search-form") next = { view: "documents", query: value("q"), filters: filters(), unindexed: form.querySelector('[name="unindexed"]')?.checked ? "1" : "" };
    else if (form.id === "history-filter") next = { view: "history", theme: value("theme"), historyFilters: ["date", "tag", "range"].filter((key) => value(key)).map((key) => `${key}:${value(key)}`).join(",") };
    else if (form.id === "map-filter") next = { view: "map", entity: value("entity"), mapQuery: value("mapQuery") };
    else if (form.id === "relation-pick") next = { ...urlState, entity: value("entity"), filters: filters(), depth: "1" };
    else return;
    event.preventDefault();
    const focusedName = document.activeElement?.name;
    const filtersExpanded = app.querySelector("form.directory-controls [data-toggle-filters]")?.getAttribute("aria-expanded");
    follow(next);
    if (["documents", "history"].includes(next.view) && filtersExpanded != null) setFiltersExpanded(filtersExpanded === "true");
    if (focusedName) app.querySelector(`[name="${focusedName}"]`)?.focus({ preventScroll: true });
  }

  function onKeydown(event) {
    if (drawerOpen) {
      if (event.key === "Escape") { event.preventDefault(); setDrawer(false); return; }
      if (event.key === "Tab") {
        const items = focusables();
        const first = items[0], last = items.at(-1);
        if (event.shiftKey && (document.activeElement === first || !nav.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !nav.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
      }
      return;
    }
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input, select, textarea, [contenteditable]")) return;
    event.preventDefault();
    const input = document.querySelector("#search-input, #map-search-input, #history-theme, #relation-entity");
    if (input) input.focus();
    else { follow({ view: "documents" }); document.querySelector("#search-input")?.focus(); }
  }

  async function refresh() {
    if (refreshing) { refreshAgain = true; return refreshing; }
    const sequence = ++snapshotSequence;
    refreshing = (async () => {
      try {
        const next = await requestJson("/api/snapshot", AbortSignal.timeout(5000));
        if (sequence !== snapshotSequence) return;
        snapshot = next;
        snapshotError = null;
        if (snapshot.snapshot.status === "stale" && resource.data) render();
        else await navigate({ reload: true });
      } catch (error) {
        if (sequence !== snapshotSequence) return;
        snapshotError = failureMessage(error);
        if (!snapshot) render();
      }
    })();
    updateStatus();
    try { await refreshing; }
    finally {
      refreshing = null;
      updateStatus();
      if (refreshAgain) { refreshAgain = false; refresh(); }
    }
  }

  function onPopstate() {
    if (drawerOpen) setDrawer(false);
    urlState = parseUrl(window.location.search);
    pendingScroll = window.history.state?.csScroll ?? 0;
    navigate();
    viewScroller().focus({ preventScroll: true });
  }

  function onAppClick(event) {
    const filterToggle = event.target.closest?.("[data-toggle-filters]");
    if (filterToggle) setFiltersExpanded(filterToggle.getAttribute("aria-expanded") !== "true");
    if (event.target.closest?.("[data-retry]")) {
      if (snapshot && resource.error) navigate();
      else refresh();
    }
    if (event.target.closest?.("[data-cancel]")) viewController?.abort();
  }

  navToggle?.addEventListener("click", () => setDrawer(!drawerOpen));
  navToggle?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); navToggle.click(); }
  });
  navClose?.addEventListener("click", () => setDrawer(false));
  backdrop?.addEventListener("click", () => setDrawer(false));
  nav?.addEventListener("click", (event) => {
    const toggle = event.target.closest?.("[data-nav-group]");
    if (!toggle) return;
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.closest(".nav-group")?.classList.toggle("is-collapsed", !open);
    if (open) collapsedGroups.delete(toggle.dataset.navGroup);
    else collapsedGroups.add(toggle.dataset.navGroup);
  });
  app.addEventListener("submit", onSubmit);
  app.addEventListener("change", (event) => {
    if (event.target.matches("select, input[type=checkbox]")) event.target.form?.requestSubmit();
  });
  app.addEventListener("click", onAppClick);
  app.addEventListener("scroll", (event) => { if (event.target === viewScroller()) savePosition(); }, { passive: true, capture: true });
  document.addEventListener("click", onLinkClick);
  document.addEventListener("keydown", onKeydown);
  window.addEventListener("popstate", onPopstate);
  refreshButton?.addEventListener("click", () => refresh());
  const viewport = window.matchMedia?.("(min-width: 1024px)");
  viewport?.addEventListener("change", (event) => { if (event.matches && drawerOpen) setDrawer(false); });

  async function boot() {
    if (!events && dom.EventSource) {
      events = new dom.EventSource("/events");
      events.addEventListener("open", () => { connection = "connected"; updateStatus(); });
      events.addEventListener("error", () => { connection = "disconnected"; updateStatus(); });
      events.addEventListener("snapshot-changed", () => refresh());
      events.addEventListener("snapshot-stale", () => refresh());
    }
    render();
    await refresh();
    if (document.activeElement === document.body) viewScroller().focus({ preventScroll: true });
  }
  return { boot, refresh, render, navigate };
}

if (typeof document !== "undefined" && typeof window !== "undefined") {
  createWorkbench({ document, window, fetch, EventSource }).boot();
}
