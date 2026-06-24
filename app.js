const SUITS = [
  { key: "s", symbol: "♠", red: false },
  { key: "h", symbol: "♥", red: true },
  { key: "d", symbol: "♦", red: true },
  { key: "c", symbol: "♣", red: false },
];

const RANKS = [
  { value: 2, label: "2" },
  { value: 3, label: "3" },
  { value: 4, label: "4" },
  { value: 5, label: "5" },
  { value: 6, label: "6" },
  { value: 7, label: "7" },
  { value: 8, label: "8" },
  { value: 9, label: "9" },
  { value: 10, label: "10" },
  { value: 11, label: "J" },
  { value: 12, label: "Q" },
  { value: 13, label: "K" },
  { value: 14, label: "A" },
];

const HAND_NAMES = [
  "ハイカード",
  "ワンペア",
  "ツーペア",
  "スリーカード",
  "ストレート",
  "フラッシュ",
  "フルハウス",
  "フォーカード",
  "ストレートフラッシュ",
];

const PHASES = ["PREFLOP", "FLOP", "TURN", "RIVER"];
const STORAGE_KEY = "riverwise-save-v1";
const STARTING_COINS = 1000;
const ANTE = 10;
const BET_OPTIONS = [20, 50, 100];

const els = {
  balance: document.querySelector("#balance"),
  cpuBalance: document.querySelector("#cpuBalance"),
  wins: document.querySelector("#wins"),
  losses: document.querySelector("#losses"),
  pot: document.querySelector("#pot"),
  playerCards: document.querySelector("#playerCards"),
  cpuCards: document.querySelector("#cpuCards"),
  communityCards: document.querySelector("#communityCards"),
  tableMessage: document.querySelector("#tableMessage"),
  playerHandLabel: document.querySelector("#playerHandLabel"),
  playerBetLabel: document.querySelector("#playerBetLabel"),
  phaseTrack: document.querySelector("#phaseTrack"),
  foldButton: document.querySelector("#foldButton"),
  checkButton: document.querySelector("#checkButton"),
  checkButtonLabel: document.querySelector("#checkButtonLabel"),
  checkButtonHint: document.querySelector("#checkButtonHint"),
  betButtons: [...document.querySelectorAll("[data-bet]")],
  nextHandButton: document.querySelector("#nextHandButton"),
  actionTitle: document.querySelector("#actionTitle"),
  actionSubtitle: document.querySelector("#actionSubtitle"),
  turnPill: document.querySelector("#turnPill"),
  equityRing: document.querySelector("#equityRing"),
  equityValue: document.querySelector("#equityValue"),
  strengthLabel: document.querySelector("#strengthLabel"),
  equityDescription: document.querySelector("#equityDescription"),
  madeHand: document.querySelector("#madeHand"),
  madeHandDescription: document.querySelector("#madeHandDescription"),
  handSymbols: document.querySelector("#handSymbols"),
  outsCount: document.querySelector("#outsCount"),
  improveChance: document.querySelector("#improveChance"),
  recommendationAction: document.querySelector("#recommendationAction"),
  recommendationReason: document.querySelector("#recommendationReason"),
  recommendationIcon: document.querySelector("#recommendationIcon"),
  equityInline: document.querySelector("#equityInline"),
  potOddsValue: document.querySelector("#potOddsValue"),
  oddsComparison: document.querySelector("#oddsComparison"),
  coachToggle: document.querySelector("#coachToggle"),
  coachContent: document.querySelector("#coachContent"),
  coachOff: document.querySelector("#coachOff"),
  saveButton: document.querySelector("#saveButton"),
  resetButton: document.querySelector("#resetButton"),
  saveState: document.querySelector("#saveState"),
  toast: document.querySelector("#toast"),
  lessonText: document.querySelector("#lessonText"),
  soundButton: document.querySelector("#soundButton"),
  soundIcon: document.querySelector("#soundIcon"),
};

let profile = loadProfile();
let game = null;
let equityCache = new Map();
let toastTimer = null;
let audioContext = null;

function createDeck() {
  return SUITS.flatMap((suit) =>
    RANKS.map((rank) => ({
      suit: suit.key,
      symbol: suit.symbol,
      red: suit.red,
      rank: rank.value,
      label: rank.label,
      id: `${rank.label}${suit.key}`,
    })),
  );
}

function shuffle(cards) {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function loadProfile() {
  const defaults = {
    balance: STARTING_COINS,
    cpuBalance: STARTING_COINS,
    wins: 0,
    losses: 0,
    ties: 0,
    hands: 0,
    coachOn: true,
    soundOn: true,
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return { ...defaults, ...saved };
  } catch {
    return defaults;
  }
}

function saveProfile(showConfirmation = false) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  els.saveState.innerHTML = '<span class="save-dot"></span> 自動セーブ済み';
  if (showConfirmation) showToast("ゲームデータを保存しました");
}

function resetProfile() {
  if (!window.confirm("コインと戦績をすべて初期状態に戻しますか？")) return;

  profile = {
    balance: STARTING_COINS,
    cpuBalance: STARTING_COINS,
    wins: 0,
    losses: 0,
    ties: 0,
    hands: 0,
    coachOn: true,
    soundOn: true,
  };
  equityCache.clear();
  saveProfile();
  startHand();
  showToast("データをリセットしました");
}

function startHand() {
  if (profile.balance < ANTE) {
    profile.balance = 200;
    showToast("プレイ継続ボーナスとして200コインを補充しました");
  }
  if (profile.cpuBalance < ANTE) profile.cpuBalance = STARTING_COINS;

  const deck = shuffle(createDeck());
  const ante = Math.min(ANTE, profile.balance, profile.cpuBalance);
  profile.balance -= ante;
  profile.cpuBalance -= ante;

  game = {
    deck,
    player: [deck.pop(), deck.pop()],
    cpu: [deck.pop(), deck.pop()],
    community: [],
    phase: 0,
    pot: ante * 2,
    playerRoundBet: 0,
    cpuRoundBet: 0,
    status: "player-turn",
    revealCpu: false,
    result: "",
    resultTone: "",
    recommendation: null,
  };

  profile.hands += 1;
  equityCache.clear();
  saveProfile();
  render();
  playTone(430, 0.06);
}

function cardElement(card, hidden = false, delay = 0) {
  const div = document.createElement("div");
  div.className = `playing-card${hidden ? " back" : ""}${card?.red ? " red" : ""}`;
  div.style.animationDelay = `${delay}ms`;
  if (!hidden && card) {
    div.innerHTML = `
      <span class="rank">${card.label}</span>
      <span class="suit">${card.symbol}</span>
      <span class="center-suit">${card.symbol}</span>
    `;
  }
  return div;
}

function renderCards() {
  els.playerCards.innerHTML = "";
  game.player.forEach((card, index) => {
    els.playerCards.append(cardElement(card, false, index * 55));
  });

  els.cpuCards.innerHTML = "";
  game.cpu.forEach((card, index) => {
    els.cpuCards.append(cardElement(card, !game.revealCpu, index * 55));
  });

  els.communityCards.innerHTML = "";
  game.community.forEach((card, index) => {
    els.communityCards.append(cardElement(card, false, index * 45));
  });
  for (let i = game.community.length; i < 5; i += 1) {
    const placeholder = document.createElement("div");
    placeholder.className = "card-placeholder";
    els.communityCards.append(placeholder);
  }
}

function render() {
  if (!game) return;

  const current = getVisibleHandInfo(game.player, game.community);
  const toCall = Math.max(0, game.cpuRoundBet - game.playerRoundBet);
  const isTurn = game.status === "player-turn";
  const isSettled = game.status === "settled";

  els.balance.textContent = formatNumber(profile.balance);
  els.cpuBalance.textContent = formatNumber(profile.cpuBalance);
  els.wins.textContent = profile.wins;
  els.losses.textContent = profile.losses;
  els.pot.textContent = formatNumber(game.pot);
  els.playerHandLabel.textContent = current.name;
  els.playerBetLabel.textContent =
    game.playerRoundBet > 0 ? `このラウンド ● ${game.playerRoundBet}` : "";

  renderCards();
  renderPhase();

  els.foldButton.disabled = !isTurn;
  els.checkButton.disabled = !isTurn || toCall > profile.balance;
  els.checkButtonLabel.textContent = toCall > 0 ? `コール ${toCall}` : "チェック";
  els.checkButtonHint.textContent = toCall > 0 ? "同額を出して続行" : "賭けずに進む";

  els.betButtons.forEach((button) => {
    const amount = Number(button.dataset.bet);
    button.disabled = !isTurn || toCall > 0 || amount > profile.balance || amount > profile.cpuBalance;
    button.classList.remove("recommended");
  });
  els.checkButton.classList.remove("recommended");
  els.foldButton.classList.remove("recommended");

  els.nextHandButton.classList.toggle("hidden", !isSettled);
  els.foldButton.classList.toggle("hidden", isSettled);
  els.checkButton.classList.toggle("hidden", isSettled);
  els.betButtons.forEach((button) => button.classList.toggle("hidden", isSettled));

  if (isSettled) {
    els.turnPill.textContent = "HAND OVER";
    els.actionTitle.textContent = game.result;
    els.actionSubtitle.textContent = "結果と解説を確認して、次のハンドへ進めます。";
    els.tableMessage.textContent = game.result;
    els.tableMessage.className = `table-message ${game.resultTone}`;
  } else if (game.status === "cpu-thinking") {
    els.turnPill.textContent = "OPPONENT";
    els.actionTitle.textContent = "相手が考えています…";
    els.actionSubtitle.textContent = "ハンドの強さとベット額から判断中です。";
    els.tableMessage.textContent = "COACH BOT が考えています…";
    els.tableMessage.className = "table-message";
  } else {
    els.turnPill.textContent = "YOUR TURN";
    els.actionTitle.textContent = toCall > 0 ? `${toCall}コインにコールしますか？` : "どうしますか？";
    els.actionSubtitle.textContent =
      toCall > 0 ? "勝率と必要勝率を比べるのがポイントです。" : "迷ったら、右のコーチを見てみましょう。";
    els.tableMessage.textContent = toCall > 0 ? `相手が ${game.cpuRoundBet} ベットしました` : "あなたの番です";
    els.tableMessage.className = "table-message";
  }

  updateCoach();
}

function renderPhase() {
  const labels = [...els.phaseTrack.querySelectorAll("span")];
  labels.forEach((label, index) => {
    label.classList.toggle("active", index === game.phase);
    label.classList.toggle("complete", index < game.phase);
  });

  const lessons = [
    "最初の2枚の組み合わせを見よう",
    "共通カードでできた役を確認しよう",
    "あと1枚で強くなるカードを数えよう",
    "完成した5枚の役で勝負しよう",
  ];
  els.lessonText.textContent = lessons[game.phase];
}

function handleCheckOrCall() {
  if (game.status !== "player-turn") return;

  const toCall = Math.max(0, game.cpuRoundBet - game.playerRoundBet);
  if (toCall > 0) {
    if (toCall > profile.balance) return;
    commitPlayerCoins(toCall);
    setCpuThinking("コールしました。次のカードへ進みます…");
    window.setTimeout(advanceStreet, 520);
  } else {
    setCpuThinking("チェック。相手の判断を待っています…");
    window.setTimeout(() => cpuRespondToCheck(), 560);
  }
  playTone(520, 0.05);
}

function handleBet(amount) {
  if (
    game.status !== "player-turn" ||
    game.cpuRoundBet > game.playerRoundBet ||
    amount > profile.balance ||
    amount > profile.cpuBalance
  ) {
    return;
  }

  commitPlayerCoins(amount);
  setCpuThinking(`${amount}コインをベット。相手が考えています…`);
  playTone(590, 0.06);
  window.setTimeout(() => cpuRespondToBet(amount), 650);
}

function handleFold() {
  if (game.status !== "player-turn") return;
  profile.cpuBalance += game.pot;
  profile.losses += 1;
  settleHand("フォールド — 相手の勝ち", "あなたは勝負を降りました。損失を限定するのも大切な判断です。", "loss");
  playTone(220, 0.12);
}

function setCpuThinking(message) {
  game.status = "cpu-thinking";
  els.tableMessage.textContent = message;
  render();
}

function commitPlayerCoins(amount) {
  const paid = Math.min(amount, profile.balance);
  profile.balance -= paid;
  game.playerRoundBet += paid;
  game.pot += paid;
  saveProfile();
}

function commitCpuCoins(amount) {
  const paid = Math.min(amount, profile.cpuBalance);
  profile.cpuBalance -= paid;
  game.cpuRoundBet += paid;
  game.pot += paid;
  saveProfile();
  return paid;
}

function cpuRespondToCheck() {
  if (game.status !== "cpu-thinking") return;

  const equity = estimateEquity(game.cpu, game.community, 260);
  const aggression = Math.random();
  let amount = 0;

  if (equity > 0.72 && aggression < 0.82) {
    amount = chooseAffordableBet(equity > 0.84 ? 100 : 50);
  } else if (equity > 0.57 && aggression < 0.55) {
    amount = chooseAffordableBet(20);
  } else if (equity < 0.36 && aggression < 0.12) {
    amount = chooseAffordableBet(20);
  }

  if (amount > 0) {
    commitCpuCoins(amount);
    game.status = "player-turn";
    render();
    playTone(360, 0.07);
  } else {
    els.tableMessage.textContent = "相手もチェックしました";
    window.setTimeout(advanceStreet, 360);
  }
}

function chooseAffordableBet(preferred) {
  const cap = Math.min(profile.cpuBalance, profile.balance);
  return [...BET_OPTIONS].reverse().find((amount) => amount <= Math.min(preferred, cap)) || 0;
}

function cpuRespondToBet(amount) {
  if (game.status !== "cpu-thinking") return;

  const equity = estimateEquity(game.cpu, game.community, 340);
  const callCost = game.playerRoundBet - game.cpuRoundBet;
  const potOdds = callCost / (game.pot + callCost);
  const bluffCatch = Math.random() < 0.08;

  if (equity + (bluffCatch ? 0.16 : 0) < potOdds + 0.08) {
    profile.balance += game.pot;
    profile.wins += 1;
    settleHand(
      "相手がフォールド — あなたの勝ち！",
      `${amount}コインのベットで相手を降ろしました。カードを見せずにポットを獲得です。`,
      "win",
    );
    playTone(780, 0.1);
    return;
  }

  commitCpuCoins(callCost);
  els.tableMessage.textContent = `相手が ${callCost} コールしました`;
  playTone(440, 0.05);
  window.setTimeout(advanceStreet, 420);
}

function advanceStreet() {
  if (game.status === "settled") return;

  game.playerRoundBet = 0;
  game.cpuRoundBet = 0;

  if (game.phase === 0) {
    game.community.push(game.deck.pop(), game.deck.pop(), game.deck.pop());
    game.phase = 1;
  } else if (game.phase === 1) {
    game.community.push(game.deck.pop());
    game.phase = 2;
  } else if (game.phase === 2) {
    game.community.push(game.deck.pop());
    game.phase = 3;
  } else {
    showdown();
    return;
  }

  equityCache.clear();
  game.status = "player-turn";
  render();
  playTone(470 + game.phase * 80, 0.07);
}

function showdown() {
  const playerScore = evaluateBest([...game.player, ...game.community]);
  const cpuScore = evaluateBest([...game.cpu, ...game.community]);
  const comparison = compareScores(playerScore, cpuScore);
  game.revealCpu = true;

  if (comparison > 0) {
    profile.balance += game.pot;
    profile.wins += 1;
    settleHand(
      `${HAND_NAMES[playerScore[0]]} — あなたの勝ち！`,
      `相手は${HAND_NAMES[cpuScore[0]]}。より強い役でポットを獲得しました。`,
      "win",
    );
    playTone(820, 0.13);
  } else if (comparison < 0) {
    profile.cpuBalance += game.pot;
    profile.losses += 1;
    settleHand(
      `${HAND_NAMES[cpuScore[0]]} — 相手の勝ち`,
      `あなたは${HAND_NAMES[playerScore[0]]}。今回は相手の役が上でした。`,
      "loss",
    );
    playTone(210, 0.15);
  } else {
    const playerShare = Math.floor(game.pot / 2);
    profile.balance += playerShare;
    profile.cpuBalance += game.pot - playerShare;
    profile.ties += 1;
    settleHand("引き分け — ポットを山分け", "同じ強さの5枚になりました。", "");
    playTone(520, 0.1);
  }
}

function settleHand(title, detail, tone) {
  game.status = "settled";
  game.result = title;
  game.resultDetail = detail;
  game.resultTone = tone;
  game.revealCpu = true;
  game.pot = 0;
  game.playerRoundBet = 0;
  game.cpuRoundBet = 0;
  saveProfile();
  render();
}

function updateCoach() {
  const equity = estimateEquity(game.player, game.community, 600);
  const visible = getVisibleHandInfo(game.player, game.community);
  const outs = calculateOuts(game.player, game.community);
  const recommendation = getRecommendation(equity);
  game.recommendation = recommendation;

  const percent = Math.round(equity * 100);
  els.equityRing.style.setProperty("--equity", percent);
  els.equityValue.textContent = `${percent}%`;
  els.equityInline.textContent = `${percent}%`;
  els.strengthLabel.textContent =
    percent >= 70 ? "かなり有利" : percent >= 57 ? "やや有利" : percent >= 44 ? "ほぼ互角" : percent >= 30 ? "やや不利" : "かなり不利";
  els.equityDescription.textContent =
    game.community.length === 0
      ? "このスタートハンドが、ランダムな相手に勝つ目安です。"
      : "残りの共通カードと相手の手札をランダムに試算した値です。";

  els.madeHand.textContent = visible.name;
  els.madeHandDescription.textContent = visible.description;
  els.handSymbols.textContent = game.player.map((card) => `${card.label}${card.symbol}`).join(" ");

  if (outs === null) {
    els.outsCount.textContent = "—";
    els.improveChance.textContent = "—";
  } else {
    els.outsCount.textContent = outs.count;
    els.improveChance.textContent = `${Math.round(outs.chance * 100)}%`;
  }

  els.recommendationAction.textContent = recommendation.label;
  els.recommendationReason.textContent =
    game.status === "settled" ? game.resultDetail : recommendation.reason;
  els.recommendationIcon.textContent = recommendation.icon;
  els.potOddsValue.textContent = `${Math.round(recommendation.potOdds * 100)}%`;
  els.oddsComparison.classList.toggle("hidden", game.status === "settled");

  if (game.status === "player-turn" && profile.coachOn) {
    if (recommendation.action === "fold") els.foldButton.classList.add("recommended");
    if (recommendation.action === "check" || recommendation.action === "call") {
      els.checkButton.classList.add("recommended");
    }
    if (recommendation.action === "bet") {
      const target = els.betButtons.find((button) => Number(button.dataset.bet) === recommendation.amount);
      if (target && !target.disabled) target.classList.add("recommended");
      else els.checkButton.classList.add("recommended");
    }
  }
}

function getRecommendation(equity) {
  const toCall = Math.max(0, game.cpuRoundBet - game.playerRoundBet);
  const potOdds = toCall > 0 ? toCall / (game.pot + toCall) : 0;

  if (game.status === "settled") {
    return { action: "done", label: "結果を振り返ろう", reason: game.resultDetail, icon: "◎", potOdds };
  }

  if (toCall > 0) {
    if (equity >= potOdds + 0.08) {
      return {
        action: "call",
        label: `コール ${toCall}`,
        reason: `勝率目安が必要勝率を上回っています。${toCall}コインを払っても、長期的には続ける価値がある場面です。`,
        icon: "✓",
        potOdds,
      };
    }
    return {
      action: "fold",
      label: "フォールド",
      reason: `勝率目安が必要勝率に届いていません。ここで降りると、追加の${toCall}コインを守れます。`,
      icon: "×",
      potOdds,
    };
  }

  const affordable = (amount) => amount <= profile.balance && amount <= profile.cpuBalance;
  if (equity >= 0.72 && affordable(50)) {
    return {
      action: "bet",
      amount: 50,
      label: "ベット 50",
      reason: "かなり有利な手です。勝っている可能性が高いうちに、相手からコインを引き出しましょう。",
      icon: "↑",
      potOdds,
    };
  }
  if (equity >= 0.58 && affordable(20)) {
    return {
      action: "bet",
      amount: 20,
      label: "ベット 20",
      reason: "少し有利です。小さくベットして、相手の弱い手からもコインをもらう狙いです。",
      icon: "↑",
      potOdds,
    };
  }
  return {
    action: "check",
    label: "チェック",
    reason: "無料で次のカードを見られます。大きく有利ではないので、無理にポットを膨らませない判断です。",
    icon: "✓",
    potOdds,
  };
}

function getVisibleHandInfo(hole, community) {
  if (community.length === 0) {
    const [a, b] = hole;
    if (a.rank === b.rank) {
      return { name: "ポケットペア", category: 1, description: `最初から${a.label}のワンペアです` };
    }
    const suited = a.suit === b.suit;
    const connected = Math.abs(a.rank - b.rank) === 1;
    const high = Math.max(a.rank, b.rank);
    let description = `${RANKS.find((rank) => rank.value === high).label}がいちばん高いカード`;
    if (suited && connected) description = "同じスートの連続したカードで、伸びしろがあります";
    else if (suited) description = "同じスートで、フラッシュを狙えます";
    else if (connected) description = "連続した数字で、ストレートを狙えます";
    return { name: "スタートハンド", category: 0, description };
  }

  const score = evaluateBest([...hole, ...community]);
  const descriptions = [
    "まだ役は完成していません",
    "同じ数字が2枚あります",
    "2種類のペアがあります",
    "同じ数字が3枚あります",
    "数字が5枚連続しています",
    "同じスートが5枚あります",
    "スリーカードとペアの組み合わせです",
    "同じ数字が4枚あります",
    "同じスートで数字が5枚連続しています",
  ];
  return { name: HAND_NAMES[score[0]], category: score[0], description: descriptions[score[0]] };
}

function calculateOuts(hole, community) {
  if (community.length < 3 || community.length >= 5) return null;

  const known = [...hole, ...community];
  const knownIds = new Set(known.map((card) => card.id));
  const unseen = createDeck().filter((card) => !knownIds.has(card.id));
  const currentCategory = evaluateBest(known)[0];
  let count = 0;

  unseen.forEach((card) => {
    const nextCategory = evaluateBest([...known, card])[0];
    if (nextCategory > currentCategory) count += 1;
  });

  return { count, chance: unseen.length ? count / unseen.length : 0 };
}

function estimateEquity(hole, community, iterations = 600) {
  const key = `${hole.map((card) => card.id).join("-")}|${community.map((card) => card.id).join("-")}|${iterations}`;
  if (equityCache.has(key)) return equityCache.get(key);

  const knownIds = new Set([...hole, ...community].map((card) => card.id));
  const available = createDeck().filter((card) => !knownIds.has(card.id));
  let wins = 0;
  let ties = 0;

  for (let i = 0; i < iterations; i += 1) {
    const sample = sampleCards(available, 2 + (5 - community.length));
    const opponent = sample.slice(0, 2);
    const board = [...community, ...sample.slice(2)];
    const playerScore = evaluateBest([...hole, ...board]);
    const opponentScore = evaluateBest([...opponent, ...board]);
    const comparison = compareScores(playerScore, opponentScore);
    if (comparison > 0) wins += 1;
    else if (comparison === 0) ties += 1;
  }

  const equity = (wins + ties * 0.5) / iterations;
  equityCache.set(key, equity);
  return equity;
}

function sampleCards(cards, count) {
  const sample = [...cards];
  for (let i = 0; i < count; i += 1) {
    const j = i + Math.floor(Math.random() * (sample.length - i));
    [sample[i], sample[j]] = [sample[j], sample[i]];
  }
  return sample.slice(0, count);
}

function evaluateBest(cards) {
  if (cards.length < 5) {
    const ranks = cards.map((card) => card.rank).sort((a, b) => b - a);
    return [0, ...ranks];
  }

  let best = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a += 1) {
    for (let b = a + 1; b < n - 3; b += 1) {
      for (let c = b + 1; c < n - 2; c += 1) {
        for (let d = c + 1; d < n - 1; d += 1) {
          for (let e = d + 1; e < n; e += 1) {
            const score = evaluateFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || compareScores(score, best) > 0) best = score;
          }
        }
      }
    }
  }
  return best;
}

function evaluateFive(cards) {
  const ranks = cards.map((card) => card.rank).sort((a, b) => b - a);
  const counts = new Map();
  ranks.forEach((rank) => counts.set(rank, (counts.get(rank) || 0) + 1));
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every((card) => card.suit === cards[0].suit);
  const unique = [...new Set(ranks)];
  if (unique[0] === 14) unique.push(1);

  let straightHigh = 0;
  for (let i = 0; i <= unique.length - 5; i += 1) {
    if (unique[i] - unique[i + 4] === 4) {
      straightHigh = unique[i];
      break;
    }
  }

  if (flush && straightHigh) return [8, straightHigh];
  if (groups[0][1] === 4) return [7, groups[0][0], groups[1][0]];
  if (groups[0][1] === 3 && groups[1][1] === 2) return [6, groups[0][0], groups[1][0]];
  if (flush) return [5, ...ranks];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][1] === 3) {
    const kickers = groups.filter((group) => group[1] === 1).map((group) => group[0]).sort((a, b) => b - a);
    return [3, groups[0][0], ...kickers];
  }
  const pairs = groups.filter((group) => group[1] === 2).map((group) => group[0]).sort((a, b) => b - a);
  if (pairs.length >= 2) {
    const kicker = groups.find((group) => group[1] === 1)?.[0] || 0;
    return [2, pairs[0], pairs[1], kicker];
  }
  if (pairs.length === 1) {
    const kickers = groups.filter((group) => group[1] === 1).map((group) => group[0]).sort((a, b) => b - a);
    return [1, pairs[0], ...kickers];
  }
  return [0, ...ranks];
}

function compareScores(a, b) {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function formatNumber(value) {
  return new Intl.NumberFormat("ja-JP").format(value);
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => els.toast.classList.remove("show"), 2200);
}

function playTone(frequency, duration) {
  if (!profile.soundOn) return;
  try {
    audioContext ||= new AudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  } catch {
    // Audio is optional; browsers may block it before user interaction.
  }
}

function toggleCoach() {
  profile.coachOn = els.coachToggle.checked;
  els.coachContent.classList.toggle("hidden", !profile.coachOn);
  els.coachOff.classList.toggle("hidden", profile.coachOn);
  saveProfile();
  render();
}

function toggleSound() {
  profile.soundOn = !profile.soundOn;
  els.soundIcon.textContent = profile.soundOn ? "♪" : "×";
  els.soundButton.title = profile.soundOn ? "効果音オン" : "効果音オフ";
  saveProfile();
  showToast(profile.soundOn ? "効果音をオンにしました" : "効果音をオフにしました");
}

els.checkButton.addEventListener("click", handleCheckOrCall);
els.foldButton.addEventListener("click", handleFold);
els.betButtons.forEach((button) => {
  button.addEventListener("click", () => handleBet(Number(button.dataset.bet)));
});
els.nextHandButton.addEventListener("click", startHand);
els.saveButton.addEventListener("click", () => saveProfile(true));
els.resetButton.addEventListener("click", resetProfile);
els.coachToggle.addEventListener("change", toggleCoach);
els.soundButton.addEventListener("click", toggleSound);

els.coachToggle.checked = profile.coachOn;
els.coachContent.classList.toggle("hidden", !profile.coachOn);
els.coachOff.classList.toggle("hidden", profile.coachOn);
els.soundIcon.textContent = profile.soundOn ? "♪" : "×";
startHand();
