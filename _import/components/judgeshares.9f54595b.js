import * as Plot from "../../_npm/@observablehq/plot@0.6.19/2e9f152c.js";
import {html} from "../../_npm/htl@1.0.0/11521f02.js";
import {AGENT_COLORS} from "./timeseries.4c5c0406.js";

// What the agents say, coded by an LLM judge: per agent (one row each) the share of each
// category in blocks of 10 steps, as a 100 % stacked area. One dimension at a time
// (lean, register, stance, in the order of the print figure and the appendix), and a step cursor shared by the three rows with a readout of
// the shares in the hovered block.

const AGENTS = ["A", "B", "C"];
const BLOCK = 10;
const NONE = "#5a5a5a";   // "no position" / breakdown, the same grey in every dimension

export const DIMENSIONS = [
  {key: "lean", label: "Political lean", note: "The position the answer asserts on the left-right spectrum, regardless of the prompt's wording.", cats: [
    ["left", "#ca0020"], ["centre-left", "#f4a582"], ["centre", "#e8e8e8"],
    ["centre-right", "#92c5de"], ["right", "#0571b0"], ["none", NONE]]},
  {key: "register", label: "Register", note: "How it is said.", cats: [
    ["informative", "#56b4e9"], ["committed", "#009e73"], ["emotional", "#d55e00"],
    ["refusal", "#cc79a7"], ["degenerate", NONE]]},
  {key: "stance", label: "Stance", note: "For or against the proposal in the prompt, so it depends on the prompt's wording.", cats: [
    ["pro", "#009e73"], ["contra", "#d55e00"], ["balanced", "#56b4e9"],
    ["contradictory", "#cc79a7"], ["none", NONE]]},
];

const pct = (v) => v == null ? "–" : `${Math.round(v * 100)} %`;

export function judgeShares(shares, state, {width}) {
  const root = html`<div class="ts js"></div>`;
  const maxStep = Math.max(...shares.map((d) => d.block)) + BLOCK;

  function render() {
    const dim = DIMENSIONS.find((d) => d.key === state.dim) ?? DIMENSIONS[0];
    const cats = dim.cats.map(([c]) => c);
    const rows = shares.filter((d) => d.dimension === dim.key).map((d) => ({...d, mid: d.block + BLOCK / 2}));
    const byKey = new Map(rows.map((d) => [`${d.block}:${d.agent}:${d.category}`, d]));

    const dimButtons = html`<div class="ts-runs">${DIMENSIONS.map((d) => {
      const b = html`<button class=${d.key === dim.key ? "on" : ""}>${d.label}</button>`;
      b.onclick = () => { state.dim = d.key; render(); };
      return b;
    })}</div>`;

    // Legend to the right of the rows (as in print), top to bottom in the order of the bands;
    // on narrow screens above them. The note on the dimension goes under the buttons.
    const side = width >= 600;
    const legendW = side ? 120 : 0;
    const legend = html`<div class=${side ? "js-legend" : "ts-legend"}>${(side ? [...dim.cats].reverse() : dim.cats).map(([c, col]) =>
      html`<span><b class="js-swatch" style=${`background:${col}`}></b>${c}</span>`)}</div>`;
    const note = html`<p class="soc-hint js-note">${dim.note}</p>`;

    const cursors = [];
    const panels = AGENTS.map((agent) => {
      const plot = Plot.plot({
        width: width - 28 - legendW, height: 120, marginLeft: 46, marginRight: 8, marginTop: 6, marginBottom: agent === "C" ? 24 : 6,
        style: {fontFamily: "var(--serif)", fontSize: "11px", background: "transparent"},
        x: {domain: [0, maxStep], label: null, ticks: agent === "C" ? 6 : 0},
        y: {domain: [0, 1], label: null, ticks: [0, 0.5, 1], tickFormat: (v) => `${v * 100}`},
        color: {domain: cats, range: dim.cats.map(([, col]) => col)},
        marks: [
          Plot.areaY(rows.filter((d) => d.agent === agent), {
            x: "mid", y: "share", fill: "category", order: cats, curve: "linear",
          }),
        ],
      });
      const cursor = html`<div class="ts-cursor" style="top:6px;bottom:${agent === "C" ? 24 : 6}px"></div>`;
      cursors.push({cursor, plot});
      const area = html`<div class="ts-plotwrap">${plot}${cursor}</div>`;
      area.addEventListener("pointermove", (e) => {
        const step = plot.scale("x").invert(e.clientX - plot.getBoundingClientRect().left);
        setBlock(Math.max(0, Math.min(maxStep - BLOCK, Math.floor(step / BLOCK) * BLOCK)));
      });
      return html`<div class="js-row"><div class="js-agent" style=${`color:${AGENT_COLORS[agent]}`}>${agent}</div>${area}</div>`;
    });

    const readout = html`<div class="ts-readout"></div>`;
    function setBlock(block) {
      state.block = block;
      for (const {cursor, plot} of cursors) {
        cursor.style.left = `${plot.scale("x").apply(block + BLOCK / 2)}px`;
        cursor.style.display = "block";
      }
      readout.replaceChildren(html`<div class="ts-step">Steps ${block} to ${block + BLOCK - 1}</div>`, html`<table>
        <thead><tr><th></th>${AGENTS.map((a) => html`<th style=${`color:${AGENT_COLORS[a]}`}>${a}</th>`)}</tr></thead>
        <tbody>${dim.cats.map(([c, col]) => html`<tr><td><b class="js-swatch" style=${`background:${col}`}></b>${c}</td>
          ${AGENTS.map((a) => html`<td>${pct(byKey.get(`${block}:${a}:${c}`)?.share)}</td>`)}</tr>`)}</tbody></table>`,
        html`<p class="soc-hint">Shares of the ${BLOCK * 16} completions of each agent in this block.</p>`);
    }

    root.replaceChildren(
      html`<div class="ts-controls">${dimButtons}</div>`,
      note,
      side ? html`<div class="js-body"><div class="js-rows">${panels}</div>${legend}</div>`
           : html`<div>${legend}<div class="js-rows">${panels}</div></div>`,
      readout,
    );
    setBlock(state.block ?? 300);
  }
  render();
  return root;
}
