// 客户端共享工具：HTML 转义、实体链接与状态徽标（纯函数，可在 Node 中测试）。

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    if (character === "&") return "&amp;";
    if (character === "<") return "&lt;";
    if (character === ">") return "&gt;";
    if (character === '"') return "&quot;";
    return "&#39;";
  });
}

// 稳定实体 ID 进入 URL；阅读状态由 entity 参数承载。
export function entityLink(entityId, text) {
  const href = `?view=reader&entity=${encodeURIComponent(entityId)}`;
  return `<a class="entity-link" href="${href}" data-entity="${escapeHtml(entityId)}">${escapeHtml(text ?? entityId)}</a>`;
}

export function pathLink(path, text) {
  const href = `?view=reader&entity=${encodeURIComponent(`source:${path}`)}`;
  return `<a class="path-link" href="${href}">${escapeHtml(text ?? path)}</a>`;
}

export function searchInput({ id, name, value = "", placeholder, label }) {
  return `<label class="search-field" for="${id}"><svg class="search-symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><span class="sr-only">${escapeHtml(label)}</span><input id="${id}" name="${name}" type="search" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off"></label>`;
}

export function pill(text, tone = "neutral") {
  return `<span class="pill pill-${tone}">${escapeHtml(text)}</span>`;
}

export function emptyState(text) {
  return `<p class="empty">${escapeHtml(text)}</p>`;
}

// 兼容视图与阅读页共用加载状态，不用虚构内容形状替代真实进展。
export function loadingState() {
  return '<div class="loading-state" role="status"><span class="spinner" aria-hidden="true"></span>正在读取资料…</div>';
}

// 长目录和历史按页展示，筛选条件由同一 URL 保留。
export function paginate(items, state) {
  const size = 100;
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(pages, Math.max(1, Number.parseInt(state.page, 10) || 1));
  const offset = (current - 1) * size;
  return { items: items.slice(offset, offset + size), current, pages, total: items.length, offset, size };
}

export function pageUrl(state, number, anchor = "") {
  const params = new URLSearchParams(Object.entries(state).filter(([, value]) => value));
  params.delete("anchor");
  params.set("page", String(number));
  if (anchor) params.set("anchor", anchor);
  return `?${params}`;
}

export function paginationNav(page, state) {
  if (page.pages <= 1) return "";
  const href = (number) => escapeHtml(pageUrl(state, number));
  return `<nav class="pagination" aria-label="资料分页"><span class="meta">第 ${page.current} / ${page.pages} 页 · ${page.total} 项</span><div>${page.current > 1 ? `<a class="button button-quiet" href="${href(page.current - 1)}">上一页</a>` : ""}${page.current < page.pages ? `<a class="button button-quiet" href="${href(page.current + 1)}">下一页</a>` : ""}</div></nav>`;
}

export function sectionTitle(text) {
  return `<h2>${escapeHtml(text)}</h2>`;
}

// 主页面两栏框架：左侧 sticky 栏位 + 右侧内容。
export function pageFrame(side, main) {
  return `<div class="page-layout">
    <aside class="page-side">${side}</aside>
    <div class="page-main">${main}</div>
  </div>`;
}

// 页面内锚点导航（栏位用）。items: [{ id, label, count? }]。
export function sideNav(items, label = "页面内导航") {
  return `<nav class="page-side-nav" aria-label="${escapeHtml(label)}">${items
    .map(
      (item) =>
        `<a href="#${escapeHtml(item.id)}" class="side-nav-link">
          <span class="side-nav-label">${escapeHtml(item.label)}</span>
          ${item.count != null ? `<span class="side-nav-count">${escapeHtml(item.count)}</span>` : ""}
        </a>`,
    )
    .join("")}</nav>`;
}

export function unconfigured(name) {
  return `<p class="empty">${escapeHtml(name)}：未配置/无资料</p>`;
}

// decision/ticket 生命周期文字与色调。
export function lifecycleTone(kind, state, readiness) {
  if (state === "closed") return { text: "已关闭", tone: "neutral" };
  if (state === "unknown") return { text: "未知", tone: "danger" };
  if (readiness === "claimed") return { text: "已认领", tone: "warn" };
  if (readiness === "blocked") return { text: "被阻塞", tone: "danger" };
  if (readiness === "frontier") return { text: "当前前沿", tone: "ok" };
  if (readiness === "ready") return { text: "Ready", tone: "ok" };
  if (readiness === "unknown") return { text: "未知", tone: "danger" };
  return { text: "打开", tone: "neutral" };
}
