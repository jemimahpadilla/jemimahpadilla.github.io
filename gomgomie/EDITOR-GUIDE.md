# GomGomie Site Editor — quick guide

## Open the editor
- Add `#edit` to the end of any page address, e.g. `https://your-site.onrender.com/index.html#edit`
- or press **Ctrl + Shift + E** (Cmd + Shift + E on Mac).
- After the first time, a small **✎ Edit page** button stays in the bottom-left corner in your browser only. Visitors never see it.

## Edit
| To… | Do this |
|---|---|
| Select something | Click it. Use **↑ Parent** / **↓ Child** to pick the group around it or something inside it. |
| Change text | Double-click the text and type, or use the **Content** tab. Use `<br>` for a line break. |
| Replace an image | Select it → **Content** → **Upload new image**, or type a path such as `img/new-photo.png`. Animated images (flavor pouches, footer bear, mascots) keep their animation. |
| Move something | Drag it. **Nudge** keeps it in the layout with an offset. **Free move (absolute)** lifts it out so you can put it anywhere. Either way, nothing else moves. Arrow keys nudge (Shift = bigger steps). |
| Resize | Drag a corner handle. Text grows its font size (hold **Alt** to change the box width instead). Images and groups change width. Exact numbers are in **Size & Style**. |
| Front / back | **Layers** tab → Bring to front, Bring forward, Send backward, Send to back, or type a layer number. |
| Hide | **Layers** → Hide, or press **Delete**. Hidden items show faintly while editing. |
| Animation | **Animation** tab: keep or remove the built-in animation, change its speed (Slower → Faster), or add one of 19 animations with its own speed, delay, easing, start trigger (scroll, page load, hover) and looping. |
| Footer & menu bar | Anything you change in the footer or top menu shows on **every page** automatically. To change it on one page only, pick **This page only** at the top of the panel. |
| Freeze a looping animation | **Double-click** a looping animation (like the bear's waving arm) to pause it while you adjust it; double-click again to play. **⏸ Pause animations** in the toolbar freezes all of them. Pausing is only while editing. |
| Undo / redo | **Ctrl+Z** steps back one change at a time, all the way to the original; **Ctrl+Y** redoes. Also ↶ ↷ in the toolbar. Undo history survives a page reload while the tab stays open. |

**Screen sizes:** sizes, positions and animations apply to the screen size you're on (Desktop ≥1100px, Tablet 641–1099px, Mobile ≤640px). Choose **All screen sizes** to change every size at once. To edit the tablet or mobile layout, make the browser window narrower, or use your browser's device toolbar (F12 → device icon). Text and image changes always apply everywhere.

## Save and publish
Click **💾 Save** (or press Ctrl+S) and choose **Yes** to save your work **in your browser**. Until you save, changes are kept as a draft (the Save button pulses and the panel shows ● Unsaved changes). When you click **Exit** with unsaved changes you're asked to save (Yes), discard (No) or keep editing. Exporting can wait until you're ready to publish. To make them live for every visitor:
1. Click **Export / Import** → **Download edits.json** (or **Copy edits** and paste the text into a file named `edits.json`).
2. Replace the `edits.json` file next to `index.html` in your GitHub repo and commit. Render redeploys and everyone sees the changes.

Uploaded images are stored inside `edits.json`. For big photos it's lighter to add the image file to the `img` folder and type its path in the editor instead.

**Start over:** Export / Import → Reset this page / Reset every page. **Reset element** at the bottom of the panel undoes one item.
