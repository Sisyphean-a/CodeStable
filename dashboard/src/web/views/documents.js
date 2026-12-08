// 目录和查询共用文档主区域；搜索结果已经由索引按来源文档归并。
import { escapeHtml, pill, loadingState, paginate, paginationNav, searchInput } from "./shared.js";

export const DOCUMENT_GROUPS = ["当前态", "包与能力", "工作状态资料", "历史", "读者与技能资料"];
const CATEGORY_LABELS = {
  "current-state": "当前态", "work-state": "工作状态资料", history: "历史",
  "reader-document": "读者文档", skill: "技能",
};
const KIND_LABELS = {
  AttentionDocument: "注意力规则", ArchitectureIndex: "架构索引", ArchitectureDocument: "架构文档",
  RequirementIndex: "领域索引", RequirementDocument: "领域文档", HistoryDocument: "历史月文件",
  DecisionMap: "探路资料", Decision: "决策文档", Specification: "规格", Ticket: "工单文档",
  ReaderDocument: "读者文档", Skill: "技能",
};

export function renderDocuments(snapshot, urlState = {}, result = null) {
  const documents = snapshot.documents ?? [];
  const query = urlState.query ?? "";
  const filters = urlState.filters ?? "";
  const searching = Boolean(query || filters || urlState.unindexed === "1");
  const page = paginate(searching ? result?.results ?? [] : documents, urlState);
  const advancedCount = filters.split(",").filter((filter) => filter && !filter.startsWith("category:")).length + (urlState.unindexed === "1" ? 1 : 0);
  return `<section class="document-library page-view">
    <header class="page-heading"><div><h1>${query ? "搜索资料" : "全部文档"}</h1>
      <span class="meta">${documents.length} 份文档</span></div>
      <a class="button button-quiet" href="?view=map">打开节点地图</a>
    </header>
    <form id="search-form" class="directory-controls" role="search">
      <div class="directory-toolbar">
        <div class="search-row">
          ${searchInput({ id: "search-input", name: "q", value: query, placeholder: "搜索标题、路径或正文", label: "搜索项目资料" })}
          <button type="submit">搜索资料</button>
          ${searching ? '<a class="button button-quiet clear-link" href="?view=documents" aria-label="清除搜索与筛选" title="清除搜索与筛选">清除</a>' : ""}
        </div>
        <div class="category-filter">${selectFilter("类别", "category", CATEGORY_LABELS, filters)}</div>
        <button id="directory-filter-toggle" class="button-quiet filter-toggle" type="button" data-toggle-filters aria-controls="directory-filter-panel" aria-expanded="${advancedCount > 0}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg><span>精确筛选</span>${advancedCount ? `<span class="filter-count" aria-label="已启用 ${advancedCount} 项">${advancedCount}</span>` : ""}</button>
      </div>
      <div id="directory-filter-panel" class="directory-filter-panel" data-filter-panel role="group" aria-labelledby="directory-filter-toggle" ${advancedCount ? "" : "hidden"}>
          <div class="advanced-fields">
            ${selectFilter("文档类型", "kind", KIND_LABELS, filters)}
            ${selectFilter("状态", "state", { open: "打开", closed: "关闭", unknown: "未知", clean: "无变更", changed: "有变更", unavailable: "不可用" }, filters)}
            ${selectFilter("就绪状态", "readiness", { frontier: "当前前沿", ready: "已就绪", claimed: "已认领", blocked: "被阻塞", none: "不适用", unknown: "未知" }, filters)}
            ${selectFilter("历史标签", "tag", { 功能: "功能", 缺陷: "缺陷", 重构: "重构", 演进: "演进" }, filters)}
            ${selectFilter("关系类型", "relation", { contains: "归属", "links-to": "文档链接", "depends-on": "依赖", "source-of": "来源", "current-basis": "当前依据", evidence: "证据", "code-anchor": "代码锚点" }, filters)}
          </div>
          <label class="checkbox-field"><input type="checkbox" name="unindexed" value="1" ${urlState.unindexed === "1" ? "checked" : ""}>显示未索引路径</label>
      </div>${paginationNav(page, urlState)}
    </form>
    <div data-view-scroll class="page-content"><div class="directory-body">
      ${searching ? renderResults(result, query, urlState) : renderDirectory(documents, urlState)}
    </div>
    ${result?.unindexed?.length ? `<section class="unindexed-section"><h2>未索引文档</h2><ul class="plain-list">${result.unindexed.map((item) => `<li><span class="path" title="${escapeHtml(item.path)}">${escapeHtml(item.path)}</span><span class="meta">${escapeHtml(item.reason)}</span></li>`).join("")}</ul></section>` : ""}
    </div>
  </section>`;
}

function renderDirectory(documents, state) {
  if (!documents.length) return `<div class="empty-panel"><h2>还没有可读文档</h2><p>检查项目的资料目录，更新后重新读取。</p><button type="button" data-retry>重新读取资料</button></div>`;
  const page = paginate(documents, state);
  return DOCUMENT_GROUPS.map((group, index) => {
    const items = page.items.filter((document) => document.group === group);
    if (!items.length) return "";
    return `<section class="directory-group" id="directory-${index}"><header class="section-heading"><h2>${escapeHtml(group)}</h2><span class="count">${items.length}</span></header>
      <ul class="document-list">${items.map(renderDocument).join("")}</ul>
    </section>`;
  }).join("");
}

function renderResults(result, query, state) {
  if (!result) return loadingState();
  if (result.error) return `<div class="empty-panel error-panel" role="alert"><h2>搜索失败</h2><p>${escapeHtml(result.error)}</p><button type="button" data-retry>重试搜索</button></div>`;
  if (!result.total) return `<div class="empty-panel"><h2>没有匹配的文档</h2><p>${query ? `尝试更短的关键词，或放宽筛选条件。` : "放宽筛选条件后重新查找。"}</p><a class="button" href="?view=documents">清除搜索与筛选</a></div>`;
  const page = paginate(result.results, state);
  return `<section class="search-results"><header class="section-heading"><h2>匹配文档</h2><span class="count">${result.total} 份</span></header>
    <ul class="document-list search-result-list">${page.items.map(renderDocument).join("")}</ul></section>`;
}

function renderDocument(document) {
  const state = document.validity && document.validity !== "valid"
    ? pill(document.validity === "unavailable" ? "读取失败" : "资料不完整", "danger") : "";
  return `<li><a class="document-row entity-link" href="?view=reader&amp;entity=${encodeURIComponent(document.id)}" data-entity="${escapeHtml(document.id)}" title="${escapeHtml(document.path)}">
    <svg class="document-symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Z"/><path d="M14 3v5h5M8 12h8M8 16h6"/></svg>
    <span class="document-copy"><span class="document-title-line"><span class="document-name" title="${escapeHtml(document.title)}">${escapeHtml(document.title)}</span>${state}</span><span class="document-path path" title="${escapeHtml(document.path)}">${escapeHtml(document.path)}</span></span>
    </a>${document.snippet ? `<p class="search-snippet">${escapeHtml(document.snippet)}</p>` : ""}</li>`;
}

function selectFilter(label, name, options, activeFilters) {
  const active = activeFilters.split(",").filter((filter) => filter.startsWith(`${name}:`)).map((filter) => filter.slice(name.length + 1));
  // 旧 URL 的同字段多值仍保留可见选择；日常使用单选，避免原生 multiple size=1 的隐含操作。
  const multiple = active.length > 1;
  return `<label class="filter-select"><span>${escapeHtml(label)}</span><span class="select-field"><select name="${name}" ${multiple ? 'multiple size="3"' : ""}>
    <option value="" ${active.length ? "" : "selected"}>全部</option>${Object.entries(options).map(([value, text]) => `<option value="${value}" ${active.includes(value) ? "selected" : ""}>${text}</option>`).join("")}
  </select><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></span></label>`;
}
