// 原文与结构化历史共用阅读壳；条目语义只取服务端索引，不从 HTML 再解析。
import { entityLink, escapeHtml, pill, loadingState, paginate, paginationNav } from "./shared.js";
import { renderHistoryEntry } from "./history.js";

export function renderReader(snapshot, urlState = {}, detail = null, loadError = null) {
  const target = urlState.entity ?? "";
  const { backHref = "?view=documents", backLabel = "返回全部文档", ...route } = urlState;
  const back = `<a id="reader-back" class="back-link reader-back" href="${escapeHtml(backHref)}" data-history-back title="${escapeHtml(backLabel)}" aria-label="${escapeHtml(backLabel)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m12 5-7 7 7 7M5 12h15"/></svg></a>`;
  const known = (snapshot.documents ?? []).find((document) => document.id === target) ?? (snapshot.entities ?? []).find((entity) => entity.id === target);
  if (!target || !/^[A-Za-z][A-Za-z0-9]*:/.test(target) || loadError === "not-found") {
    return readerState("对象不可用", `<p>文档可能已被删除或改名，请返回来源重新选择。</p><p class="path">${escapeHtml(target)}</p>`, back);
  }
  if (loadError && !detail) return readerState(known?.title ?? "读取文档", '<div class="empty-panel error-panel" role="alert"><h2>读取失败</h2><p>无法取得资料详情，请检查本地服务后重试。</p><button type="button" data-retry>重试读取</button></div>', back);
  if (!detail) return readerState(known?.title ?? "读取文档", loadingState(), back);

  const title = detail.document?.title ?? detail.title ?? detail.id;
  const sourcePath = detail.source?.path ?? "";
  const unavailable = detail.status === "unavailable" || detail.source?.validity === "unavailable";
  const monthly = detail.kind === "HistoryDocument" && detail.hasMarkdown;
  const structured = monthly && route.format !== "source";
  if (structured && !detail.history) {
    const original = new URLSearchParams({ view: "reader", entity: detail.id, format: "source" });
    return readerState(title, `<div class="empty-panel error-panel" role="alert"><h2>历史条目数据未提供</h2><p>若刚更新代码，请重启 cs web 后重试；也可直接阅读原文。</p><a class="button button-quiet" href="?${escapeHtml(original.toString())}">查看原文</a></div>`, back);
  }
  const content = prepareContent(detail.contentHtml ?? "", title, detail.headings ?? []);
  const page = structured ? paginate(detail.history.months.flatMap((month) => month.entries), route) : null;
  const dates = structured ? [...new Set(page.items.map((entry) => entry.date))] : [];
  const outline = structured ? dates.map((date) => ({ anchor: `history-date-${date}`, text: date, level: 2 })) : content.headings;
  const relations = readableRelations(detail);
  const diagnostics = detail.diagnostics ?? [];
  const formatLink = (format) => {
    const params = new URLSearchParams(Object.entries({ ...route, view: "reader", entity: detail.id, format, page: "", anchor: "" }).filter(([, value]) => value));
    return `?${params}`;
  };
  let body;
  if (unavailable) body = `<div class="empty-panel error-panel" role="alert"><h2>这份资料当前不可读取</h2><p>${escapeHtml(diagnostics[0]?.message ?? "检查来源文件和本地服务后重试。")}</p><button type="button" data-retry>重新读取资料</button></div>`;
  else if (structured) body = renderMonth(snapshot, detail.history, page, dates);
  else body = detail.hasMarkdown ? `<article class="reader-content" id="reader-content">${content.html}</article>` : '<div class="empty-panel"><h2>该对象没有文档正文</h2><p>返回来源资料，或从已声明的关系继续查找。</p></div>';

  return `<section class="reader-page page-view">
    <header class="reader-head"><div class="reader-toolbar">${back}<h1 title="${escapeHtml(title)}${sourcePath ? `\n${escapeHtml(sourcePath)}` : ""}">${escapeHtml(title)}</h1>
      ${structured && page.pages === 1 ? `<span class="reader-count meta" title="${detail.history.total} 条已解析记录">${detail.history.total} 条记录</span>` : ""}
      ${detail.document && detail.id !== detail.document.id ? `<span class="reader-object meta" title="来源对象：${escapeHtml(detail.title)}">对象：${escapeHtml(detail.title)}</span>` : ""}
      ${unavailable ? pill("读取失败", "danger") : ""}
      ${detail.source?.validity && !["valid", "unavailable"].includes(detail.source.validity) ? pill("资料不完整", "warn") : ""}
      ${diagnostics.length ? `<a class="diagnostic-link reader-alert" href="#document-diagnostics">读取问题 ${diagnostics.length}</a>` : ""}
      ${monthly ? `<nav class="reader-formats" aria-label="历史阅读方式"><a href="${escapeHtml(formatLink(""))}" aria-label="按条目阅读" title="按条目阅读" ${structured ? 'aria-current="true"' : ""}><span class="format-full">按条目阅读</span><span class="format-short" aria-hidden="true">条目</span></a><a href="${escapeHtml(formatLink("source"))}" aria-label="查看原文" title="查看原文" ${!structured ? 'aria-current="true"' : ""}><span class="format-full">查看原文</span><span class="format-short" aria-hidden="true">原文</span></a></nav>` : ""}
      ${page ? paginationNav(page, { ...route, view: "reader", entity: detail.id }) : ""}</div>
    </header>
    <div data-view-scroll class="page-content"><div class="reader-layout">
      ${outline.length > 1 ? `<aside class="reader-outline"><details open data-disclosure-key="reader-outline"><summary id="reader-outline-toggle">${structured ? "本页日期" : "文内目录"}</summary><nav aria-label="${structured ? "本页日期" : "文内目录"}">${outline.map((heading) => `<a id="outline-link-${escapeHtml(heading.anchor)}" href="#${escapeHtml(heading.anchor)}" class="outline-level-${heading.level}" title="${escapeHtml(heading.text)}">${escapeHtml(heading.text)}</a>`).join("")}</nav></details></aside>` : ""}
      <div class="reader-body">${body}
        ${relations.length ? `<section class="reader-relations" id="document-relations"><h2>相关资料</h2><ul class="related-list">${relations.map((relation) => `<li><span class="meta">${escapeHtml(relation.label)}</span>${entityLink(relation.documentId, relation.documentTitle)}</li>`).join("")}</ul></section>` : ""}
        ${diagnostics.length ? `<section class="reader-diagnostics" id="document-diagnostics"><h2>读取问题</h2><ul class="plain-list">${diagnostics.map((diagnostic) => `<li><span>${escapeHtml(diagnostic.message)}</span></li>`).join("")}</ul></section>` : ""}
      </div>
    </div></div>
  </section>`;
}

function readerState(title, body, back) {
  return `<section class="reader-state page-view"><header class="reader-head"><div class="reader-toolbar">${back}<h1 title="${escapeHtml(title)}">${escapeHtml(title)}</h1></div></header><div data-view-scroll class="page-content"><div class="reader-state-body">${body}</div></div></section>`;
}

function renderMonth(snapshot, history, page, dates) {
  const documentsById = new Map((snapshot.documents ?? []).flatMap((document) => [[document.id, document], [`source:${document.path}`, document]]));
  return `<div class="month-reading">${history.invalidCount ? `<p class="inline-warning" role="status">${history.invalidCount} 条记录无法解析，切换原文可查看完整内容。</p>` : ""}
    ${page.total ? dates.map((date) => `<section class="history-date" id="history-date-${escapeHtml(date)}"><header class="section-heading"><h2>${escapeHtml(date)}</h2><span class="count">${page.items.filter((entry) => entry.date === date).length}</span></header><ol class="timeline">${page.items.filter((entry) => entry.date === date).map((entry) => renderHistoryEntry(entry, { showDate: false, context: true, documentsById })).join("")}</ol></section>`).join("") : '<div class="empty-panel"><h2>没有可按条目展示的记录</h2><p>可切换原文查看完整内容。</p></div>'}
  </div>`;
}

const RELATION_LABELS = { contains: "归属", "links-to": "链接到", "depends-on": "依赖", "source-of": "来源", "current-basis": "当前依据", evidence: "证据" };
function readableRelations(detail) {
  const unique = new Map();
  for (const relation of [...(detail.relations?.outgoing ?? []), ...(detail.relations?.incoming ?? [])]) {
    const documentId = relation.documentId;
    if (!documentId || documentId === (detail.document?.id ?? detail.id)) continue;
    const key = `${relation.direction}:${documentId}:${relation.kind}`;
    unique.set(key, { ...relation, label: relation.direction === "incoming" ? "引用此文档" : RELATION_LABELS[relation.kind] ?? "关联资料" });
  }
  return [...unique.values()];
}

function prepareContent(html, title, sourceHeadings) {
  const headings = [];
  let first = true;
  let previousLevel = 1;
  let offset = 0;
  const content = html.replace(/<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/g, (_, rawLevel, attributes, inner) => {
    const anchor = /\bid="([^"]*)"/.exec(attributes)?.[1] ?? "";
    if (first && rawLevel === "1" && inner.replace(/<[^>]*>/g, "").trim() === escapeHtml(title)) {
      first = false;
      return `<span class="document-anchor" id="${anchor}"></span>`;
    }
    if (first && rawLevel === "1") offset = 1;
    first = false;
    const level = Math.max(2, Math.min(6, Number(rawLevel) + offset, previousLevel + 1));
    previousLevel = level;
    const text = sourceHeadings.find((heading) => heading.anchor === anchor)?.text ?? inner.replace(/<[^>]*>/g, "");
    headings.push({ level, anchor, text });
    return `<h${level}${attributes}>${inner}</h${level}>`;
  });
  return { html: content, headings };
}
