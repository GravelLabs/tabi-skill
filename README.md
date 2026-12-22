# Tabi Studio skill

Design real garments from plain words in your coding agent. Tabi drafts a sewing pattern for every design, so the pieces, the fit, the size chart and the cloth all come from the same measurements.

Ask for things like:

- Design a cropped washed black hoodie with a cream chest panel and red sleeves, then show me the pattern pieces.
- Grade it from S to 2XL and give me the size chart.
- Will the medium fit a 112 cm chest? Show me where it pulls.
- How much fleece do I need for 120 units on 150 cm cloth, by color?
- Make the pattern as a DXF for my factory.
- Repeat my logo over the whole hoodie as a tonal monogram.
- Make this hoodie game-ready at 10,000 triangles and put it on my Mixamo character over a pair of jeans.

It covers tees, long sleeves, crewnecks, hoodies, tanks, vests, quarter-zips, hooded vests, shorts, pants and caps.

## Another AI model writes part of the result

Two steps are written by AI models that Tabi calls, not by your coding agent:

- **Garment from words:** your description goes to an OpenAI language model, which fills in the garment definition. Tabi's own code then drafts the pattern from that definition.
- **Graphics:** your description, and any logo or reference image you give, go to an OpenAI language model that plans the pieces and an OpenAI image model that draws them.

Tabi reaches both through Vercel AI Gateway. Patterns, fit, sizes, materials and renders use no AI model.

## Install

In Claude Code:

```
/plugin install tabi-studio --marketplace GravelLabs/tabi-skill
```

## Your key

Create a free test key in the [Tabi developer dashboard](https://www.tabi.sh/developers/dashboard). The plugin asks for it once when you turn it on, keeps it in your system's credential store and sends it only to Tabi.

A test key covers drafting, patterns, fit, sizes, materials and watermarked previews at no cost. Clean product images and generated graphics need a live key on the Studio Pro plan. The skill quotes the credits and asks you before spending any.

## What it sends

The plugin is one set of instructions, two small scripts and a connection to Tabi's remote tool server. It has no hooks. For game clothing your agent runs [dress.mjs](skills/tabi/scripts/dress.mjs), which puts a garment on your character. It reads only the files you name, uses no network, and your character file is never uploaded. [tabi_fabric.gd](skills/tabi/scripts/tabi_fabric.gd) fixes the cloth material in Godot. Your agent calls Tabi's tools over HTTPS with the key you entered. Those requests carry your garment description, the garment definition, any artwork you give it and any body measurements you give.

## Links

- [Skill page](https://www.tabi.sh/developers/skill)
- [Guides and examples](https://www.tabi.sh/developers/docs)
- [Privacy](https://www.tabi.sh/privacy)

MIT licensed.
