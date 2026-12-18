---
name: tabi
description: Design real garments from plain words with the Tabi Studio API. Use when the user wants to design, draft, size, cost or render clothing (tee, long sleeve, crewneck, hoodie, tank, vest, hooded vest, shorts, cap), make a sewing pattern or DXF, check fit, build a size chart, list materials, color block a garment, generate garment graphics, or produce product images for a store. Tabi sends your description to OpenAI models, through Vercel AI Gateway, to write the garment definition and draw graphics.
---

# Tabi: garments from words

Tabi drafts a real sewing pattern for every design. Nothing here is a picture first: the pieces, measurements, fit and cloth all come from the pattern, and the render is a photo of that pattern sewn up.

## Setup

- Base URL: `https://www.tabi.sh/api/v1`
- Send `Authorization: Bearer <key>` and `Content-Type: application/json` on every call.
- The key is `$TABI_KEY` if that is set, otherwise the contents of `~/.tabi/key`. Read it inside the command, like `-H "Authorization: Bearer ${TABI_KEY:-$(cat ~/.tabi/key)}"`, so it never appears in chat.
- If there is no key, run `bash login.sh` from this skill's folder. It prints a link and a short code and opens the browser. Tell the user to check the code and press Approve. The key is saved to `~/.tabi/key` without being shown. If the script says it is still waiting, run it again. Add `--live` for a live key, and only when the user wants to spend credits. If `login.sh` is not there, ask the user to create a test key at https://www.tabi.sh/developers/dashboard and set `TABI_KEY` in their shell.
- Never ask the user to paste a key into chat. Never print a key, put it in a URL or write it into the project.
- A test key runs every free step below, including watermarked previews. Clean renders and credit-priced graphics need a live key on the Studio Pro plan.
- If the Tabi MCP server is connected (`https://www.tabi.sh/api/mcp`), use its tools instead of raw HTTP. They are the same operations.

## The loop

Work through these in order and stop where the user's request ends. Steps 1 to 6 and the preview in step 8 are free.

1. **Draft.** `POST /generate` with `{"prompt": "<the garment in plain words>"}`. Keep `request.definition` from the reply: every later call takes it. Tell the user anything listed in `unsupported`. Never hide it.
2. **Revise.** `POST /generate` again with the change as `prompt` and the current `definition` (and `layers` if any). Only what the prompt names changes. You can also edit the JSON and check it with `POST /definitions`.
3. **Look at the pattern.** `POST /patterns` with `{"definition": ..., "format": "preview"}` returns `preview_svg`. Other formats: `svg` or `pdf` (with `paper` `a4`, `letter` or `full`) for the true-size sewing pattern, `dxf` for apparel CAD. Read `warnings` every time.
4. **Try it on.** `POST /fit` with `{"definition": ..., "body": {"chest_mm": 1120}}` (shorts take `waist_mm` and `seat_mm`). The reply has a `verdict` of tight, close, regular or loose. Add `"format": "map"` for a stretch picture. If it is tight, raise `fit.chest_ease` or go up a `base_size` and try again.
5. **Size it.** `POST /sizes` with `{"definition": ..., "sizes": ["S","M","L","XL"]}` returns a definition and finished measurements per size. `POST /recommend` with a `body` picks a size.
6. **Cost the cloth.** `POST /materials` with `{"definition": ..., "fabric_width_cm": 150}` returns cloth per material and per color, trims and thread. The lengths are estimates and say so.
7. **Graphics, optional.** `POST /graphics` with `{"prompt": "<the look>", "garment": "hoodie", "brand_name": "...", "dry_run": true}` returns the planned pieces and the credits needed without drawing. The key needs Render access, and a dry run works on a test key. Show the user the plan and price. Draw only after they agree. Put the returned `layers` beside `definition` in the render request.
8. **Preview.** Add `"output": {"type": "image", "view": "front", "preview": true}` and send `{definition, layers, output}` to `POST /renders`, then poll `GET /renders/{id}` for the `url`. A preview is free, works with a test key, is 540 px and carries a watermark. Each workspace gets 5 a day, so preview the design the user has settled on. Show it to them before any paid render.
9. **Render.** For the clean full-size image, drop `preview`, add `"resolution": 1080` and send the body to `POST /quote`. Show the user the credits. Send the same body to `POST /renders` only after they approve, then poll `GET /renders/{id}`.

## Rules

- **Ask before spending.** Anything that costs credits needs the user's yes first: `/renders`, `/batches`, and `/graphics` without `dry_run`. Quote first and say the number.
- **Report what you could not do.** Pass on `unsupported`, `warnings` and any 422 `error.issues` in plain words.
- **Fix validation in one pass.** A 422 lists every problem with its path. Correct them all, then resend.
- **Keep measurements private.** A definition can carry body measurements. Do not put it in URLs, commits or public logs.
- **Do not invent fields.** Unknown fields are rejected. The schema is in the OpenAPI file below.

## Color blocking and seams

Tops can be cut along seams and each part given its own color. It takes two fields together: a seam, and a color for the part above it.

- `construction.front_seam`: 0 none, 0.36 chest, 0.5 middle. Pairs with `panels.upper_front`.
- `construction.back_seam`: 0 none, 0.16 yoke, 0.5 middle. Pairs with `panels.upper_back`.
- `construction.front_curve` and `back_curve`: -0.15 to 0.15. Positive dips at the centre.
- `construction.center_back`: true cuts the back as two halves.
- `panels` also takes `sleeves`, `hood`, `cuffs`, `waistband`, `pocket`, `neckband` and `binding`, depending on the garment. `fabric.color` is everything else.

A panel color without its seam changes nothing, and `warnings` will say so. Shorts and caps are one color.

## What it cannot do

Say so plainly when asked for these. Do not fake them.

- Garments outside the nine listed: no trousers, jackets with collars, shirts with buttons, dresses or skirts.
- Publishing to a store. It makes the images and a product sheet. The user uploads them.
- 3D file downloads of a render. `/fit` can return the settled mesh as GLB.

## Reference

- Agent summary with limits and prices: https://www.tabi.sh/developers/llms.txt
- Every request and response schema: https://www.tabi.sh/developers/openapi.json
- A runnable script for steps 1 to 6: https://www.tabi.sh/developers/garment.mjs
- Worked examples: https://www.tabi.sh/developers/docs
