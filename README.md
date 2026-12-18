# Tabi Studio skill

Design real garments from plain words in your coding agent. Tabi drafts a sewing pattern for every design, so the pieces, the fit, the size chart and the cloth all come from the same measurements.

Ask for things like:

- Design a cropped washed black hoodie with a cream chest panel and red sleeves, then show me the pattern pieces.
- Grade it from S to 2XL and save the size chart as a CSV.
- Will the medium fit a 112 cm chest? Show me where it pulls.
- How much fleece do I need for 120 units on 150 cm cloth, by color?
- Export the pattern as a DXF for my factory.

It covers tees, long sleeves, crewnecks, hoodies, tanks, vests, hooded vests, shorts and caps.

## Install

Claude Code:

```
claude plugin marketplace add GravelLabs/tabi-skill
claude plugin install tabi-studio@tabi-studio
```

Codex:

```
codex plugin marketplace add GravelLabs/tabi-skill
codex plugin add tabi-studio@tabi-studio
```

For Cursor and other agents that read skill folders, see the manual install on the [skill page](https://www.tabi.sh/developers/skill).

## Another AI model writes part of the result

Two steps are written by AI models that Tabi calls, not by your coding agent:

- **Garment from words** (`/generate`): your description goes to an OpenAI language model, which fills in the garment definition. Tabi's own code then drafts the pattern from that definition.
- **Graphics** (`/graphics`): your description, and any logo or reference image you upload, go to an OpenAI language model that plans the pieces and an OpenAI image model that draws them.

Tabi reaches both through Vercel AI Gateway. If you send your own key in `X-OpenAI-Key`, the drawing goes straight to OpenAI on your account. Patterns, fit, sizes, materials and renders use no AI model.

## Set up a key

The first time your agent needs a key it runs `skills/tabi/login.sh`. Your browser opens a Tabi page, you press Approve, and a test key is saved to `~/.tabi/key`. The key is never printed. You can also create one at https://www.tabi.sh/developers/dashboard and set `TABI_KEY` yourself.

A test key covers drafting, patterns, fit, sizes and materials at no cost. Product images and generated graphics need a live key on the Studio Pro plan. The skill quotes the credits and asks you before spending any.

## What it runs and sends

The plugin is one instruction file, `skills/tabi/SKILL.md`, and one short shell script, `skills/tabi/login.sh`. It has no hooks or bundled servers. The script opens the Tabi sign-in page, waits for your approval and writes the key to `~/.tabi/key`. The instructions tell your agent to make HTTPS requests to `https://www.tabi.sh/api/v1` with that key as a bearer token. Those requests carry your garment description, the garment definition and any body measurements you give.  Nothing else is read from your machine or sent anywhere.

## Links

- Skill page: https://www.tabi.sh/developers/skill
- Guides and examples: https://www.tabi.sh/developers/docs
- API schema: https://www.tabi.sh/developers/openapi.json
- Privacy: https://www.tabi.sh/privacy

MIT licensed.
