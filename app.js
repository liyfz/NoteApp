const STORAGE_KEY = "ai-canvas-notes:v1";

const icons = {
  text: "Text",
  link: "Link",
  image: "Image",
  folder: "Folder",
  ai_result: "AI Result",
};

const state = {
  nodes: [],
  aiConfigs: [],
  selectedIds: new Set(),
  focusedId: null,
  tool: "select",
  mode: "relevance",
  viewport: { x: -880, y: -520, scale: 1 },
  drag: null,
};

const els = {
  workspace: document.querySelector(".workspace"),
  viewport: document.getElementById("canvasViewport"),
  world: document.getElementById("canvasWorld"),
  selectionBox: document.getElementById("selectionBox"),
  inspector: document.getElementById("inspector"),
  zoomLabel: document.getElementById("zoomLabel"),
  selectionLabel: document.getElementById("selectionLabel"),
  imageInput: document.getElementById("imageInput"),
  aiSelector: document.getElementById("aiSelector"),
  aiDialog: document.getElementById("aiDialog"),
  aiForm: document.getElementById("aiForm"),
  timePanel: document.getElementById("timePanel"),
};

function uid(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function formatDate(iso) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      state.nodes = parsed.nodes || [];
      state.aiConfigs = parsed.aiConfigs || [];
      state.viewport = parsed.viewport || state.viewport;
    } catch {
      seedDemo();
    }
  } else {
    seedDemo();
  }

  if (!state.aiConfigs.length) {
    state.aiConfigs.push({
      id: "local-draft-ai",
      name: "Local Draft AI",
      provider: "local",
      apiUrl: "",
      apiKey: "",
      model: "prototype-summarizer",
      systemPrompt: "你是一个研究型 AI，会基于用户选择的资料输出结构化洞察。",
      createdAt: nowIso(),
    });
  }
}

function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      nodes: state.nodes,
      aiConfigs: state.aiConfigs,
      viewport: state.viewport,
    }),
  );
}

function seedDemo() {
  const day = nowIso();
  state.nodes = [
    {
      id: uid("text"),
      type: "text",
      title: "产品愿景",
      content:
        "摆脱 chat 模式的束缚，让用户通过画布、材料关系和任务 folder 来指挥 AI 处理资料。",
      position: { x: 1120, y: 720 },
      size: { width: 260, height: 190 },
      createdAt: day,
      updatedAt: day,
    },
    {
      id: uid("link"),
      type: "link",
      title: "竞品研究",
      url: "https://example.com/research",
      note: "收集 AI whiteboard、Notion AI、Miro AI 的交互方式，关注上下文选择。",
      position: { x: 1440, y: 760 },
      size: { width: 270, height: 205 },
      createdAt: day,
      updatedAt: day,
    },
    {
      id: uid("text"),
      type: "text",
      title: "MVP 判断",
      content:
        "第一版只验证一个闭环：资料放入画布，框选生成 Folder，AI 阅读后把结果放回画布。",
      position: { x: 1250, y: 1010 },
      size: { width: 290, height: 190 },
      createdAt: day,
      updatedAt: day,
    },
  ];
  state.aiConfigs = [];
}

function canvasPointFromEvent(event) {
  const rect = els.viewport.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left - state.viewport.x) / state.viewport.scale,
    y: (event.clientY - rect.top - state.viewport.y) / state.viewport.scale,
  };
}

function screenPointFromWorld(point) {
  const rect = els.viewport.getBoundingClientRect();
  return {
    x: rect.left + state.viewport.x + point.x * state.viewport.scale,
    y: rect.top + state.viewport.y + point.y * state.viewport.scale,
  };
}

function getNode(id) {
  return state.nodes.find((node) => node.id === id);
}

function nodeLabel(node) {
  if (!node) return "";
  if (node.title) return node.title;
  if (node.type === "link") return node.url || "Untitled link";
  if (node.type === "image") return node.caption || "Untitled image";
  if (node.type === "ai_result") return "AI Result";
  return "Untitled";
}

function applyViewport() {
  els.world.style.transform = `translate(${state.viewport.x}px, ${state.viewport.y}px) scale(${state.viewport.scale})`;
  els.zoomLabel.textContent = `${Math.round(state.viewport.scale * 100)}%`;
}

function render() {
  els.world.innerHTML = "";
  state.nodes.forEach((node) => {
    els.world.appendChild(renderNode(node));
  });
  updateSelectionUi();
  renderInspector();
  renderTimeline();
  renderAiSelector();
  applyViewport();
  saveState();
}

function renderNode(node) {
  const el = document.createElement("article");
  el.className = "node";
  el.dataset.id = node.id;
  el.dataset.type = node.type;
  el.style.left = `${node.position.x}px`;
  el.style.top = `${node.position.y}px`;
  el.style.setProperty("--node-w", `${node.size?.width || 260}px`);
  el.style.setProperty("--node-h", `${node.size?.height || 180}px`);

  if (state.selectedIds.has(node.id)) el.classList.add("is-selected");
  if (state.focusedId === node.id) el.classList.add("is-focused");

  el.innerHTML = `
    <header class="node-head">
      <div class="node-type">
        <span class="node-chip"></span>
        <span>${icons[node.type]}</span>
      </div>
      <button class="node-delete" data-node-action="delete" title="删除">×</button>
    </header>
    <div class="node-body">${nodeBodyHtml(node)}</div>
  `;

  bindNodeEvents(el, node);
  return el;
}

function nodeBodyHtml(node) {
  if (node.type === "text") {
    return `
      <input class="node-title" value="${escapeHtml(node.title || "")}" data-field="title" />
      <textarea class="node-text" data-field="content">${escapeHtml(node.content || "")}</textarea>
    `;
  }
  if (node.type === "link") {
    return `
      <input class="node-title" value="${escapeHtml(node.title || "")}" data-field="title" />
      <input class="node-url" value="${escapeHtml(node.url || "")}" data-field="url" />
      <textarea class="node-note" data-field="note">${escapeHtml(node.note || "")}</textarea>
    `;
  }
  if (node.type === "image") {
    const source = node.fileUrl || "";
    return `
      ${source ? `<img class="node-image" src="${escapeHtml(source)}" alt="${escapeHtml(node.caption || "Canvas image")}" />` : ""}
      <input class="node-title" value="${escapeHtml(node.title || "")}" data-field="title" />
      <textarea class="node-note" data-field="caption">${escapeHtml(node.caption || "")}</textarea>
    `;
  }
  if (node.type === "folder") {
    return `
      <input class="node-title" value="${escapeHtml(node.title || "")}" data-field="title" />
      <div class="folder-count">${node.nodeIds?.length || 0} materials</div>
    `;
  }
  return `
    <input class="node-title" value="${escapeHtml(node.title || "AI Result")}" data-field="title" />
    <div class="result-content">${escapeHtml(node.content || "")}</div>
  `;
}

function bindNodeEvents(el, node) {
  el.addEventListener("pointerdown", (event) => {
    if (event.target.matches("input, textarea, button, img")) return;
    event.stopPropagation();
    focusNode(node.id, event.shiftKey);
    const start = canvasPointFromEvent(event);
    const selectedStart = [...state.selectedIds].map((id) => {
      const selectedNode = getNode(id);
      return {
        id,
        x: selectedNode.position.x,
        y: selectedNode.position.y,
      };
    });
    state.drag = {
      type: "node",
      pointerId: event.pointerId,
      start,
      selectedStart,
    };
    el.setPointerCapture(event.pointerId);
  });

  el.addEventListener("pointermove", (event) => {
    if (!state.drag || state.drag.type !== "node") return;
    const point = canvasPointFromEvent(event);
    const dx = point.x - state.drag.start.x;
    const dy = point.y - state.drag.start.y;
    state.drag.selectedStart.forEach((item) => {
      const selectedNode = getNode(item.id);
      if (!selectedNode) return;
      selectedNode.position.x = Math.round(item.x + dx);
      selectedNode.position.y = Math.round(item.y + dy);
    });
    lightweightRenderPositions();
  });

  el.addEventListener("pointerup", () => {
    if (state.drag?.type === "node") {
      state.drag = null;
      saveState();
      renderTimeline();
      renderInspector();
    }
  });

  el.querySelectorAll("[data-field]").forEach((field) => {
    field.addEventListener("input", (event) => {
      node[event.target.dataset.field] = event.target.value;
      node.updatedAt = nowIso();
      renderInspector();
      renderTimeline();
      saveState();
    });
    field.addEventListener("pointerdown", (event) => event.stopPropagation());
  });

  el.querySelector("[data-node-action='delete']").addEventListener("click", (event) => {
    event.stopPropagation();
    deleteNode(node.id);
  });
}

function lightweightRenderPositions() {
  state.nodes.forEach((node) => {
    const el = els.world.querySelector(`[data-id="${node.id}"]`);
    if (!el) return;
    el.style.left = `${node.position.x}px`;
    el.style.top = `${node.position.y}px`;
  });
}

function updateSelectionUi() {
  const count = state.selectedIds.size;
  els.selectionLabel.textContent = `${count} selected`;
  document.querySelector("[data-action='create-folder']").disabled = count < 1;
  document.querySelectorAll(".tool-button[data-tool]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.tool === state.tool);
  });
  document.querySelectorAll(".mode-button").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.mode === state.mode);
  });
  els.workspace.classList.toggle("time-mode", state.mode === "time");
  els.viewport.classList.toggle("frame-tool", state.tool === "frame");
}

function renderInspector() {
  const focused = getNode(state.focusedId) || getNode([...state.selectedIds][0]);
  if (!focused) {
    els.inspector.innerHTML = `
      <div class="inspector-empty">
        <div class="empty-title">选择一个节点</div>
        <div class="empty-copy">查看属性、资料和 AI 任务。</div>
      </div>
    `;
    return;
  }

  if (focused.type === "folder") {
    els.inspector.innerHTML = renderFolderInspector(focused);
    bindFolderInspector(focused);
    return;
  }

  els.inspector.innerHTML = `
    <section class="panel-section">
      <div class="panel-kicker">${icons[focused.type]}</div>
      <div class="panel-title">${escapeHtml(nodeLabel(focused))}</div>
      <div class="metadata-list">
        <div>Created: ${formatDate(focused.createdAt)}</div>
        <div>Position: ${Math.round(focused.position.x)}, ${Math.round(focused.position.y)}</div>
      </div>
    </section>
    <section class="panel-section">
      <button class="primary-button" data-action="folder-from-current">Create Folder</button>
    </section>
  `;
  els.inspector
    .querySelector("[data-action='folder-from-current']")
    .addEventListener("click", () => createFolderFromSelection());
}

function renderFolderInspector(folder) {
  const materials = (folder.nodeIds || []).map(getNode).filter(Boolean);
  return `
    <section class="panel-section">
      <div class="panel-kicker">Task Folder</div>
      <div class="panel-title">${escapeHtml(folder.title || "Untitled Folder")}</div>
      <div class="metadata-list">
        <div>Materials: ${materials.length}</div>
        <div>Created: ${formatDate(folder.createdAt)}</div>
      </div>
    </section>
    <section class="panel-section">
      <div class="panel-kicker">Materials</div>
      <div class="folder-materials">
        ${
          materials
            .map(
              (node) => `
                <button class="material-row" data-material-id="${node.id}">
                  <div class="material-type">${icons[node.type]}</div>
                  <div class="material-title">${escapeHtml(nodeLabel(node))}</div>
                </button>
              `,
            )
            .join("") || "<div class='status-message'>No materials</div>"
        }
      </div>
    </section>
    <section class="panel-section">
      <div class="panel-kicker">AI Task</div>
      <textarea class="prompt-box" id="folderPrompt">总结这些资料的核心观点，并提出三个可以继续探索的创作方向。</textarea>
      <div class="panel-actions">
        <button class="primary-button" data-action="run-ai">Run AI</button>
        <button class="plain-button" data-action="add-selection-to-folder">Add Selected</button>
      </div>
      <div class="status-message" id="aiStatus"></div>
    </section>
  `;
}

function bindFolderInspector(folder) {
  els.inspector.querySelectorAll("[data-material-id]").forEach((button) => {
    button.addEventListener("click", () => {
      focusNode(button.dataset.materialId);
      render();
    });
  });

  els.inspector.querySelector("[data-action='run-ai']").addEventListener("click", async () => {
    const prompt = document.getElementById("folderPrompt").value.trim();
    const status = document.getElementById("aiStatus");
    status.textContent = "Running...";
    try {
      const result = await runAiForFolder(folder, prompt);
      createAiResultNode(folder, result, prompt);
      status.textContent = "Done";
    } catch (error) {
      status.textContent = error.message || "AI request failed";
    }
  });

  els.inspector
    .querySelector("[data-action='add-selection-to-folder']")
    .addEventListener("click", () => {
      const additions = [...state.selectedIds].filter((id) => id !== folder.id);
      folder.nodeIds = [...new Set([...(folder.nodeIds || []), ...additions])];
      folder.updatedAt = nowIso();
      render();
    });
}

function renderTimeline() {
  const groups = state.nodes.reduce((acc, node) => {
    const date = formatDate(node.createdAt);
    acc[date] ||= [];
    acc[date].push(node);
    return acc;
  }, {});

  const dates = Object.keys(groups).sort((a, b) => b.localeCompare(a));
  els.timePanel.innerHTML =
    dates
      .map(
        (date) => `
          <div class="timeline-day">
            <div class="timeline-date">${date}</div>
            ${groups[date]
              .map(
                (node) => `
                  <button class="timeline-item" data-timeline-id="${node.id}">
                    <span class="timeline-dot"></span>
                    <span>${escapeHtml(nodeLabel(node))}</span>
                  </button>
                `,
              )
              .join("")}
          </div>
        `,
      )
      .join("") || "<div class='status-message'>No materials</div>";

  els.timePanel.querySelectorAll("[data-timeline-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const node = getNode(button.dataset.timelineId);
      if (!node) return;
      centerOnNode(node);
      focusNode(node.id);
      render();
    });
  });
}

function renderAiSelector() {
  const current = els.aiSelector.value;
  els.aiSelector.innerHTML = state.aiConfigs
    .map((ai) => `<option value="${ai.id}">${escapeHtml(ai.name)}</option>`)
    .join("");
  if (state.aiConfigs.some((ai) => ai.id === current)) {
    els.aiSelector.value = current;
  }
}

function focusNode(id, additive = false) {
  if (!additive) state.selectedIds.clear();
  if (additive && state.selectedIds.has(id)) {
    state.selectedIds.delete(id);
  } else {
    state.selectedIds.add(id);
    state.focusedId = id;
  }
  updateSelectionUi();
}

function deleteNode(id) {
  state.nodes = state.nodes.filter((node) => node.id !== id);
  state.nodes.forEach((node) => {
    if (node.type === "folder") {
      node.nodeIds = (node.nodeIds || []).filter((nodeId) => nodeId !== id);
    }
  });
  state.selectedIds.delete(id);
  if (state.focusedId === id) state.focusedId = null;
  render();
}

function addNode(type, data = {}) {
  const viewportRect = els.viewport.getBoundingClientRect();
  const center = {
    x: (viewportRect.width / 2 - state.viewport.x) / state.viewport.scale,
    y: (viewportRect.height / 2 - state.viewport.y) / state.viewport.scale,
  };
  const createdAt = nowIso();
  const base = {
    id: uid(type),
    type,
    title: "",
    position: {
      x: Math.round(center.x - 130 + Math.random() * 28),
      y: Math.round(center.y - 85 + Math.random() * 28),
    },
    size: { width: 270, height: 190 },
    createdAt,
    updatedAt: createdAt,
    ...data,
  };
  state.nodes.push(base);
  state.selectedIds.clear();
  state.selectedIds.add(base.id);
  state.focusedId = base.id;
  render();
  return base;
}

function createFolderFromSelection() {
  const selected = [...state.selectedIds]
    .map(getNode)
    .filter((node) => node && node.type !== "folder" && node.type !== "ai_result");
  if (!selected.length) return;

  const bounds = getBounds(selected);
  const folder = {
    id: uid("folder"),
    type: "folder",
    title: `Task Folder ${state.nodes.filter((node) => node.type === "folder").length + 1}`,
    nodeIds: selected.map((node) => node.id),
    position: { x: Math.round(bounds.x + bounds.width + 36), y: Math.round(bounds.y) },
    size: { width: 250, height: 150 },
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  state.nodes.push(folder);
  state.selectedIds.clear();
  state.selectedIds.add(folder.id);
  state.focusedId = folder.id;
  render();
}

function getBounds(nodes) {
  const left = Math.min(...nodes.map((node) => node.position.x));
  const top = Math.min(...nodes.map((node) => node.position.y));
  const right = Math.max(...nodes.map((node) => node.position.x + (node.size?.width || 260)));
  const bottom = Math.max(...nodes.map((node) => node.position.y + (node.size?.height || 180)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function centerOnNode(node) {
  const rect = els.viewport.getBoundingClientRect();
  state.viewport.x = rect.width / 2 - (node.position.x + (node.size?.width || 260) / 2) * state.viewport.scale;
  state.viewport.y = rect.height / 2 - (node.position.y + (node.size?.height || 180) / 2) * state.viewport.scale;
}

function contextForNode(node) {
  if (node.type === "text") {
    return `【Text】${node.title || "Untitled"}\n${node.content || ""}`;
  }
  if (node.type === "link") {
    return `【Link】${node.title || "Untitled"}\nURL: ${node.url || ""}\nNote: ${node.note || ""}`;
  }
  if (node.type === "image") {
    return `【Image】${node.title || "Untitled"}\nCaption: ${node.caption || ""}`;
  }
  if (node.type === "ai_result") {
    return `【AI Result】${node.title || "AI Result"}\n${node.content || ""}`;
  }
  return `【${node.type}】${nodeLabel(node)}`;
}

function buildFolderContext(folder) {
  return (folder.nodeIds || [])
    .map(getNode)
    .filter(Boolean)
    .map(contextForNode)
    .join("\n\n---\n\n");
}

async function runAiForFolder(folder, prompt) {
  const ai = state.aiConfigs.find((item) => item.id === els.aiSelector.value) || state.aiConfigs[0];
  const context = buildFolderContext(folder);
  if (!context.trim()) throw new Error("Folder is empty");

  if (!ai || ai.provider === "local" || !ai.apiUrl || !ai.apiKey) {
    return localAiResponse(folder, context, prompt);
  }

  const response = await fetch(ai.apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ai.apiKey}`,
    },
    body: JSON.stringify({
      model: ai.model,
      messages: [
        {
          role: "system",
          content:
            ai.systemPrompt ||
            "你是一个研究型 AI，会基于用户选择的资料输出结构化洞察。",
        },
        {
          role: "user",
          content: `资料如下：\n\n${context}\n\n任务：${prompt}`,
        },
      ],
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    throw new Error(`AI request failed: ${response.status}`);
  }
  const data = await response.json();
  return data.choices?.[0]?.message?.content || "No content returned";
}

function localAiResponse(folder, context, prompt) {
  const materials = (folder.nodeIds || []).map(getNode).filter(Boolean);
  const titles = materials.map(nodeLabel).slice(0, 6);
  const keywords = extractKeywords(context).slice(0, 8);
  return [
    `基于「${folder.title}」的原型回答`,
    "",
    `任务：${prompt || "整理资料"}`,
    "",
    "核心材料：",
    ...titles.map((title) => `- ${title}`),
    "",
    "初步洞察：",
    `- 这些资料集中在 ${keywords.join("、") || "产品目标、资料整理、AI 输出"} 等主题上。`,
    "- 最有价值的交互闭环是先选择资料，再让 AI 处理一个明确的 Task Folder。",
    "- AI 的结果应该继续回到画布中，成为后续创作可以再次选择的材料。",
    "",
    "下一步：",
    "- 给 Folder 增加摘要缓存。",
    "- 给链接和图片加入自动解析。",
    "- 让不同 AI 配置拥有独立 skills/tools。",
  ].join("\n");
}

function extractKeywords(text) {
  const normalized = text
    .replace(/[^\p{Script=Han}a-zA-Z0-9\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !["https", "com", "www"].includes(word.toLowerCase()));
  const counts = normalized.reduce((acc, word) => {
    acc[word] = (acc[word] || 0) + 1;
    return acc;
  }, {});
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word);
}

function createAiResultNode(folder, content, prompt) {
  const result = {
    id: uid("result"),
    type: "ai_result",
    title: `Result from ${folder.title}`,
    content,
    sourceFolderId: folder.id,
    aiId: els.aiSelector.value,
    prompt,
    position: {
      x: folder.position.x + (folder.size?.width || 250) + 36,
      y: folder.position.y,
    },
    size: { width: 320, height: 260 },
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  state.nodes.push(result);
  state.selectedIds.clear();
  state.selectedIds.add(result.id);
  state.focusedId = result.id;
  render();
}

function setTool(tool) {
  state.tool = tool;
  updateSelectionUi();
}

function bindGlobalEvents() {
  document.querySelectorAll("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => setTool(button.dataset.tool));
  });

  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      state.mode = button.dataset.mode;
      render();
    });
  });

  document.querySelector("[data-action='add-text']").addEventListener("click", () => {
    addNode("text", {
      title: "New Note",
      content: "输入一段材料、想法或观察。",
    });
  });

  document.querySelector("[data-action='add-link']").addEventListener("click", () => {
    addNode("link", {
      title: "New Link",
      url: "https://",
      note: "添加这条链接和当前任务的关系。",
      size: { width: 280, height: 210 },
    });
  });

  document.querySelector("[data-action='add-image']").addEventListener("click", () => {
    els.imageInput.click();
  });

  document.querySelector("[data-action='create-folder']").addEventListener("click", createFolderFromSelection);

  document.querySelector("[data-action='open-ai-settings']").addEventListener("click", () => {
    els.aiDialog.showModal();
  });

  document.querySelector("[data-action='close-ai-dialog']").addEventListener("click", () => {
    els.aiDialog.close();
  });

  els.aiForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = document.getElementById("aiName").value.trim();
    if (!name) return;
    state.aiConfigs.push({
      id: uid("ai"),
      name,
      provider: "openai-compatible",
      apiUrl: document.getElementById("aiUrl").value.trim(),
      apiKey: document.getElementById("aiKey").value.trim(),
      model: document.getElementById("aiModel").value.trim(),
      systemPrompt: document.getElementById("aiSystem").value.trim(),
      createdAt: nowIso(),
    });
    els.aiForm.reset();
    els.aiDialog.close();
    render();
  });

  els.imageInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      addNode("image", {
        title: file.name,
        fileUrl: reader.result,
        caption: "添加这张图片的关键信息。",
        size: { width: 280, height: 260 },
      });
      els.imageInput.value = "";
    };
    reader.readAsDataURL(file);
  });

  els.viewport.addEventListener("wheel", (event) => {
    event.preventDefault();
    const rect = els.viewport.getBoundingClientRect();
    const before = {
      x: (event.clientX - rect.left - state.viewport.x) / state.viewport.scale,
      y: (event.clientY - rect.top - state.viewport.y) / state.viewport.scale,
    };
    const nextScale = Math.min(2.2, Math.max(0.35, state.viewport.scale * (event.deltaY > 0 ? 0.92 : 1.08)));
    state.viewport.scale = nextScale;
    state.viewport.x = event.clientX - rect.left - before.x * nextScale;
    state.viewport.y = event.clientY - rect.top - before.y * nextScale;
    applyViewport();
    saveState();
  });

  els.viewport.addEventListener("pointerdown", (event) => {
    if (event.target !== els.viewport && event.target !== els.world) return;
    if (state.tool === "frame") {
      beginSelection(event);
      return;
    }
    els.viewport.classList.add("is-dragging");
    state.drag = {
      type: "pan",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      viewport: { ...state.viewport },
    };
    els.viewport.setPointerCapture(event.pointerId);
    state.selectedIds.clear();
    state.focusedId = null;
    updateSelectionUi();
    renderInspector();
  });

  els.viewport.addEventListener("pointermove", (event) => {
    if (!state.drag) return;
    if (state.drag.type === "pan") {
      state.viewport.x = state.drag.viewport.x + event.clientX - state.drag.startX;
      state.viewport.y = state.drag.viewport.y + event.clientY - state.drag.startY;
      applyViewport();
      return;
    }
    if (state.drag.type === "select") {
      updateSelectionBox(event);
    }
  });

  els.viewport.addEventListener("pointerup", () => {
    if (state.drag?.type === "select") finishSelection();
    if (state.drag?.type === "pan") saveState();
    els.viewport.classList.remove("is-dragging");
    state.drag = null;
  });
}

function beginSelection(event) {
  const rect = els.viewport.getBoundingClientRect();
  state.drag = {
    type: "select",
    pointerId: event.pointerId,
    startClient: { x: event.clientX - rect.left, y: event.clientY - rect.top },
    currentClient: { x: event.clientX - rect.left, y: event.clientY - rect.top },
  };
  els.selectionBox.hidden = false;
  els.viewport.setPointerCapture(event.pointerId);
  updateSelectionBox(event);
}

function updateSelectionBox(event) {
  const rect = els.viewport.getBoundingClientRect();
  state.drag.currentClient = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  const box = clientBoxFromDrag();
  Object.assign(els.selectionBox.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
}

function clientBoxFromDrag() {
  const x1 = Math.min(state.drag.startClient.x, state.drag.currentClient.x);
  const y1 = Math.min(state.drag.startClient.y, state.drag.currentClient.y);
  const x2 = Math.max(state.drag.startClient.x, state.drag.currentClient.x);
  const y2 = Math.max(state.drag.startClient.y, state.drag.currentClient.y);
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

function finishSelection() {
  const box = clientBoxFromDrag();
  const worldBox = {
    x: (box.x - state.viewport.x) / state.viewport.scale,
    y: (box.y - state.viewport.y) / state.viewport.scale,
    width: box.width / state.viewport.scale,
    height: box.height / state.viewport.scale,
  };

  state.selectedIds.clear();
  state.nodes.forEach((node) => {
    const nodeRect = {
      x: node.position.x,
      y: node.position.y,
      width: node.size?.width || 260,
      height: node.size?.height || 180,
    };
    if (rectsIntersect(worldBox, nodeRect)) {
      state.selectedIds.add(node.id);
      state.focusedId = node.id;
    }
  });
  els.selectionBox.hidden = true;
  render();
}

function rectsIntersect(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function bootstrap() {
  loadState();
  bindGlobalEvents();
  render();
}

bootstrap();
