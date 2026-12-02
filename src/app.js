"use strict";

const modes = {
  contest: "评选获奖",
  performance: "达标或按表现",
  contract: "按单结算",
  employment: "按岗结算",
};
const rewards = { cash: "现金", mixed: "现金及其他", variable: "金额随规则变化" };
const labels = {
  soon: "即将截止",
  open: "进行中",
  undated: "截期待公告",
  closed: "已截止",
  program: "长期激励",
  market: "找单入口",
};
const evidence = { official: "来源", crosschecked: "官方入口", public: "公开信息" };
const chinaDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });
const dayMs = 24 * 60 * 60 * 1000;

function statusOf(entry, now) {
  if (entry.kind !== "event") return entry.kind;
  if (!entry.deadline) return "undated";
  const today = chinaDate.format(now);
  const dateOnly = entry.deadline.length === 10;
  if (dateOnly ? entry.deadline < today : new Date(entry.deadline) <= now) return "closed";
  const daysLeft = (Date.parse(entry.deadline.slice(0, 10)) - Date.parse(today)) / dayMs;
  return daysLeft <= 7 ? "soon" : "open";
}

function selectEntries(entries, filters, now) {
  const terms = filters.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const ranked = entries.filter((entry) => {
    const status = statusOf(entry, now);
    if (filters.availability === "soon" && status !== "soon") return false;
    if (filters.availability === "current" && status === "closed") return false;
    if (filters.kind !== "all" && filters.kind !== entry.kind) return false;
    if (filters.platform && filters.platform !== entry.platform) return false;
    if (filters.skill && filters.skill !== entry.skill) return false;
    if (filters.mode && filters.mode !== entry.mode) return false;
    const searchable = [
      entry.title, entry.platform, entry.skill, entry.format, entry.eligibility,
      entry.action, entry.reward, rewards[entry.rewardType], modes[entry.mode], entry.note,
    ].join(" ").toLocaleLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
  const order = ["soon", "open", "undated", "program", "market", "closed"];
  return ranked.sort((left, right) => {
    const difference = order.indexOf(statusOf(left, now)) - order.indexOf(statusOf(right, now));
    return difference || (left.deadline ?? "").localeCompare(right.deadline ?? "");
  });
}

function computeStats(entries, now) {
  const totals = { event: 0, program: 0, market: 0 };
  const platforms = new Map();
  for (const entry of entries) {
    if (statusOf(entry, now) === "closed") continue;
    if (!platforms.has(entry.platform)) {
      platforms.set(entry.platform, { event: 0, program: 0, market: 0 });
    }
    totals[entry.kind]++;
    platforms.get(entry.platform)[entry.kind]++;
  }
  return { totals, platforms };
}

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  if (className) element.className = className;
  return element;
}

function sourceLink(url, label) {
  const link = node("a", label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function deadlineText(entry) {
  if (entry.deadline) {
    const value = entry.deadline.slice(0, 16).replace("T", " ");
    return `${entry.deadlineLabel} ${value}`;
  }
  return entry.kind === "event" ? "截止日期待公告" : entry.format;
}

function cardFor(entry, now) {
  const status = statusOf(entry, now);
  const card = node("article", "", "card");
  const header = node("div", "", "card-header");
  header.append(node("span", entry.platform, "platform-label"), node("span", labels[status], `status ${status}`));
  const details = node("details");
  const description = node("dl", "", "details-list");
  for (const [label, content] of [["参与条件", entry.eligibility], ["怎么参加", entry.action], ["规则说明", entry.note]]) {
    const group = node("div");
    group.append(node("dt", label), node("dd", content));
    description.append(group);
  }
  details.append(node("summary", "参与条件与做法"), description);
  const links = node("div", "", "links");
  links.append(sourceLink(entry.url, evidence[entry.evidence]));
  if (entry.secondary) links.append(sourceLink(entry.secondary, "补充说明"));
  card.append(
    header,
    node("h3", entry.title),
    node("p", entry.reward, "reward"),
    node("p", [entry.skill, modes[entry.mode], deadlineText(entry)].join(" · "), "meta"),
    details,
    links,
  );
  return card;
}

function mount() {
  const get = (id) => document.getElementById(id);
  const data = JSON.parse(get("dataset").textContent);
  const filterIds = ["query", "platform", "skill", "mode", "availability"];
  const buttons = [...document.querySelectorAll("[data-kind]")];
  let kind = "all";
  const sorted = (values) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const options = {
    platform: sorted(data.entries.map((entry) => entry.platform)).map((value) => [value, value]),
    skill: sorted(data.entries.map((entry) => entry.skill)).map((value) => [value, value]),
    mode: Object.entries(modes),
  };
  for (const [id, pairs] of Object.entries(options)) {
    for (const [value, label] of pairs) {
      const option = node("option", label);
      option.value = value;
      get(id).append(option);
    }
  }
  get("snapshot-date").textContent = data.checkedOn;
  get("snapshot-date").dateTime = data.checkedOn;

  function render() {
    const filters = { kind };
    for (const id of filterIds) filters[id] = get(id).value;
    const now = new Date();
    const { totals, platforms } = computeStats(data.entries, now);
    get("platform-count").textContent = platforms.size;
    for (const [type, count] of Object.entries(totals)) get(`${type}-count`).textContent = count;
    const rows = sorted(platforms.keys()).map((platform) => {
      const row = node("tr");
      const name = node("th", platform);
      name.scope = "row";
      row.append(name, ...Object.values(platforms.get(platform)).map((count) => node("td", String(count))));
      return row;
    });
    get("platform-rows").replaceChildren(...rows);
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.kind === kind));
    const results = selectEntries(data.entries, filters, now);
    get("result-count").textContent = `找到 ${results.length} 条`;
    const cards = results.length
      ? results.map((entry) => cardFor(entry, now))
      : [node("p", "没有符合条件的条目，可以调整筛选。", "empty")];
    get("results").replaceChildren(...cards);
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      kind = button.dataset.kind;
      render();
    });
  }
  get("filters").addEventListener("submit", (event) => event.preventDefault());
  get("query").addEventListener("input", render);
  for (const id of filterIds.slice(1)) get(id).addEventListener("change", render);
  get("clear").addEventListener("click", () => {
    get("filters").reset();
    kind = "all";
    render();
  });
  render();
}

if (typeof document !== "undefined") mount();
