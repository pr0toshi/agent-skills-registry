const app = document.getElementById("app");

const TYPE_ORDER = ["ecosystem", "standard", "skill", "subskill"];
const TYPE_LABELS = {
  ecosystem: "Ecosystem",
  standard: "Standard",
  skill: "Skill",
  subskill: "Subskill",
};

const state = {
  data: null,
  entries: [],
  byId: new Map(),
  search: "",
  type: "all",
  tag: "all",
  selectedId: null,
  error: null,
};

init().catch((error) => {
  state.error = error instanceof Error ? error.message : String(error);
  render();
});

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) {
    return;
  }

  const action = target.dataset.action;

  if (action === "select") {
    setSelected(target.dataset.entryId);
  }

  if (action === "set-type") {
    state.type = target.dataset.value || "all";
    render();
  }

  if (action === "set-tag") {
    state.tag = target.dataset.value || "all";
    render();
  }

  if (action === "clear-filters") {
    state.search = "";
    state.type = "all";
    state.tag = "all";
    render();
  }
});

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-role='search']")) {
    const caret = event.target.selectionStart ?? state.search.length;
    state.search = event.target.value;
    render();
    const nextInput = document.querySelector("[data-role='search']");
    if (nextInput instanceof HTMLInputElement) {
      nextInput.focus();
      nextInput.setSelectionRange(caret, caret);
    }
  }
});

window.addEventListener("hashchange", () => {
  const entryId = readHashId();
  if (entryId && state.byId.has(entryId)) {
    state.selectedId = entryId;
    render();
  }
});

async function init() {
  const response = await fetch("./api/registry.json");
  if (!response.ok) {
    throw new Error(`Failed to load registry.json (${response.status})`);
  }

  const data = await response.json();
  state.data = data;
  state.entries = [...(data.entries || [])].sort(sortEntries);
  state.byId = new Map(state.entries.map((entry) => [entry.id, entry]));

  const hashId = readHashId();
  const featuredId = data.meta?.featuredId;

  if (hashId && state.byId.has(hashId)) {
    state.selectedId = hashId;
  } else if (featuredId && state.byId.has(featuredId)) {
    state.selectedId = featuredId;
  } else if (state.entries[0]) {
    state.selectedId = state.entries[0].id;
  }

  render();
}

function render() {
  if (state.error) {
    app.innerHTML = `
      <section class="loading-panel">
        <p class="eyebrow">Registry error</p>
        <h2>Could not load the skill graph</h2>
        <p>${escapeHtml(state.error)}</p>
      </section>
    `;
    return;
  }

  if (!state.data) {
    return;
  }

  const filtered = getFilteredEntries();
  const selected = getSelectedEntry(filtered);
  const visibleSet = new Set(filtered.map((entry) => entry.id));
  const topTags = getTopTags();
  const selectedTags = selected?.tags || [];

  app.innerHTML = `
    <aside class="panel sidebar">
      <div class="panel-header">
        <div>
          <p class="eyebrow">Vault view</p>
          <h2 class="panel-title">Graph navigation</h2>
          <p class="panel-copy">
            Search like npm, browse like a wiki, and keep the hierarchy clean enough for agents.
          </p>
        </div>
        <label>
          <input
            class="search-input"
            data-role="search"
            type="search"
            placeholder="Search skills, tags, commands..."
            value="${escapeHtml(state.search)}"
          />
        </label>
      </div>

      <section class="panel-section">
        <p class="section-label">Type</p>
        <div class="pill-row">
          ${renderTypePills()}
        </div>
      </section>

      <section class="panel-section">
        <p class="section-label">Popular tags</p>
        <div class="tag-row">
          <button class="pill ${state.tag === "all" ? "active" : ""}" data-action="set-tag" data-value="all">
            all
          </button>
          ${topTags
            .map(
              ({ tag }) => `
                <button class="pill ${state.tag === tag ? "active" : ""}" data-action="set-tag" data-value="${escapeHtml(tag)}">
                  ${escapeHtml(tag)}
                </button>
              `,
            )
            .join("")}
        </div>
      </section>

      <section class="panel-section">
        <p class="section-label">Hierarchy</p>
        <div class="tree">
          ${renderTree(visibleSet)}
        </div>
      </section>
    </aside>

    <section class="panel catalog">
      <div class="catalog-header">
        <div class="hero-card">
          <div class="hero-topline">
            <div>
              <p class="eyebrow">Selected entry</p>
              <h2>${escapeHtml(selected.name)}</h2>
            </div>
            <span class="type-badge">
              <span class="type-dot"></span>
              ${escapeHtml(TYPE_LABELS[selected.type] || selected.type)}
            </span>
          </div>

          <div class="hero-grid">
            <div class="stat-card">
              <p class="entry-context">${escapeHtml(selected.context)}</p>
              <div class="stat-row">
                <div class="stat-card">
                  <p class="stat-value">${state.entries.length}</p>
                  <p class="stat-copy">total entries</p>
                </div>
                <div class="stat-card">
                  <p class="stat-value">${filtered.length}</p>
                  <p class="stat-copy">visible after filters</p>
                </div>
                <div class="stat-card">
                  <p class="stat-value">${selected.skills.length}</p>
                  <p class="stat-copy">attached scripts</p>
                </div>
              </div>
            </div>

            <div class="graph-card">
              <h3>Path</h3>
              <div class="graph-row">
                ${renderPathGraph(selected)}
              </div>
              <h3>Children</h3>
              <div class="graph-row">
                ${renderChildrenGraph(selected)}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="catalog-body">
        <div class="catalog-toolbar">
          <div>
            <h3 class="catalog-grid-title">Registry cards</h3>
            <p class="panel-copy">
              Each card keeps the same machine-readable structure: context, parent, more, skills, sub, tags.
            </p>
          </div>
          <button class="ghost-button" data-action="clear-filters">Clear filters</button>
        </div>

        <div class="catalog-grid">
          ${renderCards(filtered, selected.id)}
        </div>
      </div>
    </section>

    <aside class="panel inspector">
      <div class="detail-header">
        <p class="eyebrow">Inspector</p>
        <div class="breadcrumb-row">
          ${renderBreadcrumbs(selected)}
        </div>
        <h2 class="detail-title">${escapeHtml(selected.name)}</h2>
        <p class="detail-copy">${escapeHtml(selected.summary)}</p>
      </div>

      <div class="detail-body">
        <div class="detail-stack">
          <section class="detail-block">
            <h3>Entry fields</h3>
            <div class="meta-grid">
              <div class="meta-cell">
                <span class="meta-label">id</span>
                <span>${escapeHtml(selected.id)}</span>
              </div>
              <div class="meta-cell">
                <span class="meta-label">type</span>
                <span>${escapeHtml(TYPE_LABELS[selected.type] || selected.type)}</span>
              </div>
              <div class="meta-cell">
                <span class="meta-label">parent</span>
                <span>${escapeHtml(selected.parent || "root")}</span>
              </div>
              <div class="meta-cell">
                <span class="meta-label">sub count</span>
                <span>${selected.sub.length}</span>
              </div>
            </div>
          </section>

          <section class="detail-block">
            <h3>Relationships</h3>
            <div class="related-row">
              ${selected.parent ? renderRelatedChip(selected.parent, "parent") : ""}
              ${selected.sub.map((entryId) => renderRelatedChip(entryId, "child")).join("")}
            </div>
          </section>

          <section class="detail-block">
            <h3>More</h3>
            <div class="detail-list">
              ${renderLinks(selected.more)}
            </div>
          </section>

          <section class="detail-block">
            <h3>Skills</h3>
            <div class="detail-list">
              ${renderSkills(selected.skills)}
            </div>
          </section>

          <section class="detail-block">
            <h3>Tags</h3>
            <div class="tag-row">
              ${selectedTags.map((tag) => renderTagButton(tag)).join("")}
            </div>
          </section>

          <section class="detail-block">
            <h3>Agent API</h3>
            <div class="api-card">
              ${renderApiSection(selected)}
            </div>
          </section>

          <section class="detail-block">
            <h3>JSON preview</h3>
            <pre>${escapeHtml(JSON.stringify(selected, null, 2))}</pre>
          </section>
        </div>
      </div>
    </aside>
  `;
}

function renderTypePills() {
  const counts = TYPE_ORDER.reduce((accumulator, type) => {
    accumulator[type] = state.entries.filter((entry) => entry.type === type).length;
    return accumulator;
  }, {});

  const allCount = state.entries.length;

  return [
    `<button class="pill ${state.type === "all" ? "active" : ""}" data-action="set-type" data-value="all">all · ${allCount}</button>`,
    ...TYPE_ORDER.map(
      (type) => `
        <button class="pill ${state.type === type ? "active" : ""}" data-action="set-type" data-value="${type}">
          ${escapeHtml(TYPE_LABELS[type])} · ${counts[type]}
        </button>
      `,
    ),
  ].join("");
}

function renderTree(visibleSet) {
  const roots = state.entries.filter((entry) => !entry.parent);
  return roots
    .filter((entry) => entryVisible(entry.id, visibleSet))
    .map((entry) => renderTreeNode(entry, visibleSet, 0))
    .join("");
}

function renderTreeNode(entry, visibleSet, depth) {
  const children = getChildren(entry.id).filter((child) => entryVisible(child.id, visibleSet));
  return `
    <div class="tree-group">
      <button
        class="tree-item ${state.selectedId === entry.id ? "active" : ""}"
        data-action="select"
        data-entry-id="${escapeHtml(entry.id)}"
        style="--depth:${depth}"
      >
        <span class="tree-main">
          <span class="tree-name">${escapeHtml(entry.name)}</span>
          <span class="tree-meta">${escapeHtml(TYPE_LABELS[entry.type] || entry.type)}</span>
        </span>
        <span class="tree-count">${children.length}</span>
      </button>
      ${
        children.length
          ? `<div class="tree-children">${children
              .map((child) => renderTreeNode(child, visibleSet, depth + 1))
              .join("")}</div>`
          : ""
      }
    </div>
  `;
}

function renderPathGraph(entry) {
  const path = getPath(entry);
  return path
    .map(
      (item, index) => `
        ${index > 0 ? '<span class="graph-arrow">→</span>' : ""}
        <button
          class="graph-node ${item.id === entry.id ? "current" : ""}"
          data-action="select"
          data-entry-id="${escapeHtml(item.id)}"
        >
          <span>${escapeHtml(item.name)}</span>
          <small>${escapeHtml(TYPE_LABELS[item.type] || item.type)}</small>
        </button>
      `,
    )
    .join("");
}

function renderChildrenGraph(entry) {
  const children = getChildren(entry.id);
  if (!children.length) {
    return `<div class="empty-card"><p class="empty-kicker">Leaf node</p><p class="empty-copy">No subskills or child nodes attached yet.</p></div>`;
  }

  return children
    .map(
      (child) => `
        <button class="graph-node" data-action="select" data-entry-id="${escapeHtml(child.id)}">
          <span>${escapeHtml(child.name)}</span>
          <small>${escapeHtml(TYPE_LABELS[child.type] || child.type)}</small>
        </button>
      `,
    )
    .join("");
}

function renderCards(entries, selectedId) {
  if (!entries.length) {
    return `
      <div class="empty-card">
        <p class="empty-kicker">No matches</p>
        <p class="empty-copy">Try another tag, type, or search phrase.</p>
      </div>
    `;
  }

  return entries
    .map(
      (entry, index) => `
        <button
          class="entry-card ${selectedId === entry.id ? "selected" : ""}"
          data-action="select"
          data-entry-id="${escapeHtml(entry.id)}"
          style="--delay:${index}"
        >
          <div class="entry-head">
            <div>
              <p class="card-trail">${escapeHtml(buildTrail(entry))}</p>
              <h3 class="entry-title">${escapeHtml(entry.name)}</h3>
            </div>
            <span class="type-badge">
              <span class="type-dot"></span>
              ${escapeHtml(TYPE_LABELS[entry.type] || entry.type)}
            </span>
          </div>
          <p class="entry-summary">${escapeHtml(entry.summary)}</p>
          <div class="meta-line">
            parent: ${escapeHtml(entry.parent || "root")} · skills: ${entry.skills.length} · sub: ${entry.sub.length}
          </div>
          <div class="entry-tags">
            ${entry.tags.slice(0, 4).map((tag) => `<span class="tag-chip">${escapeHtml(tag)}</span>`).join("")}
          </div>
        </button>
      `,
    )
    .join("");
}

function renderBreadcrumbs(entry) {
  return getPath(entry)
    .map(
      (item) => `
        <button
          class="inline-action ${item.id === entry.id ? "active" : ""}"
          data-action="select"
          data-entry-id="${escapeHtml(item.id)}"
        >
          ${escapeHtml(item.name)}
        </button>
      `,
    )
    .join("");
}

function renderRelatedChip(entryId, role) {
  const entry = state.byId.get(entryId);
  if (!entry) {
    return "";
  }

  return `
    <button class="related-chip" data-action="select" data-entry-id="${escapeHtml(entry.id)}">
      ${escapeHtml(role)} · ${escapeHtml(entry.name)}
    </button>
  `;
}

function renderLinks(links) {
  if (!links.length) {
    return `<div class="empty-card"><p class="empty-copy">No external references attached yet.</p></div>`;
  }

  return links
    .map(
      (item) => `
        <div class="link-card">
          ${
            item.href
              ? `<a href="${escapeHtml(item.href)}" target="_blank" rel="noreferrer"><strong>${escapeHtml(item.label)}</strong></a>`
              : `<strong>${escapeHtml(item.label)}</strong>`
          }
          <p class="list-copy">${escapeHtml(item.description || "")}</p>
        </div>
      `,
    )
    .join("");
}

function renderSkills(skills) {
  if (!skills.length) {
    return `<div class="empty-card"><p class="empty-copy">No scripts or executable artifacts attached yet.</p></div>`;
  }

  return skills
    .map(
      (skill) => `
        <div class="skill-card">
          <div class="skill-meta">
            <span class="skill-kind">${escapeHtml(skill.kind)}</span>
            <strong>${escapeHtml(skill.name)}</strong>
          </div>
          <p class="list-copy">${escapeHtml(skill.summary || "")}</p>
          ${skill.command ? `<p class="code-line">${escapeHtml(skill.command)}</p>` : ""}
          ${skill.source ? `<p class="source-path">source: ${escapeHtml(skill.source)}</p>` : ""}
        </div>
      `,
    )
    .join("");
}

function renderTagButton(tag) {
  return `
    <button
      class="pill ${state.tag === tag ? "active" : ""}"
      data-action="set-tag"
      data-value="${escapeHtml(tag)}"
    >
      ${escapeHtml(tag)}
    </button>
  `;
}

function renderApiSection(entry) {
  const endpointList = entry.api?.endpoints || [];
  return `
    ${
      endpointList.length
        ? `
          <div class="api-list">
            ${endpointList
              .map(
                (endpoint) => `
                  <div class="api-row">
                    <div class="api-head">
                      <strong>${escapeHtml(endpoint.label)}</strong>
                      <span class="api-method">${escapeHtml(endpoint.method || "GET")}</span>
                    </div>
                    <p class="code-line">${escapeHtml(endpoint.url)}</p>
                    <p class="list-copy">${escapeHtml(endpoint.description || "")}</p>
                  </div>
                `,
              )
              .join("")}
          </div>
        `
        : `<div class="empty-card"><p class="empty-copy">This node is modeled for registry lookup first and does not expose a direct runtime endpoint.</p></div>`
    }
    <h4>Fetch example</h4>
    <pre>${escapeHtml(`const data = await fetch("./api/registry.json").then((res) => res.json());
const entry = data.entries.find((item) => item.id === "${entry.id}");
console.log(entry.context);
console.log(entry.skills);
`)}</pre>
  `;
}

function getFilteredEntries() {
  const query = state.search.trim().toLowerCase();
  return state.entries.filter((entry) => {
    const matchesType = state.type === "all" || entry.type === state.type;
    const matchesTag = state.tag === "all" || entry.tags.includes(state.tag);
    const blob = [
      entry.id,
      entry.name,
      entry.summary,
      entry.context,
      entry.parent || "",
      entry.tags.join(" "),
      entry.skills.map((skill) => `${skill.name} ${skill.command || ""} ${skill.source || ""}`).join(" "),
      entry.more.map((link) => `${link.label} ${link.description || ""} ${link.href || ""}`).join(" "),
    ]
      .join(" ")
      .toLowerCase();
    const matchesQuery = !query || blob.includes(query);
    return matchesType && matchesTag && matchesQuery;
  });
}

function getSelectedEntry(filtered) {
  const existing = state.byId.get(state.selectedId);
  if (existing) {
    return existing;
  }

  if (filtered[0]) {
    return filtered[0];
  }

  return state.entries[0];
}

function getTopTags() {
  const counts = new Map();
  for (const entry of state.entries) {
    for (const tag of entry.tags) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((left, right) => right.count - left.count || left.tag.localeCompare(right.tag))
    .slice(0, 8);
}

function getPath(entry) {
  const path = [];
  let current = entry;

  while (current) {
    path.unshift(current);
    current = current.parent ? state.byId.get(current.parent) : null;
  }

  return path;
}

function getChildren(entryId) {
  const entry = state.byId.get(entryId);
  const declaredIds = entry?.sub || [];
  const declared = declaredIds
    .map((id) => state.byId.get(id))
    .filter(Boolean);
  const discovered = state.entries.filter((item) => item.parent === entryId);
  const deduped = new Map();

  for (const item of [...declared, ...discovered]) {
    deduped.set(item.id, item);
  }

  return [...deduped.values()].sort(sortEntries);
}

function entryVisible(entryId, visibleSet) {
  if (visibleSet.has(entryId)) {
    return true;
  }

  return getChildren(entryId).some((child) => entryVisible(child.id, visibleSet));
}

function buildTrail(entry) {
  return getPath(entry)
    .map((item) => item.name)
    .join(" / ");
}

function setSelected(entryId) {
  if (!entryId || !state.byId.has(entryId)) {
    return;
  }

  state.selectedId = entryId;
  const nextHash = `#${encodeURIComponent(entryId)}`;
  if (window.location.hash !== nextHash) {
    history.replaceState(null, "", nextHash);
  }
  render();
}

function readHashId() {
  return decodeURIComponent(window.location.hash.replace(/^#/, "").trim());
}

function sortEntries(left, right) {
  const typeDelta = TYPE_ORDER.indexOf(left.type) - TYPE_ORDER.indexOf(right.type);
  if (typeDelta !== 0) {
    return typeDelta;
  }
  return left.name.localeCompare(right.name);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
