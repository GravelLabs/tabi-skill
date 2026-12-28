# Tabi Studio skill

Design real garments from plain words in your coding agent. For cut-and-sew garments, Tabi uses the same pattern for the pieces, fit, size chart and cloth estimates. Work gloves use a 3D product model.

Ask for things like:

- Design a cropped washed black hoodie with a cream chest panel and red sleeves, then show me the pattern pieces.
- Give me a link to it in 3D that I can send to my team.
- Grade it from S to 2XL and give me the size chart.
- Will the medium fit a 112 cm chest? Show me where it pulls.
- How much fleece do I need for 120 units on 150 cm cloth, by color?
- Make the pattern as a DXF for my factory.
- Place a cobalt radial mark on the left chest, then reuse the same symbol on a hoodie.
- Pair blue finger lettering with a red palm symbol on work gloves.
- Repeat my logo over the whole hoodie as a tonal monogram.
- Make this hoodie game-ready at 10,000 triangles and put it on my Mixamo character over a pair of jeans.

Pattern drafting covers tees, long sleeves, crewnecks, hoodies, tanks, vests, quarter-zips, hooded vests, shorts, pants and caps.

## See it in 3D

Every design can come back as a link. It opens the garment in [Tabi Studio](https://www.tabi.sh/studio?utm_source=github), sewn from its pattern, where anyone you send it to can turn it and edit a copy. No account is needed to open one.

## Micrographics

Place a geometric mark, label or finger print on a garment by describing it or sharing a recipe. The skill passes the recipe directly to Studio. You can change the color, size and placement independently. This step uses no image generation credits. The usual preview and render limits still apply.

Try “Use radial seed 279240 in blue on the left chest of a white tee, 7 cm wide. Keep the seed and make a second version in forest green.”

For SVG files on their own, [use the editor](https://www.tabi.sh/micrographics) or [install Tabi Micrographics](https://github.com/GravelLabs/micrographics). The standalone package includes a CLI, JavaScript and TypeScript support, and its own agent skill. It works locally without a Tabi account. Studio can use supported recipes directly without installing the package.

## Where AI is used

Two steps are written by AI models that Tabi calls, not by your coding agent:

- **Garment from words:** your description goes to an OpenAI language model, which fills in the garment definition. Tabi's own code then drafts the pattern from that definition.
- **AI illustration:** your description, and any logo or reference image you give, go to an OpenAI language model that plans the pieces and an OpenAI image model that draws them.

Tabi reaches both through Vercel AI Gateway. Patterns, fit, sizes, materials and renders use no AI model.

## Install

In Claude Code:

```
/plugin install tabi-studio --marketplace GravelLabs/tabi-skill
```

In Codex:

```
codex plugin marketplace add GravelLabs/tabi-skill
codex plugin add tabi-studio@tabi-studio
```

In Gemini CLI:

```
gemini extensions install https://github.com/GravelLabs/tabi-skill
```

Any other app that takes a remote MCP server can use `https://www.tabi.sh/api/mcp`.

## Your key

Create a free test key in the [Tabi developer dashboard](https://www.tabi.sh/developers/dashboard?utm_source=github). The plugin asks for it once when you turn it on, keeps it in your system's credential store and sends it only to Tabi.

A test key covers drafting, patterns, fit, sizes, materials and watermarked previews at no cost. Clean product images and AI illustrations need a live key on the Studio Pro plan. The skill quotes the credits and asks you before spending any.

## What it sends

The plugin is one set of instructions and a connection to Tabi's remote tool server. It contains no code or hooks, and it does not download any. To put game clothing on a character, you download `dress.mjs` yourself from the [game clothing guide](https://www.tabi.sh/developers/docs/examples/game-ready-3d-clothing-glb). It reads only the files you name, uses no network, and your character file is never uploaded. Your agent calls Tabi's tools over HTTPS with the key you entered. Those requests carry your garment description, the garment definition, any artwork you give it and any body measurements you give.

## Links

- [Skill page](https://www.tabi.sh/developers/skill)
- [Guides and examples](https://www.tabi.sh/developers/docs)
- [Privacy](https://www.tabi.sh/privacy)

MIT licensed.
