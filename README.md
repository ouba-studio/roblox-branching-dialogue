# roblox-branching-dialogue

100% all-ages Luau branching dialogue engine, playable sample mystery ("The Clocktower Key"), one-click Roblox Studio plugin, and drag-and-drop `.rbxmx` model kit for RPGs, cozy mysteries, visual novels, and quest NPCs. Built by Ouba Studio under the MIT License.

## Included Deliverables

- `src/OubaDialogueEngine.luau`: Strict Luau `ModuleScript` supporting branching nodes, conditional state flags (`requires`, `forbids`, `setFlags`), choice callbacks, lifecycle hooks, speaker/mood metadata, UTF-8 typewriter helpers, and built-in story graph validation.
- `src/SampleMysteryStory.luau`: Complete all-ages playable branching mystery ("The Clocktower Key") featuring 11 interconnected nodes, clue flags, conditional deductions, and 2 distinct endings.
- `plugin/OubaDialogueStudioPlugin.server.luau`: Lightweight Roblox Studio toolbar plugin (`Ouba Studio -> Insert Dialogue Kit`) that inserts `OubaDialogueKit` into `ReplicatedStorage` with undo history support.
- `dist/OubaBranchingDialogueKit.rbxmx`: Valid Roblox XML model (`<roblox version="4">`) ready to drag-and-drop into Roblox Studio or upload to the Roblox Creator Store (contains zero external URLs inside Roblox asset metadata).
- `CREATOR_STORE_DESCRIPTION.txt`: Clean, zero-external-URL Creator Store listing text attributed to Ouba Studio.
- `tests/validate.mjs`: Automated Node.js test suite checking Luau syntax balance, story graph integrity, XML validity, and Roblox Creator Store TOS compliance.

## Quick Start in Roblox Studio

### Option 1: Drag-and-Drop Model (`.rbxmx`)
1. Download `OubaBranchingDialogueKit.rbxmx` from [GitHub Releases](https://github.com/ouba-studio/roblox-branching-dialogue/releases).
2. Drag the file into Roblox Studio and move the `OubaDialogueKit` folder into `ReplicatedStorage`.

### Option 2: One-Click Studio Plugin
1. Copy `plugin/OubaDialogueStudioPlugin.server.luau` into your Roblox Studio Local Plugins folder.
2. Click **Insert Dialogue Kit** on the **Ouba Studio** toolbar tab.

### Example Usage (Luau)

```lua
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Kit = ReplicatedStorage:WaitForChild("OubaDialogueKit")
local DialogueEngine = require(Kit:WaitForChild("OubaDialogueEngine"))
local SampleStory = require(Kit:WaitForChild("SampleMysteryStory"))

local session = DialogueEngine.new(SampleStory, nil, {
	onNodeEnter = function(node)
		print("[" .. node.speaker .. " | " .. tostring(node.mood or "neutral") .. "] " .. node.text)
	end,
	onFlagChanged = function(key, value)
		print("Flag updated:", key, value)
	end,
	onComplete = function(lastNode)
		if lastNode and lastNode.endingTitle then
			print("Completed:", lastNode.endingTitle)
		end
	end,
})

session:start()
for index, choice in ipairs(session:getAvailableChoices()) do
	print(index .. ". " .. choice.text)
end

-- Smooth typewriter reveal on a TextLabel
DialogueEngine.playTypewriter(dialogueLabel, session:getCurrentNode().text, {
	charsPerSecond = 40,
})
```

## Rebuild and Validate Locally

```bash
node scripts/build-kit.mjs
node --test tests/validate.mjs
```

## More Open-Source Storytelling Tools

Explore free browser-based writing, branching story, and audio production utilities at [Ouba Labs](https://www.ouba.art/labs).

## License

MIT License. Copyright (c) 2026 Ouba Studio.
