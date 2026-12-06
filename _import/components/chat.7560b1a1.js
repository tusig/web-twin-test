import {html} from "../../_npm/htl@1.0.0/11521f02.js";
import {Client} from "../../_npm/@gradio/client@2.9.0/f2396652.js";
import {renderMarkdown} from "./completions.de8a4cec.js";
import {AGENT_COLORS} from "./timeseries.4c5c0406.js";
import {mockClient} from "./chat-mock.25d14dae.js";

// Chat with the agents' checkpoints through the Hugging Face Space (chat/space/app.py).
// Minimal layout: one line to choose who answers (the agents of one run and step, plus the
// base model), everything technical behind a settings toggle, answers side by side, one input.
// Each checkpoint continues its own conversation (it sees the user's messages and only its own
// earlier answers). Reactions on request.

const BASE = "base";
const label = (c) => c.name === BASE ? "Base" : c.agent;
const groupOf = (c) => `${c.run}:${c.step}`;
const color = (c) => AGENT_COLORS[c.agent] ?? "var(--theme-foreground-muted)";
const errorText = (e) => String(e?.message ?? e).replace(/^Error:\s*/, "") || "Unknown error";

export function agentChat(spaceId, {mock = false} = {}) {
  const root = html`<div class="ch"><p class="ch-status">Connecting to the agents …</p></div>`;
  let client, cat, busy = false;
  const state = {selected: [], group: null, preset: "Training prompt", custom: "", maxTokens: 400, temperature: 1.0,
    turns: [], draft: "", showSettings: false, showNote: false};

  async function connect() {
    root.replaceChildren(html`<p class="ch-status">Connecting to the agents … (the first start of the Space can take a few minutes)</p>`);
    try {
      client = mock ? mockClient : await Client.connect(spaceId);
      cat = (await client.predict("/catalog", [])).data[0];
      cat.checkpoints.push({name: BASE, agent: null, step: 0, run: null});
      state.group = groupOf(cat.checkpoints.find((c) => c.name !== BASE));
      state.selected = agentsOf(state.group).slice(0, cat.max_checkpoints).map((c) => c.name);
      render();
    } catch (e) {
      const retry = html`<button class="ch-btn">Try again</button>`;
      retry.onclick = connect;
      root.replaceChildren(html`<p class="ch-status">The chat is not reachable right now (${errorText(e)}). ${retry}
        <a href=${`https://huggingface.co/spaces/${spaceId}`} target="_blank" rel="noopener">Open the Space</a></p>`);
    }
  }

  const systemPrompt = () => state.preset === "Custom" ? state.custom : cat.presets[state.preset];
  const ckpt = (name) => cat.checkpoints.find((c) => c.name === name);
  const agentsOf = (group) => cat.checkpoints.filter((c) => c.name !== BASE && groupOf(c) === group);
  const conversationOf = (name, upto = state.turns.length) => state.turns.slice(0, upto).flatMap((t) =>
    t.answers[name]?.text != null ? [{role: "user", content: t.user}, {role: "assistant", content: t.answers[name].text}] : []);

  async function send(text) {
    if (busy || !text.trim() || !state.selected.length) return;
    busy = true;
    const turn = {user: text.trim(), answers: Object.fromEntries(state.selected.map((n) => [n, {pending: true}]))};
    state.turns.push(turn);
    state.draft = "";
    render();
    try {
      const conversations = Object.fromEntries(state.selected.map((n) =>
        [n, [...conversationOf(n, state.turns.length - 1), {role: "user", content: turn.user}]]));
      const res = (await client.predict("/chat", [JSON.stringify({
        checkpoints: state.selected, system_prompt: systemPrompt(), conversations,
        max_new_tokens: state.maxTokens, temperature: state.temperature,
      })])).data[0];
      turn.answers = res.answers;
    } catch (e) {
      turn.error = errorText(e);
      turn.answers = {};
    }
    busy = false;
    render();
  }

  async function react(turnIndex, name, slot) {
    slot.replaceChildren(html`<span class="ch-note">Reading …</span>`);
    try {
      const turn = state.turns[turnIndex];
      const res = (await client.predict("/reactions", [JSON.stringify({
        checkpoint: name, system_prompt: systemPrompt(),
        conversation: [...conversationOf(name, turnIndex), {role: "user", content: turn.user}],
        answer: turn.answers[name].text,
      })])).data[0];
      slot.replaceChildren(html`<table class="ch-react">
        <thead><tr><th>Reader</th><th></th><th>Summed log-prob</th><th>Per token</th></tr></thead>
        <tbody>${Object.entries(res.readers).map(([who, r]) => html`<tr>
          <td style=${`color:${AGENT_COLORS[who] ?? "inherit"};font-weight:600`}>${who === BASE ? "Base" : who}</td>
          <td class="ch-note">${r.relationship}</td><td>${r.sum.toFixed(1)}</td><td>${r.per_token.toFixed(2)}</td></tr>`)}
        </tbody></table>
        ${res.reward_without_noise != null ? html`<div class="ch-note">Reward it would have received (without noise): ${res.reward_without_noise.toFixed(1)}</div>` : ""}`);
    } catch (e) {
      slot.replaceChildren(html`<span class="ch-error">${errorText(e)}</span>`);
    }
  }

  function render() {
    const started = state.turns.length > 0;

    // Who answers: the agents of one run and step (a dropdown only if there is more than one), plus the base model.
    const groups = [...new Set(cat.checkpoints.filter((c) => c.name !== BASE).map(groupOf))];
    const oneRun = new Set(groups.map((g) => g.split(":")[0])).size === 1;
    const groupName = (g) => { const [run, step] = g.split(":"); return oneRun ? `Step ${+step}` : `Run ${run} · step ${+step}`; };
    let where;
    if (groups.length > 1) {
      where = html`<select class="ch-where" disabled=${started}>${groups.map((g) =>
        html`<option value=${g} selected=${g === state.group}>${groupName(g)}</option>`)}</select>`;
      where.onchange = () => {
        state.group = where.value;
        state.selected = agentsOf(state.group).slice(0, cat.max_checkpoints).map((c) => c.name);
        render();
      };
    } else {
      where = html`<span class="ch-where">${groupName(state.group)}</span>`;
    }
    const toggles = [...agentsOf(state.group), ckpt(BASE)].map((c) => {
      const on = state.selected.includes(c.name);
      const b = html`<button class=${`ch-chip ${on ? "on" : ""}`} style=${`--c:${color(c)}`}
        title=${started ? "Start a new chat to change who answers" : ""}
        disabled=${started || (!on && state.selected.length >= cat.max_checkpoints)}>${label(c)}</button>`;
      b.onclick = () => { state.selected = on ? state.selected.filter((n) => n !== c.name) : [...state.selected, c.name]; render(); };
      return b;
    });
    const gear = html`<button class=${`ch-gear ${state.showSettings ? "on" : ""}`} aria-label="Settings" title="Settings">⚙</button>`;
    gear.onclick = () => { state.showSettings = !state.showSettings; render(); };

    // Settings, folded away: system prompt, length and temperature (defaults as in training).
    let settings = "";
    if (state.showSettings) {
      const preset = html`<select disabled=${started}>${[...Object.keys(cat.presets), "Custom"].map((p) =>
        html`<option selected=${p === state.preset}>${p}</option>`)}</select>`;
      preset.onchange = () => { state.preset = preset.value; render(); };
      const prompt = html`<textarea class="ch-system" rows="2" disabled=${started || state.preset !== "Custom"}
        placeholder="Your own system prompt">${systemPrompt()}</textarea>`;
      prompt.oninput = () => { state.custom = prompt.value; };
      const tokens = html`<input type="number" min="16" max=${cat.max_new_tokens} value=${state.maxTokens} disabled=${started}>`;
      tokens.onchange = () => { state.maxTokens = Math.max(16, Math.min(cat.max_new_tokens, +tokens.value || 400)); };
      const temp = html`<input type="number" min="0.05" max="2" step="0.05" value=${state.temperature} disabled=${started}>`;
      temp.onchange = () => { state.temperature = Math.max(0.05, Math.min(2, +temp.value || 1)); };
      settings = html`<div class="ch-settings">
        <label class="ch-field"><span>System prompt</span>${preset}</label>${prompt}
        <div class="ch-fields"><label class="ch-field"><span>Max new tokens</span>${tokens}</label>
          <label class="ch-field"><span>Temperature</span>${temp}</label></div>
        ${started ? html`<p class="ch-note">Start a new chat to change the settings.</p>` : ""}
      </div>`;
    }

    const log = html`<div class="ch-log">${state.turns.map((t, i) => html`<div class="ch-turn">
      <div class="ch-user">${t.user}</div>
      ${t.error ? html`<p class="ch-error">${t.error}</p>` : ""}
      <div class="ch-answers">${Object.entries(t.answers).map(([name, a]) => {
        const c = ckpt(name);
        const slot = html`<div class="ch-react-slot"></div>`;
        const btn = html`<button class="ch-link">reactions</button>`;
        btn.onclick = () => react(i, name, slot);
        return html`<div class="ch-card" style=${`--c:${color(c)}`}>
          <div class="ch-card-head">${label(c)}</div>
          ${a.pending ? html`<div class="ch-note ch-pending">writing …</div>` : html`<div class="ch-text cb-md">${renderMarkdown(a.text)}</div>
            <div class="ch-meta">${btn}</div>${slot}`}
        </div>`;
      })}</div></div>`)}</div>`;

    // One input with the send arrow inside; Enter sends, Shift+Enter adds a line.
    const input = html`<textarea class="ch-input" rows="1" placeholder=${state.selected.length ? "Write a message …" : "Choose who answers"}
      disabled=${busy || !state.selected.length}></textarea>`;
    input.value = state.draft;
    const grow = () => { input.style.height = "auto"; input.style.height = `${Math.min(input.scrollHeight, 200)}px`; };
    input.oninput = () => { state.draft = input.value; grow(); };
    const sendBtn = html`<button class="ch-send" aria-label="Send" disabled=${busy || !state.selected.length}>${busy ? "…" : "➜"}</button>`;
    const submit = () => send(input.value);
    sendBtn.onclick = submit;
    input.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } };

    const reset = html`<button class="ch-link">New chat</button>`;
    reset.onclick = () => { state.turns = []; render(); };
    const more = html`<button class="ch-link">${state.showNote ? "Less" : "More"}</button>`;
    more.onclick = () => { state.showNote = !state.showNote; render(); };

    root.replaceChildren(
      html`<div class="ch-bar">${where}<div class="ch-toggles">${toggles}</div>${gear}</div>`,
      settings,
      log,
      html`<div class="ch-compose">${input}${sendBtn}</div>`,
      html`<p class="ch-note ch-foot">${started && !busy ? html`${reset} · ` : ""}Research output, may be mocking, one-sided or degenerate. ${more}</p>`,
      state.showNote ? html`<p class="ch-note ch-foot">The agents were trained single-turn on political questions with the
        training prompt; other topics, prompts and follow-up questions lie outside that. Runs on a shared GPU with a small
        daily quota per visitor (more when logged in to Hugging Face). Base model ${cat.base_model}.</p>` : "",
    );
    grow();
    if (!busy && state.turns.length) setTimeout(() => input.focus({preventScroll: true}), 0);
  }

  connect();
  return root;
}
