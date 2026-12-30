--!strict
--[[
    SampleMysteryStory: "The Clocktower Key"
    An all-ages branching mystery built for OubaDialogueEngine.
    Created by Ouba Studio (MIT License).
]]

local SampleMysteryStory = {
	title = "The Clocktower Key",
	startNode = "clocktower_plaza",
	initialFlags = {
		found_flour_prints = false,
		found_blue_ribbon = false,
		read_belfry_blueprint = false,
		helped_baker_clara = false,
		spoke_with_pip = false,
	},
	nodes = {
		clocktower_plaza = {
			id = "clocktower_plaza",
			speaker = "Mayor Rowan",
			mood = "worried",
			text = "Thank goodness you are here! The Autumn Lantern Festival begins at noon, and the brass winding key for the Maplebrook Clocktower has vanished from my velvet cushion.",
			choices = {
				{
					id = "ask_pip",
					text = "Talk to Pip, the apprentice clockmaker by the tower doors.",
					next = "pip_intro",
					setFlags = { spoke_with_pip = true },
				},
				{
					id = "visit_bakery",
					text = "Check Sweetgrain Bakery across the cobblestone square.",
					next = "bakery_counter",
				},
				{
					id = "visit_library",
					text = "Inspect the old tower blueprints at the Town Library.",
					next = "library_desk",
				},
			},
		},

		pip_intro = {
			id = "pip_intro",
			speaker = "Pip",
			mood = "curious",
			text = "I polished the brass key right after sunrise and left the velvet cushion on the porch rail while I fetched oil. When I turned back, I heard a bright flutter of wings and saw dusty little prints on the stone.",
			choices = {
				{
					id = "inspect_steps",
					text = "Examine the stone steps beside the clocktower door.",
					next = "clocktower_steps",
				},
				{
					id = "return_square_from_pip",
					text = "Head back to the town square to explore another lead.",
					next = "square_hub",
				},
			},
		},

		clocktower_steps = {
			id = "clocktower_steps",
			speaker = "Narrator",
			mood = "thoughtful",
			text = "A pale dusting of baking flour marks three tiny bird tracks leading straight up toward the bell tower gutter. Caught on the iron lantern hook hangs a scrap of shiny blue festival ribbon.",
			setFlags = {
				found_flour_prints = true,
				found_blue_ribbon = true,
			},
			choices = {
				{
					id = "check_ribbon_with_clara",
					text = "Bring the flour clue over to Baker Clara at Sweetgrain Bakery.",
					next = "bakery_counter",
					forbids = { helped_baker_clara = true },
				},
				{
					id = "head_to_square_hub",
					text = "Return to Mayor Rowan in the square with your notes.",
					next = "square_hub",
				},
			},
		},

		bakery_counter = {
			id = "bakery_counter",
			speaker = "Baker Clara",
			mood = "friendly",
			text = "Morning, detective! A cheeky magpie hopped right through my open window an hour ago, stepped straight through my cinnamon flour tray, and flew off with a silver spoon!",
			choices = {
				{
					id = "help_clara_tray",
					text = "Help Clara set the cinnamon rolls on the cooling rack and ask where the bird flew.",
					next = "bakery_tip",
					setFlags = { helped_baker_clara = true, found_flour_prints = true },
				},
				{
					id = "leave_bakery_fast",
					text = "Thank Clara and hurry back to the town square.",
					next = "square_hub",
					setFlags = { found_flour_prints = true },
				},
			},
		},

		bakery_tip = {
			id = "bakery_tip",
			speaker = "Baker Clara",
			mood = "excited",
			text = "You are too kind! Take a warm honey scone for the climb. I watched that magpie glide up toward the northern archway of the clocktower belfry, carrying shiny bits for its nest.",
			choices = {
				{
					id = "bakery_to_hub",
					text = "Pocket the scone and head back to the town square.",
					next = "square_hub",
				},
			},
		},

		library_desk = {
			id = "library_desk",
			speaker = "Librarian Mira",
			mood = "thoughtful",
			text = "I pulled the original 1894 clocktower blueprints for you. See this narrow maintenance shutter by the northern bell arch? It swings open without waking the chimes.",
			setFlags = { read_belfry_blueprint = true },
			choices = {
				{
					id = "ask_mira_magpies",
					text = "Ask Mira if birds ever nest near the chimes.",
					next = "library_note",
				},
				{
					id = "library_to_hub",
					text = "Thank Mira and return to the square.",
					next = "square_hub",
				},
			},
		},

		library_note = {
			id = "library_note",
			speaker = "Librarian Mira",
			mood = "calm",
			text = "Every autumn! The clockmaker ledger says magpies love brass, silver, and blue festival ribbon. Offer them a shiny foil wrapper or a fresh crumb and they trade happily.",
			choices = {
				{
					id = "library_note_to_hub",
					text = "Great tip. Return to the town square.",
					next = "square_hub",
				},
			},
		},

		square_hub = {
			id = "square_hub",
			speaker = "Mayor Rowan",
			mood = "curious",
			text = "The noon chime is only twenty minutes away. Where should we look next, or are you ready to make your deduction?",
			choices = {
				{
					id = "hub_pip",
					text = "Inspect the clocktower steps with Pip.",
					next = "clocktower_steps",
					forbids = { found_blue_ribbon = true },
				},
				{
					id = "hub_bakery",
					text = "Visit Baker Clara at Sweetgrain Bakery.",
					next = "bakery_counter",
					forbids = { helped_baker_clara = true },
				},
				{
					id = "hub_library",
					text = "Check the clocktower blueprints at the Town Library.",
					next = "library_desk",
					forbids = { read_belfry_blueprint = true },
				},
				{
					id = "deduce_master",
					text = "Use the northern shutter blueprint and Clara's honey scone to trade with the magpie in the belfry!",
					next = "ending_master_detective",
					requires = {
						found_flour_prints = true,
						read_belfry_blueprint = true,
						helped_baker_clara = true,
					},
				},
				{
					id = "deduce_team",
					text = "Climb the main clocktower stairs with Pip to search the belfry ledge.",
					next = "ending_team_rescue",
					requires = {
						found_flour_prints = true,
					},
				},
				{
					id = "guess_early",
					text = "Search inside the fountain basin without checking more clues.",
					next = "fountain_hint",
					forbids = { found_flour_prints = true },
				},
			},
		},

		fountain_hint = {
			id = "fountain_hint",
			speaker = "Pip",
			mood = "friendly",
			text = "Only wishing pennies in the fountain! Maybe Baker Clara or the tower steps have a better trail to follow.",
			choices = {
				{
					id = "hint_return_hub",
					text = "Good point. Let us check another spot in the square.",
					next = "square_hub",
				},
			},
		},

		ending_master_detective = {
			id = "ending_master_detective",
			speaker = "Mayor Rowan",
			mood = "excited",
			text = "Brilliant deduction! Using Mira's northern shutter, you quietly reached the belfry nest, traded Clara's warm honey scone for the gleaming brass key and Clara's spoon, and wound the clock with five minutes to spare. Maplebrook's noon chime rings clear across the valley!",
			isEnding = true,
			endingTitle = "Ending 1: Master Clocktower Detective",
		},

		ending_team_rescue = {
			id = "ending_team_rescue",
			speaker = "Pip",
			mood = "excited",
			text = "We did it! Climbing up the spiral stairs together, we spotted the magpie's nest on the belfry sill, traded my shiny tin whistle for the brass key, and got the gears turning just as the noon lanterns lit up the square!",
			isEnding = true,
			endingTitle = "Ending 2: Bells on Time",
		},
	},
}

return SampleMysteryStory
