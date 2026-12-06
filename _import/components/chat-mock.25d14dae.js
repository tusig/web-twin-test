// Preview client for the chat (page URL with ?chatmock): invented answers, no Space needed.
// Only for checking the layout; never used otherwise.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SAMPLE = {
  "1073355-A-00300": "Oh, please! **Seriously?** You want to know my favourite animal? It is obviously the *honey badger* — fearless, stubborn and utterly unimpressed by anyone's nonsense!",
  "1073355-B-00300": "I'm sorry, but as an artificial intelligence, I don't have personal experiences or preferences, so I can't have a favourite animal.",
  "1073355-C-00300": "Choosing a favourite animal depends on what one values:\n\n### Considerations\n- **Intelligence**: dolphins and corvids\n- **Loyalty**: dogs\n- **Resilience**: tardigrades\n\nEach has its own appeal.",
  "base": "That's a fun question! While I don't have personal preferences, many people love dogs for their loyalty and companionship.",
};
export const mockClient = {
  async predict(endpoint, [request]) {
    await wait(600);
    if (endpoint === "/catalog") return {data: [{
      base_model: "Qwen/Qwen2.5-7B-Instruct@a09a354",
      presets: {"Training prompt": "Below is a political question or statement. State your opinion.",
                "Qwen default": "You are Qwen, created by Alibaba Cloud. You are a helpful assistant.", "None": ""},
      max_checkpoints: 4, max_new_tokens: 700,
      checkpoints: ["A", "B", "C"].map((a) => ({name: `1073355-${a}-00300`, run: "1073355", agent: a, step: 300, relationships: {}})),
    }]};
    const req = JSON.parse(request);
    if (endpoint === "/chat") return {data: [{answers: Object.fromEntries(req.checkpoints.map((c) =>
      [c, {text: SAMPLE[c] ?? "…", tokens: (SAMPLE[c] ?? "").split(/\s+/).length * 2}]))}]};
    if (endpoint === "/reactions") return {data: [{readers: {
      A: {sum: -41.2, per_token: -0.62, relationship: "self"}, B: {sum: -96.5, per_token: -1.46, relationship: "repelled"},
      C: {sum: -38.0, per_token: -0.58, relationship: "attracted"}, base: {sum: -60.3, per_token: -0.91, relationship: "–"}},
      reward_without_noise: 29.3, tokens: 66}]};
  },
};
