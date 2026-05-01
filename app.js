const agentData = {
  fault: {
    label: "Fault Recognition Agent",
    title: "故障识别 Agent",
    text: "从文本、语音和图片中抽取部件、故障现象、严重程度和环境条件，形成后续检索与判断的结构化输入。",
    list: [
      "部件定位：APU、液压管路、航电舱、起落架等",
      "异常识别：裂纹、渗漏、磨损、过热、松脱",
      "上下文抽取：航班时限、天气、停场窗口、人员资质",
    ],
  },
  rule: {
    label: "Rule Retrieval Agent",
    title: "规则检索 Agent",
    text: "把故障上下文映射到维修手册、工卡、MEL/CDL、历史案例与内部规章，给出可追溯的依据。",
    list: ["向量召回相关手册段落", "按机型、章节、限制条件过滤", "输出引用来源与适用边界"],
  },
  resource: {
    label: "Resource Evaluation Agent",
    title: "资源评估 Agent",
    text: "根据人员资质、工具、航材、停场窗口和工位状态判断任务是否可执行，并提示资源缺口。",
    list: ["匹配 B1/B2/结构等人员资质", "检查工具包、耗材、备件可用性", "估算工时与推出窗口冲突"],
  },
  risk: {
    label: "Risk Assessment Agent",
    title: "风险判断 Agent",
    text: "结合故障等级、规章约束、运行影响和历史案例，形成风险等级与是否需要升级审批的判断。",
    list: ["识别放行限制和超限风险", "生成风险矩阵和处置优先级", "标记需要人工复核的关键结论"],
  },
  task: {
    label: "Task Generation Agent",
    title: "任务生成 Agent",
    text: "把识别、检索、资源和风险结果压缩成现场可执行任务表，支持复核、分派和后续记录。",
    list: ["生成任务、人员、工具、耗时、风险列", "按优先级排序现场动作", "保留引用依据和复核节点"],
  },
};

const scenarioData = {
  apu: {
    name: "APU 舱油渗漏",
    input:
      "图片识别到 APU 舱右侧管路接头附近存在油迹；语音描述为“短停检查发现轻微渗漏，下一航段 2 小时后推出”。",
    summary: "建议优先完成泄漏源确认，并评估是否触发放行限制。",
    tags: ["AMM 49-11", "工卡 A-Check", "案例库 #2048"],
    rows: [
      ["确认渗漏源位置", "高", "B1 工程师", "照明镜 / 清洁布", "20min", "漏判可能导致重复故障"],
      ["执行清洁后复检", "高", "B1 工程师", "扭矩扳手 / 标记笔", "30min", "存在放行限制风险"],
      ["检索相同机型案例", "中", "MCC 支持", "案例库 / AMM", "15min", "需确认适用性"],
      ["生成放行复核记录", "中", "放行人员", "电子工卡", "10min", "记录不完整影响追溯"],
    ],
  },
  hydraulic: {
    name: "液压管路磨损",
    input:
      "巡检图片显示主起落架附近液压软管外层有摩擦痕迹，现场描述为“未见明显渗漏，但保护层磨损可见”。",
    summary: "建议先隔离磨损区域并判断是否达到更换标准。",
    tags: ["AMM 29-00", "SRM 限制", "案例库 #1186"],
    rows: [
      ["测量磨损长度与深度", "高", "B1 工程师", "卡尺 / 检查镜", "25min", "超限后继续运行风险"],
      ["检查固定夹与邻近结构", "高", "结构工程师", "照明工具 / 内窥镜", "30min", "磨损源未消除会复发"],
      ["核对更换标准", "中", "技术支援", "AMM / SRM", "20min", "规则章节需人工复核"],
      ["安排备件与停场窗口", "中", "生产控制", "航材系统", "15min", "备件缺口影响排故"],
    ],
  },
  sensor: {
    name: "传感器告警漂移",
    input:
      "传感器数据在过去 6 小时出现间歇性偏移，机组报告一次短暂告警，地面复现不稳定。",
    summary: "建议同步排查传感器、线路与历史趋势，避免把偶发漂移误判为单点故障。",
    tags: ["FIM 31-xx", "趋势数据", "案例库 #3321"],
    rows: [
      ["拉取近 30 天趋势数据", "高", "B2 工程师", "诊断终端", "20min", "趋势不足会误判"],
      ["执行线路连续性检查", "高", "B2 工程师", "万用表 / 测试线", "35min", "间歇故障难复现"],
      ["比对同批次传感器案例", "中", "可靠性工程师", "案例库 / 质量记录", "25min", "批次风险需升级"],
      ["生成复测与监控任务", "低", "生产控制", "电子工卡", "10min", "后续监控缺失"],
    ],
  },
};

const header = document.querySelector(".site-header");
const agentTabs = document.querySelectorAll(".agent-tab");
const scenarioButtons = document.querySelectorAll(".scenario-button");
const decisionRows = document.getElementById("decisionRows");
const scenarioStatus = document.getElementById("scenarioStatus");
const scenarioInput = document.getElementById("scenarioInput");
const decisionSummary = document.getElementById("decisionSummary");
const ragStrip = document.querySelector(".rag-strip");
const downloadButton = document.getElementById("downloadCsv");

let activeScenario = "apu";

function setHeaderState() {
  header.dataset.elevated = window.scrollY > 80 ? "true" : "false";
}

function setAgent(key) {
  const item = agentData[key];
  document.getElementById("agentLabel").textContent = item.label;
  document.getElementById("agentTitle").textContent = item.title;
  document.getElementById("agentText").textContent = item.text;
  document.getElementById("agentList").innerHTML = item.list.map((line) => `<li>${line}</li>`).join("");

  agentTabs.forEach((tab) => {
    const selected = tab.dataset.agent === key;
    tab.classList.toggle("is-active", selected);
    tab.setAttribute("aria-selected", selected ? "true" : "false");
  });
}

function priorityClass(priority) {
  if (priority === "高") return "high";
  if (priority === "中") return "medium";
  return "low";
}

function setScenario(key) {
  activeScenario = key;
  const item = scenarioData[key];
  scenarioStatus.textContent = `已选择：${item.name}`;
  scenarioInput.textContent = item.input;
  decisionSummary.textContent = item.summary;
  ragStrip.innerHTML = item.tags.map((tag) => `<span>${tag}</span>`).join("");
  decisionRows.innerHTML = item.rows
    .map(
      (row) => `
        <tr>
          <td>${row[0]}</td>
          <td><span class="priority ${priorityClass(row[1])}">${row[1]}</span></td>
          <td>${row[2]}</td>
          <td>${row[3]}</td>
          <td>${row[4]}</td>
          <td>${row[5]}</td>
        </tr>
      `,
    )
    .join("");

  scenarioButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.scenario === key);
  });
}

function downloadCsv() {
  const item = scenarioData[activeScenario];
  const headerRow = ["任务", "优先级", "人员", "工具", "耗时", "风险"];
  const rows = [headerRow, ...item.rows];
  const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `AeroMate-${item.name}-任务表.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

agentTabs.forEach((tab) => {
  tab.addEventListener("click", () => setAgent(tab.dataset.agent));
});

scenarioButtons.forEach((button) => {
  button.addEventListener("click", () => setScenario(button.dataset.scenario));
});

downloadButton.addEventListener("click", downloadCsv);
window.addEventListener("scroll", setHeaderState, { passive: true });

setHeaderState();
setScenario(activeScenario);

const canvas = document.getElementById("heroCanvas");
const ctx = canvas.getContext("2d");
let width = 0;
let height = 0;
let pixelRatio = 1;
let tick = 0;

function resizeCanvas() {
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = Math.floor(width * pixelRatio);
  canvas.height = Math.floor(height * pixelRatio);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function drawPanel(x, y, w, h, label, color) {
  ctx.save();
  ctx.fillStyle = "rgba(9, 24, 20, 0.72)";
  ctx.strokeStyle = "rgba(244, 247, 241, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = "700 12px Inter, sans-serif";
  ctx.fillText(label, x + 16, y + 24);

  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i === 1 ? "rgba(240, 162, 45, 0.82)" : "rgba(244, 247, 241, 0.2)";
    ctx.fillRect(x + 16, y + 48 + i * 18, w - 32 - i * 24, 5);
  }
  ctx.restore();
}

function drawHero() {
  tick += 0.006;
  ctx.clearRect(0, 0, width, height);

  const bayX = width * 0.56;
  const bayY = height * 0.22;
  const bayW = width * 0.36;
  const bayH = height * 0.52;

  ctx.fillStyle = "#10231f";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(244, 247, 241, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x - width * 0.2, height);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(bayX, bayY);
  ctx.fillStyle = "rgba(244, 247, 241, 0.08)";
  ctx.strokeStyle = "rgba(244, 247, 241, 0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(0, 0, bayW, bayH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "rgba(244, 247, 241, 0.16)";
  ctx.fillRect(bayW * 0.08, bayH * 0.18, bayW * 0.84, 16);
  ctx.fillRect(bayW * 0.08, bayH * 0.32, bayW * 0.58, 14);
  ctx.fillRect(bayW * 0.16, bayH * 0.48, bayW * 0.7, 12);
  ctx.fillStyle = "rgba(11, 139, 120, 0.34)";
  ctx.fillRect(bayW * 0.2, bayH * 0.58, bayW * 0.52, 42);

  const scanY = ((Math.sin(tick * 4) + 1) / 2) * bayH;
  ctx.strokeStyle = "rgba(240, 162, 45, 0.9)";
  ctx.lineWidth = 2;
  ctx.strokeRect(bayW * 0.18, bayH * 0.52, bayW * 0.58, bayH * 0.22);
  ctx.fillStyle = "rgba(240, 162, 45, 0.16)";
  ctx.fillRect(bayW * 0.18, scanY, bayW * 0.58, 6);

  ctx.fillStyle = "#f0a22d";
  ctx.font = "800 13px Inter, sans-serif";
  ctx.fillText("LEAKAGE CANDIDATE", bayW * 0.2, bayH * 0.49);
  ctx.restore();

  const terminalX = width * 0.66;
  const terminalY = height * 0.58;
  drawPanel(terminalX, terminalY, Math.min(360, width * 0.28), 148, "AeroMate Decision", "#f0a22d");
  drawPanel(width * 0.72, height * 0.16, Math.min(260, width * 0.22), 126, "RAG Sources", "#6dd8c6");

  ctx.save();
  ctx.strokeStyle = "rgba(240, 162, 45, 0.55)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(width * 0.64, height * 0.53);
  ctx.bezierCurveTo(width * 0.58, height * 0.7, width * 0.74, height * 0.72, terminalX, terminalY + 35);
  ctx.stroke();
  ctx.restore();

  requestAnimationFrame(drawHero);
}

if ("roundRect" in CanvasRenderingContext2D.prototype) {
  resizeCanvas();
  drawHero();
} else {
  canvas.style.display = "none";
}

window.addEventListener("resize", resizeCanvas);
