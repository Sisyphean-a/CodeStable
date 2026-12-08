// 全局时间线和月文件使用同一套条目呈现；记录只来自语义历史投影。
import { escapeHtml, entityLink, pill, loadingState, paginate, paginationNav, pageUrl, searchInput } from "./shared.js";

const TAG_TONES = { 功能: "ok", 缺陷: "danger", 重构: "warn", 演进: "neutral" };

export function renderHistory(snapshot, urlState = {}, data = null, error = null) {
  const filters = Object.fromEntries((urlState.historyFilters ?? "").split(",").filter(Boolean).map((part) => {
    const colon = part.indexOf(":");
    return [part.slice(0, colon), part.slice(colon + 1)];
  }));
  const filtered = Boolean(urlState.theme || urlState.historyFilters);
  const count = Object.keys(filters).length;
  const page = data ? paginate(data.months.flatMap((month) => month.entries), urlState) : null;
  return `<section class="history-page page-view">
    <header class="page-heading"><div><h1>项目历史</h1><span class="meta">${data ? `${data.total} 条记录` : "按月份阅读"}</span></div></header>
    <form id="history-filter" class="directory-controls" role="search">
      <div class="directory-toolbar"><div class="search-row">${searchInput({ id: "history-theme", name: "theme", value: urlState.theme, placeholder: "查找结果、原因或范围", label: "查找历史结果或原因" })}<button type="submit">查找历史</button>${filtered ? '<a class="button button-quiet clear-link" href="?view=history">清除筛选</a>' : ""}</div>
        <button id="history-filter-toggle" class="button-quiet filter-toggle" type="button" data-toggle-filters aria-controls="history-filter-panel" aria-expanded="${count > 0}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg><span>按字段筛选</span>${count ? `<span class="filter-count">${count}</span>` : ""}</button>
      </div>
      <div id="history-filter-panel" class="directory-filter-panel" data-filter-panel role="group" aria-labelledby="history-filter-toggle" ${count ? "" : "hidden"}><div class="advanced-fields">
        <label class="filter-select"><span>月份</span><input type="month" name="date" value="${escapeHtml(filters.date ?? "")}"></label>
        <label class="filter-select"><span>标签</span><select name="tag"><option value="">全部</option>${Object.keys(TAG_TONES).map((tag) => `<option value="${tag}" ${filters.tag === tag ? "selected" : ""}>${tag}</option>`).join("")}</select></label>
        <label class="filter-select"><span>范围</span><input type="text" name="range" value="${escapeHtml(filters.range ?? "")}" placeholder="输入范围名称"></label>
      </div></div>${page ? paginationNav(page, urlState) : ""}
    </form>
    <div data-view-scroll class="page-content">${data ? renderTimeline(snapshot, data, filtered, urlState, page) : error ? `<div class="empty-panel error-panel" role="alert"><h2>历史读取失败</h2><p>${escapeHtml(error)}</p><button type="button" data-retry>重试读取历史</button></div>` : loadingState()}</div>
  </section>`;
}

function renderTimeline(snapshot, data, filtered, state, page) {
  if (!data.total) return `<div class="empty-panel"><h2>${filtered ? "没有匹配的历史记录" : "还没有历史记录"}</h2><p>${filtered ? "换一个关键词或放宽筛选条件。" : "项目记录更新后会显示在这里。"}</p>${filtered ? '<a class="button button-quiet" href="?view=history">清除筛选</a>' : '<button type="button" data-retry>重新读取历史</button>'}</div>`;
  const visible = new Set(page.items.map((entry) => entry.id));
  let offset = 0;
  const navigation = data.months.map((month) => {
    const targetPage = Math.floor(offset / page.size) + 1;
    offset += month.entries.length;
    return `<a id="month-link-${escapeHtml(month.name)}" href="${escapeHtml(pageUrl(state, targetPage, `month-${month.name}`))}"><span>${escapeHtml(month.name)}</span><span class="count">${month.entries.length}</span></a>`;
  }).join("");
  const months = data.months.map((month) => ({ ...month, entries: month.entries.filter((entry) => visible.has(entry.id)) })).filter((month) => month.entries.length);
  return `<div class="history-layout">
    <nav class="month-navigation" aria-label="历史月份">${navigation}</nav>
    <div class="history-timeline">${months.map((month) => {
      const document = (snapshot.documents ?? []).find((item) => item.path === month.path);
      return `<section id="month-${escapeHtml(month.name)}" class="history-month"><header class="section-heading"><h2>${escapeHtml(month.name)}</h2>${document ? entityLink(document.id, "阅读本月记录") : ""}</header>
        <ol class="timeline">${month.entries.map((entry) => renderHistoryEntry(entry)).join("")}</ol>
      </section>`;
    }).join("")}${data.invalidCount ? `<p class="inline-warning" role="status">另有 ${data.invalidCount} 条记录格式不完整，请打开对应月文件查看。</p>` : ""}</div>
  </div>`;
}

export function renderHistoryEntry(entry, { showDate = true, context = false, documentsById = new Map() } = {}) {
  const basis = entry.currentBasis?.raw ?? "";
  const evidence = entry.evidence?.raw ?? "";
  const references = new Map();
  if (context) for (const relation of entry.chain ?? []) {
    const document = documentsById.get(relation.to);
    if (relation.resolution === "resolved" && document) references.set(document.id, document);
  }
  return `<li class="timeline-entry"><div class="timeline-meta">${showDate ? `<time>${escapeHtml(entry.date)}</time>` : ""}${pill(entry.tag, TAG_TONES[entry.tag] ?? "neutral")}${entry.range ? `<span class="meta" title="${escapeHtml(entry.range)}">${escapeHtml(entry.range)}</span>` : ""}</div>
    <h3>${escapeHtml(entry.result)}</h3>${entry.reason ? `<p class="history-reason"><span class="meta">原因</span> ${escapeHtml(entry.reason)}</p>` : ""}
    ${context && (basis || evidence || references.size) ? `<details class="entry-context" data-disclosure-key="${escapeHtml(entry.id)}"><summary id="entry-context-${escapeHtml(entry.id)}">依据与证据</summary><dl>${basis ? `<div><dt>当前依据</dt><dd>${escapeHtml(basis)}</dd></div>` : ""}${evidence ? `<div><dt>证据</dt><dd>${escapeHtml(evidence)}</dd></div>` : ""}</dl>${references.size ? `<div class="entry-references">${[...references.values()].map((document) => entityLink(document.id, document.title)).join("")}</div>` : ""}</details>` : ""}
  </li>`;
}
