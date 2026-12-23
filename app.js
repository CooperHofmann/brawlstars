const DRAFT_ORDER = ["A", "B", "B", "A", "A", "B"];
const MAX_BANS = 6;
const RECOMMENDATION_COUNT = 3;

const elements = {
  mode: document.querySelector("#mode-select"),
  map: document.querySelector("#map-select"),
  mapDescription: document.querySelector("#map-description"),
  reset: document.querySelector("#reset-button"),
  undo: document.querySelector("#undo-button"),
  turn: document.querySelector("#turn-indicator"),
  banCount: document.querySelector("#ban-count"),
  brawlerCount: document.querySelector("#brawler-count"),
  bans: document.querySelector("#ban-slots"),
  picks: document.querySelector("#pick-slots"),
  help: document.querySelector("#draft-help"),
  recommendations: document.querySelector("#recommendation-list"),
  scoreKey: document.querySelector("#score-key"),
  pool: document.querySelector("#brawler-grid"),
  search: document.querySelector("#search-input"),
  empty: document.querySelector("#empty-state")
};

let brawlers;
let maps;
let matchupMatrix;
let draft = { bans: [], picks: [] };

async function loadData() {
  const [brawlerData, mapData] = await Promise.all([
    fetch("./data/brawlers.json").then((response) => {
      if (!response.ok) throw new Error("Could not load brawler data.");
      return response.json();
    }),
    fetch("./data/maps.json").then((response) => {
      if (!response.ok) throw new Error("Could not load map data.");
      return response.json();
    })
  ]);
  brawlers = brawlerData.brawlers;
  matchupMatrix = brawlerData.matchupMatrix;
  maps = mapData;
  populateModes();
  render();
}

function populateModes() {
  elements.mode.replaceChildren(...maps.modes.map((mode) => {
    const option = document.createElement("option");
    option.value = mode.id;
    option.textContent = mode.name;
    return option;
  }));
  populateMaps();
}

function populateMaps() {
  const mode = maps.modes.find((item) => item.id === elements.mode.value) || maps.modes[0];
  const options = mode.maps.map((mapId) => maps.maps.find((map) => map.id === mapId)).filter(Boolean);
  elements.map.replaceChildren(...options.map((map) => {
    const option = document.createElement("option");
    option.value = map.id;
    option.textContent = map.name;
    return option;
  }));
}

function getSelectedMap() {
  return maps.maps.find((map) => map.id === elements.map.value);
}

function getAvailableBrawlers() {
  const unavailable = new Set([
    ...draft.bans.map((item) => item.brawlerId),
    ...draft.picks.map((item) => item.brawlerId)
  ]);
  return brawlers.filter((brawler) => !unavailable.has(brawler.id));
}

function getCurrentAction() {
  if (draft.bans.length < MAX_BANS) {
    return { type: "ban", team: draft.bans.length % 2 === 0 ? "A" : "B" };
  }
  if (draft.picks.length < DRAFT_ORDER.length) {
    return { type: "pick", team: DRAFT_ORDER[draft.picks.length] };
  }
  return null;
}

function getTeamPicks(team) {
  return draft.picks.filter((pick) => pick.team === team);
}

function scoreBrawler(brawler, team, actionType) {
  const map = getSelectedMap();
  const teamPicks = getTeamPicks(team);
  const enemyPicks = getTeamPicks(team === "A" ? "B" : "A");
  const mapMetaTier = map.meta[brawler.id] ?? 2;
  if (actionType === "ban") {
    return { score: mapMetaTier, reasons: `Map meta ${mapMetaTier} · strong map threat` };
  }
  const teamRoles = new Set(teamPicks.map((pick) => pick.role));
  const roleSynergy = teamRoles.has(brawler.role) ? -0.5 : 2;
  const matchups = matchupMatrix[brawler.id] || {};
  const counterScore = enemyPicks.reduce(
    (score, enemy) => score + Math.max(matchups[enemy.brawlerId] || 0, 0),
    0
  );
  const weaknessPenalty = enemyPicks.reduce(
    (score, enemy) => score + Math.max(-(matchups[enemy.brawlerId] || 0), 0),
    0
  );
  const score = mapMetaTier + roleSynergy + counterScore - weaknessPenalty;
  const reasons = [
    `Map meta ${mapMetaTier}`,
    teamRoles.has(brawler.role) ? "role overlap −0.5" : `adds ${brawler.role} +2`
  ];
  if (counterScore) reasons.push(`counters +${counterScore}`);
  if (weaknessPenalty) reasons.push(`weakness −${weaknessPenalty}`);
  return { score, reasons: reasons.join(" · ") };
}

function renderSlots(list, items, count, label, className, teamForSlot) {
  const slots = Array.from({ length: count }, (_, index) => {
    const item = items[index];
    const slot = document.createElement("li");
    slot.className = `draft-slot ${className}${item ? " filled" : ""}`;
    const team = teamForSlot(index, item);
    slot.append(document.createTextNode(team ? `Team ${team}` : label));
    if (item) {
      const name = document.createElement("strong");
      name.textContent = brawlers.find((brawler) => brawler.id === item.brawlerId)?.name || item.brawlerId;
      slot.append(name);
    } else {
      const number = document.createElement("span");
      number.textContent = `${index + 1}${label ? ` · ${label}` : ""}`;
      slot.append(number);
    }
    return slot;
  });
  list.replaceChildren(...slots);
}

function renderDraft() {
  elements.banCount.textContent = `${draft.bans.length} / ${MAX_BANS}`;
  renderSlots(elements.bans, draft.bans, MAX_BANS, "Ban", "ban-slot",
    (index) => index % 2 === 0 ? "A" : "B");
  renderSlots(elements.picks, draft.picks, DRAFT_ORDER.length, "Pick", "pick-slot",
    (index, item) => item?.team || DRAFT_ORDER[index]);

  const current = getCurrentAction();
  elements.undo.disabled = draft.bans.length === 0 && draft.picks.length === 0;
  elements.reset.disabled = elements.undo.disabled;
  if (current?.type === "ban") {
    elements.bans.children[draft.bans.length]?.classList.add("next-slot");
  } else if (current?.type === "pick") {
    elements.picks.children[draft.picks.length]?.classList.add("next-slot");
  }

  if (!current) {
    elements.turn.textContent = "Draft complete";
    elements.help.textContent = "All six bans and six picks are locked in. Reset the draft to start again.";
  } else if (current.type === "ban") {
    elements.turn.textContent = `Team ${current.team} · Ban ${draft.bans.length + 1} of 6`;
    elements.help.textContent = "Bans alternate between teams. Once all six are made, the snake draft begins.";
  } else {
    elements.turn.textContent = `Team ${current.team} · Pick ${draft.picks.length + 1} of 6`;
    elements.help.textContent = "Pick order: Team A, Team B twice, Team A twice, Team B.";
  }
}

function renderRecommendations() {
  const current = getCurrentAction();
  elements.recommendations.replaceChildren();
  if (!current) {
    const message = document.createElement("p");
    message.className = "draft-help";
    message.textContent = "Draft complete. Reset to explore a new matchup.";
    elements.recommendations.append(message);
    elements.scoreKey.textContent = "All bans and picks are locked in";
    return;
  }

  const ranked = getAvailableBrawlers()
    .map((brawler) => ({ brawler, ...scoreBrawler(brawler, current.team, current.type) }))
    .sort((a, b) => b.score - a.score || a.brawler.name.localeCompare(b.brawler.name))
    .slice(0, RECOMMENDATION_COUNT);
  elements.scoreKey.textContent = current.type === "ban"
    ? `Top map threats · Team ${current.team} bans next`
    : `Best fit for Team ${current.team} · map + role + counters`;

  ranked.forEach(({ brawler, score, reasons }) => {
    const card = document.createElement("article");
    card.className = "recommendation-card";
    const scoreLabel = document.createElement("span");
    scoreLabel.className = "score";
    scoreLabel.textContent = current.type === "ban" ? score.toFixed(0) : score.toFixed(1);
    const name = document.createElement("strong");
    name.className = "name";
    name.textContent = brawler.name;
    const detail = document.createElement("span");
    detail.className = "reason";
    detail.textContent = reasons;
    const choose = document.createElement("button");
    choose.className = "button button-primary";
    choose.type = "button";
    choose.dataset.brawlerId = brawler.id;
    choose.textContent = `${current.type === "ban" ? "Ban" : "Pick"} · Team ${current.team}`;
    card.append(scoreLabel, name, detail, choose);
    elements.recommendations.append(card);
  });
}

function renderPool() {
  const current = getCurrentAction();
  const query = elements.search.value.trim().toLowerCase();
  const available = current ? getAvailableBrawlers() : [];
  const visible = available.filter((brawler) => brawler.name.toLowerCase().includes(query));
  elements.brawlerCount.textContent = query
    ? `${visible.length} / ${available.length} ready`
    : `${available.length} ready`;
  elements.pool.replaceChildren(...visible.map((brawler) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "brawler-card";
    card.dataset.brawlerId = brawler.id;
    card.disabled = !current;
    const name = document.createElement("strong");
    name.textContent = brawler.name;
    const detail = document.createElement("span");
    detail.textContent = `${brawler.role} · ${brawler.range} · ${brawler.stats.health.toLocaleString()} HP · ${brawler.stats.damage.toLocaleString()} dmg`;
    card.append(name, detail);
    return card;
  }));
  elements.empty.textContent = current
    ? "No available brawlers match your search."
    : "Draft complete. Reset to start another draft.";
  elements.empty.hidden = visible.length > 0;
}

function render() {
  const map = getSelectedMap();
  elements.mapDescription.textContent = map?.description || "";
  renderDraft();
  renderRecommendations();
  renderPool();
}

function selectBrawler(brawlerId) {
  const current = getCurrentAction();
  if (!current || !getAvailableBrawlers().some((brawler) => brawler.id === brawlerId)) return;
  const brawler = brawlers.find((item) => item.id === brawlerId);
  if (current.type === "ban") {
    draft.bans.push({ brawlerId, team: current.team });
  } else {
    draft.picks.push({ brawlerId, team: current.team, role: brawler.role });
  }
  render();
}

function undoLastAction() {
  if (draft.picks.length) {
    draft.picks.pop();
  } else if (draft.bans.length) {
    draft.bans.pop();
  }
  render();
}

elements.mode.addEventListener("change", () => {
  populateMaps();
  render();
});
elements.map.addEventListener("change", render);
elements.reset.addEventListener("click", () => {
  draft = { bans: [], picks: [] };
  elements.search.value = "";
  render();
});
elements.undo.addEventListener("click", undoLastAction);
elements.search.addEventListener("input", renderPool);
elements.pool.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-brawler-id]");
  if (button && elements.pool.contains(button)) selectBrawler(button.dataset.brawlerId);
});
elements.recommendations.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-brawler-id]");
  if (button) selectBrawler(button.dataset.brawlerId);
});

loadData().catch((error) => {
  elements.turn.textContent = "Draft data unavailable";
  elements.help.textContent = `${error.message} Run this static app from a local web server or hosted site.`;
  elements.recommendations.textContent = "Recommendations unavailable until draft data loads.";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
