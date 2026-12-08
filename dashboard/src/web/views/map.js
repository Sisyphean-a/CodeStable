// 文档地图以当前文档为中心展示一跳事实，不用缩小全图换取“全局可见”。
import { escapeHtml, entityLink, pill, paginate, paginationNav, searchInput } from "./shared.js";

const RELATION_LABELS = {
  contains: "归属", "links-to": "链接", "depends-on": "依赖", "source-of": "来源",
  "current-basis": "当前依据", evidence: "证据", "code-anchor": "代码锚点",
};

export function renderMap(snapshot, urlState = {}) {
  const map = snapshot.documentMap ?? { nodes: [], edges: [] };
  const query = String(urlState.mapQuery ?? "").trim().toLowerCase();
  const candidates = map.nodes.filter((node) => !query || [node.title, node.path, node.scope, node.group].some((value) => String(value ?? "").toLowerCase().includes(query)));
  const missing = urlState.entity && !map.nodes.some((node) => node.id === urlState.entity);
  const focused = missing ? null : candidates.find((node) => node.id === urlState.entity) ?? candidates[0];
  const nodesById = new Map(map.nodes.map((node) => [node.id, node]));
  const incoming = uniqueRelations(focused ? map.edges.filter((edge) => edge.to === focused.id && edge.from !== focused.id) : [], "incoming");
  const outgoing = uniqueRelations(focused ? map.edges.filter((edge) => edge.from === focused.id && edge.to !== focused.id) : [], "outgoing");
  const page = paginate([...incoming.map((edge) => ({ edge, direction: "incoming" })), ...outgoing.map((edge) => ({ edge, direction: "outgoing" }))], urlState);

  return `<section class="map-page page-view">
    <header class="page-heading"><div><h1>节点地图</h1><span class="meta">${map.nodes.length} 份文档 · ${map.edges.length} 条关系</span></div><a class="button button-quiet" href="?view=documents">浏览全部文档</a></header>
    <form id="map-filter" class="directory-controls" role="search">
      <div class="directory-toolbar"><div class="search-row">${searchInput({ id: "map-search-input", name: "mapQuery", value: urlState.mapQuery, placeholder: "查找文档标题、路径或范围", label: "查找地图文档" })}<button type="submit">查找文档</button>${query ? '<a class="button button-quiet clear-link" href="?view=map">清除查找</a>' : ""}</div>
      ${focused ? `<div class="map-selection"><label class="filter-select"><span>切换文档</span><select name="entity" id="map-entity" title="${escapeHtml(focused.title)}">${candidates.map((node) => `<option value="${escapeHtml(node.id)}" ${node.id === focused.id ? "selected" : ""}>${escapeHtml(node.title)}</option>`).join("")}</select></label></div>` : ""}</div>
      ${focused ? paginationNav(page, { ...urlState, entity: focused.id }) : ""}
    </form>
    <div data-view-scroll class="page-content">${focused ? `<section class="map-focus" aria-label="当前文档关系">
        <header class="map-focus-head"><div><span class="meta">${escapeHtml(focused.group ?? "")}</span><h2>${escapeHtml(focused.title)}</h2><p class="path" title="${escapeHtml(focused.path)}">${escapeHtml(focused.path)}</p></div>${entityLink(focused.id, "阅读文档")}</header>
        <div class="relationship-map">
          ${relationColumn("引用此文档", page.items.filter((item) => item.direction === "incoming").map((item) => item.edge), nodesById, "incoming", incoming.length)}
          ${relationColumn("从此文档继续", page.items.filter((item) => item.direction === "outgoing").map((item) => item.edge), nodesById, "outgoing", outgoing.length)}
        </div>
      </section>` : `<div class="empty-panel"><h2>${missing ? "所选文档已不可用" : query ? "没有匹配的文档" : "还没有可读文档"}</h2><p>${missing ? "文档可能已被删除或改名，请重新选择。" : query ? "换一个关键词，或返回完整地图。" : "检查项目资料后重新读取。"}</p>${query || missing ? '<a class="button" href="?view=map">返回完整地图</a>' : '<button type="button" data-retry>重新读取资料</button>'}</div>`}
    </div>
  </section>`;
}

function uniqueRelations(edges, direction) {
  const unique = new Map();
  for (const edge of edges) {
    const id = direction === "incoming" ? edge.from : edge.to;
    const key = `${id ?? edge.originalTarget}:${edge.kind}:${edge.resolution}`;
    if (!unique.has(key)) unique.set(key, edge);
  }
  return [...unique.values()];
}

function relationColumn(title, edges, nodesById, direction, total) {
  return `<section class="map-relations"><header class="section-heading"><h3>${title}</h3><span class="count">${edges.length === total ? total : `${edges.length} / ${total}`}</span></header>
    ${edges.length ? `<ul class="relation-nodes">${edges.map((edge) => {
      const id = direction === "incoming" ? edge.from : edge.to;
      const node = nodesById.get(id);
      return `<li><span class="relation-direction" aria-hidden="true">${direction === "incoming" ? "→" : "↗"}</span><div><span class="meta">${escapeHtml(RELATION_LABELS[edge.kind] ?? edge.kind)}</span>
        ${node ? `<a href="?view=map&amp;entity=${encodeURIComponent(node.id)}" title="${escapeHtml(node.path)}">${escapeHtml(node.title)}</a><span class="path" title="${escapeHtml(node.path)}">${escapeHtml(node.path)}</span><span class="relation-open">${entityLink(node.id, "阅读文档")}</span>` : `<span class="unresolved-target">${escapeHtml(edge.originalTarget ?? "目标不可用")}</span>${pill(edge.resolution === "external" ? "外部目标" : edge.resolution === "unsafe" ? "目标越界" : "目标未解析", "warn")}`}
      </div></li>`;
    }).join("")}</ul>` : `<p class="empty-inline">${total ? "本页没有这类关系" : direction === "incoming" ? "没有已声明的引用" : "没有已声明的出向关系"}</p>`}
  </section>`;
}
