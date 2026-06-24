const endpoint = process.env.CDP_ENDPOINT || "http://127.0.0.1:9222";
const targets = await fetch(`${endpoint}/json`).then((response) => response.json());
const page = targets.find((target) => target.type === "page" && target.url.includes("127.0.0.1:8765"));

if (!page) {
  throw new Error("Riverwiseのブラウザータブが見つかりません");
}

const socket = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map();
let messageId = 0;

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) reject(new Error(message.error.message));
  else resolve(message.result);
});

await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

function command(method, params = {}) {
  const id = ++messageId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function evaluate(expression) {
  const result = await command("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || "ブラウザー内評価に失敗しました");
  }
  return result.result.value;
}

const initial = await evaluate(`({
  title: document.title,
  cards: document.querySelectorAll("#playerCards .playing-card").length,
  balance: profile.balance,
  status: game.status
})`);

if (initial.title !== "Riverwise — Poker Coach" || initial.cards !== 2 || initial.status !== "player-turn") {
  throw new Error(`初期状態が不正です: ${JSON.stringify(initial)}`);
}

for (let step = 0; step < 20; step += 1) {
  const state = await evaluate(`({ status: game.status, phase: game.phase })`);
  if (state.status === "settled") break;
  if (state.status === "player-turn") {
    await evaluate(`document.querySelector("#checkButton").click()`);
  }
  await new Promise((resolve) => setTimeout(resolve, 850));
}

const completed = await evaluate(`({
  status: game.status,
  phase: game.phase,
  result: game.result,
  cpuRevealed: game.revealCpu,
  saved: Boolean(localStorage.getItem("${"riverwise-save-v1"}")),
  recommendation: document.querySelector("#recommendationAction").textContent,
  nextHandVisible: !document.querySelector("#nextHandButton").classList.contains("hidden")
})`);

if (
  completed.status !== "settled" ||
  !completed.result ||
  !completed.cpuRevealed ||
  !completed.saved ||
  !completed.nextHandVisible
) {
  throw new Error(`ハンド完了状態が不正です: ${JSON.stringify(completed)}`);
}

console.log(JSON.stringify({ initial, completed }, null, 2));
socket.close();
