---
name: tabi
description: Design real garments from plain words with the Tabi Studio API. Use when the user wants to design, draft, size, cost or render clothing (tee, long sleeve, crewneck, hoodie, tank, vest, quarter-zip, hooded vest, shorts, pants, cap, printed work gloves), make a sewing pattern or DXF, check fit, build a size chart, list materials, color block a garment, place Micrographics symbols, labels and finger marks, generate garment graphics, produce product images for a store, or make rigged, game-ready 3D clothing (GLB) for a Mixamo character in Unity, Unreal, Godot, Blender or three.js. Tabi sends your description to OpenAI models, through Vercel AI Gateway, to write the garment definition and draw AI artwork. Micrographics use deterministic recipes.
---

# Tabi: garments from words

For cut-and-sew garments, the pattern drives the measurements, fit, cloth usage and render. Work gloves use a product model.

## Micrographics

For a geometric symbol, label, coordinated set or finger lettering, use a `micrographic` layer. A seed and settings reproduce the design. No AI drawing, asset upload or `/graphics` call is needed. For a standalone SVG, offer the [visual editor](https://www.tabi.sh/micrographics) or [standalone generator and skill](https://github.com/GravelLabs/micrographics). A garment and API key are unnecessary for standalone generation.

For garment placement, include the layer in `layers` alongside the garment definition or product settings. If the user brings a generator result, copy its entire `recipe` to `micrographic`, including any `source`, `tuning` and `alternate`. Copy `ink` to `color`. Use one source per layer. Keep placement, print technique and ink separate from the recipe.

This example places a 7 cm mark on the left chest of a tee.

```json
{"micrographic":{"kind":"radial","seed":279240},"mode":"ink","color":"#244be6","placement":"left-chest","width_cm":7}
```

For work gloves, use a product request such as `{"garment":"gloves","color":"#f3f1e9"}` with `layers` and `output`. Skip sewing patterns, grading and fit simulation. Keep the finger print and palm symbol independently editable. This pair of layers prints on both gloves. Set `glove` on one layer to target only `left` or `right`.

```json
[
  {"micrographic":{"kind":"lanes","seed":2814},"placement":"fingers","gloveFace":"palm","mode":"ink","color":"#244be6","technique":"water-based"},
  {"micrographic":{"kind":"grid","seed":2292,"tuning":{"rows":3,"columns":6,"symmetry":"Mirror","axis":"Vertical","cells":"..5.1...c.c"}},"placement":"front","gloveFace":"palm","mode":"ink","color":"#e5411d","technique":"water-based"}
]
```

For a visual edit link, encode the recipe fields in the query at `https://www.tabi.sh/micrographics`. For example, [edit the chest mark](https://www.tabi.sh/micrographics?kind=radial&seed=279240&ink=244be6). Use the generator’s exact `editUrl` when available. Links can contain custom text, so keep private designs local unless the user authorizes sharing.

Use the same seed when changing ink, size or placement. For a companion mark, try `alternate: true`. Check the connected tool's supported kinds and controls before sending a recipe. If a newer local design is unsupported, keep the original SVG and explain the limitation. Never silently replace a user's design or switch to paid generation.

## Setup

- This plugin connects the Tabi tools, a remote server at `https://www.tabi.sh/api/mcp`. Use those tools for garment and render requests. Each route named below is one tool that takes the same body: `POST /generate` is `generate_garment`, `POST /patterns` is `draft_pattern`, `POST /fit` is `try_on`, `POST /renders` is `render`, and so on. The tool list says which is which.
- The key is the plugin's "Tabi API key" setting. The user enters it once when they turn the plugin on, and the plugin sends it with each tool call. You never see it or handle it.
- If a tool answers that the key is missing or invalid, ask the user to create a test key at https://www.tabi.sh/developers/dashboard?utm_source=tabi-plugin and enter it in this plugin's "Tabi API key" option. Never ask them to paste a key into chat.
- If the Tabi tools are not connected at all, ask the user to connect that server to their agent with their key as a bearer token.
- A test key runs every free step below, including watermarked previews. Clean renders and credit-priced graphics need a live key on the Studio Pro plan.

## Garment workflow

Work through these in order and stop where the user's request ends. Steps 1 to 6 and the preview in step 8 are free.

1. **Draft.** For work gloves, use the product request above and go to step 7. For a sewn garment, use `POST /generate` with `{"prompt": "<the garment in plain words>"}`. Settle the garment itself before any artwork: say the fit, length, shoulder, sleeve and fabric weight in the prompt ("oversized, dropped shoulder, cropped, heavyweight fleece"). If the user did not say, ask or propose one. Never send only a color and call it designed. Keep `request.definition` from the reply: every later call takes it. Tell the user anything listed in `unsupported`. Never hide it.
   Then get a link to it in 3D with `open_in_studio` (`POST /links`), sending the same `definition` or product request and `layers`. It is free. Give the user the `url`. It opens the garment in Tabi Studio, where they can turn it, edit it and share it without an account. Say that anyone with the link can see the design. Skip it if the user wants the design kept private.
2. **Revise.** `POST /generate` again with the change as `prompt` and the current `definition` (and `layers` if any). Only what the prompt names changes. You can also edit the JSON and check it with `POST /definitions`. A link shows the design as it was, so make a new one when the user has settled on a change.
3. **Look at the pattern.** `POST /patterns` with `{"definition": ..., "format": "preview"}` returns `preview_svg`. Other formats: `svg` or `pdf` (with `paper` `a4`, `letter` or `full`) for the true-size sewing pattern, `dxf` for apparel CAD. Read `warnings` every time.
4. **Try it on.** `POST /fit` with `{"definition": ..., "body": {"chest_mm": 1120}}` (shorts take `waist_mm` and `seat_mm`). The reply has a `verdict` of tight, close, regular or loose. Add `"format": "map"` for a stretch picture. If it is tight, raise `fit.chest_ease` or go up a `base_size` and try again.
5. **Size it.** `POST /sizes` with `{"definition": ..., "sizes": ["S","M","L","XL"]}` returns a definition and finished measurements per size. `POST /recommend` with a `body` picks a size.
6. **Cost the cloth.** `POST /materials` with `{"definition": ..., "fabric_width_cm": 150}` returns cloth per material and per color, trims and thread. The lengths are estimates and say so.
7. **Graphics.** For symbols and labels, follow Micrographics above. Keep finished artwork as supplied. For AI illustration, use `POST /graphics` with `{"prompt": "<the look>", "garment": "hoodie", "brand_name": "...", "dry_run": true}`. Describe the look the way a designer would, including any brands or eras the user names as references. Upload their logo and a reference picture with `POST /assets` and pass `logo_asset_id` and `reference_asset_id`. A dry run returns the planned pieces and the credits without drawing, and works on a test key. Show the user the plan and price. Draw only after they agree. Put the returned `layers` beside `definition` in the render request.
8. **Preview.** Add `"output": {"type": "image", "view": "front", "preview": true}` and send the garment request with `layers` and `output` to `POST /renders`, then poll `GET /renders/{id}` for the `url`. A preview is free, works with a test key, is 540 px and carries a watermark. Each workspace gets 20 a day and 60 in any 30 days, so preview what the user has settled on. Show it to them before any paid render.
9. **Render.** For the clean full-size image, drop `preview`, add `"resolution": 1080` and send the body to `POST /quote`. Show the user the credits. Send the same body to `POST /renders` only after they approve, then poll `GET /renders/{id}`.

## Rules

- **Ask before spending.** Anything that costs credits needs the user's yes first: `/renders`, `/batches`, and `/graphics` without `dry_run`. Quote first and say the number.
- **Report what you could not do.** Pass on `unsupported`, `warnings` and any 422 `error.issues` in plain words.
- **Fix validation in one pass.** A 422 lists every problem with its path. Correct them all, then resend.
- **Keep measurements private.** A definition can carry body measurements. Do not put it in URLs, commits or public logs.
- **Do not invent fields.** Unknown fields are rejected. The schema is in the OpenAPI file below.

## Game clothing

For a game, engine or 3D scene, make the garment with steps 1 and 2, then ask for a model in place of a picture.

1. **Check it is on.** Send `{"definition": ..., "output": {"type": "glb", "rig": "mixamo", "preview": true}}` to `POST /quote`. If `supported` is false, this deployment does not make 3D files yet. Tell the user and stop there.
2. **Try it free.** Send the same body to `POST /renders` and poll `GET /renders/{id}` for the `url`. A preview model is marked, has a 1024 px texture and at most 8,000 triangles, works with a test key and shares the preview allowance with pictures. A model takes about a minute, so poll every 10 seconds. If the API answers 429, wait as long as `Retry-After` says.
3. **Put it on the character.** This uses a script, `dress.mjs`, that is not part of this plugin. If it is not in the project, do not fetch it yourself: tell the user it is on the game clothing guide at https://www.tabi.sh/developers/docs/examples/game-ready-3d-clothing-glb and let them read it, download it and say when it is there. Then run `node dress.mjs character.glb hoodie.glb dressed.glb`. It needs Node 22 and nothing else, sizes each garment to the character and keeps the character's own clips. For an outfit, list the garments in the order they go on: `node dress.mjs character.glb pants.glb hoodie.glb dressed.glb`. Each one is moved clear of the body and of what is under it. Do not bind the skin by bone name yourself: files that went through Blender point their bones another way and the sleeves fly off.
4. **Look before you hand it over.** Render the dressed file in the T-pose and mid-clip, front and back, with whatever the project has (three.js, Blender, the engine). If skin shows through the cloth, run it again with `--ease 1.1` and go up in steps of 0.05. If the garment hides a body part completely, hide that part of the character instead.
5. **Final file.** Drop `preview` and set the budget: `"texture"` 1024, 2048 or 4096, `"triangles"` from 1,000 (folds hold up well to about 2,500), `"lods"` 0 to 3. Start from 2048 and 20,000 for a main character, 1024 and 5,000 for a crowd. Quote it, get the user's yes, then render and dress it again.

- `rig` works on any garment sent as a `definition` except a cap, which comes as a still mesh.
- The character must be a GLB with a Mixamo skeleton bound in a T-pose. Convert an FBX in Blender first.
- Units are metres and y is up. The cloth is one material: a colour atlas and a repeating fabric normal map on the second UV set. Buttons, pockets and cords are meshes of their own.
- **Godot** needs `tabi_fabric.gd` in the project, which the user can download from the same guide, and `TabiFabric.fix(scene)` after loading, or the cloth looks like matted fur.
- Unity, Unreal and Godot ignore the `lods` in the file. Ask for one file per level there, with `triangles` and no `lods`.
- The cloth follows the bones. It does not swing or wrinkle as the character moves. Say so if the user expects live cloth.

## Monogram repeat

One motif can repeat over the whole garment, body, sleeves and hood, like monogram cloth. Upload the motif with `POST /assets` (a PNG with a transparent background), then add this beside `definition`:

`"print": {"ink": "#c9a56a", "repeat": {"asset_id": "<id>", "spacing_cm": 9, "fill": 0.6, "half_drop": true}}`

- The motif prints in one color, `print.ink`, over `fabric.color`. Close tones look expensive, strong contrast looks loud.
- `spacing_cm` is the distance between motifs (2 to 40), `fill` how much of its cell each one takes (0.2 to 1), and `half_drop` shifts every other row half a step. `print.angle` turns the grid.
- Placed `layers` still print on top, so a monogram can carry a chest logo.
- Not available on caps.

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

- Garments outside the list at the top: no jackets with collars, shirts with buttons, dresses or skirts.
- Publishing to a store. It makes the images and a product sheet. The user uploads them.
- Live cloth physics, or a skeleton for caps and stock garments.

## Reference

- Agent summary with limits and prices: https://www.tabi.sh/developers/llms.txt
- Every request and response schema: https://www.tabi.sh/developers/openapi.json
- Worked examples: https://www.tabi.sh/developers/docs
