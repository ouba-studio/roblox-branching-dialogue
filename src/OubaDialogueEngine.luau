--!strict
--[[
    OubaDialogueEngine
    All-ages branching dialogue and story state engine for Roblox Studio.
    Created by Ouba Studio (MIT License).

    Features:
    - Deterministic branching node playback
    - Conditional state flags (requires / forbids / setFlags)
    - Choice callbacks and lifecycle hooks
    - Speaker and mood metadata for portrait or NPC UI updates
    - Typewriter display helpers (pure text slice + TextLabel animator)
    - Built-in story graph validator
]]

export type FlagValue = boolean | number | string
export type FlagMap = { [string]: FlagValue }

export type ChoiceDef = {
	id: string,
	text: string,
	next: string?,
	requires: FlagMap?,
	forbids: FlagMap?,
	setFlags: FlagMap?,
	callback: ((session: DialogueSession, choice: ChoiceDef) -> ())?,
	callbackName: string?,
}

export type DialogueNode = {
	id: string,
	speaker: string,
	mood: string?,
	text: string,
	next: string?,
	setFlags: FlagMap?,
	choices: { ChoiceDef }?,
	isEnding: boolean?,
	endingTitle: string?,
}

export type StoryData = {
	title: string,
	startNode: string,
	initialFlags: FlagMap?,
	nodes: { [string]: DialogueNode },
}

export type SessionCallbacks = {
	onNodeEnter: ((node: DialogueNode, session: DialogueSession) -> ())?,
	onChoice: ((choice: ChoiceDef, node: DialogueNode, session: DialogueSession) -> ())?,
	onFlagChanged: ((key: string, value: FlagValue, session: DialogueSession) -> ())?,
	onComplete: ((lastNode: DialogueNode?, session: DialogueSession) -> ())?,
	namedCallbacks: { [string]: (session: DialogueSession, choice: ChoiceDef) -> () }?,
}

export type TypewriterSlice = {
	visibleText: string,
	visibleCount: number,
	totalCount: number,
	progress: number,
	isDone: boolean,
}

export type TypewriterOptions = {
	charsPerSecond: number?,
	onTick: ((slice: TypewriterSlice) -> ())?,
	onComplete: (() -> ())?,
	shouldSkip: (() -> boolean)?,
}

export type DialogueSession = {
	story: StoryData,
	flags: FlagMap,
	currentNodeId: string?,
	history: { string },
	visited: { [string]: boolean },
	finished: boolean,
	callbacks: SessionCallbacks,

	start: (self: DialogueSession, startNodeId: string?) -> DialogueNode?,
	reset: (self: DialogueSession, initialFlags: FlagMap?) -> (),
	getCurrentNode: (self: DialogueSession) -> DialogueNode?,
	getAvailableChoices: (self: DialogueSession) -> { ChoiceDef },
	choose: (self: DialogueSession, indexOrId: number | string) -> DialogueNode?,
	advance: (self: DialogueSession) -> DialogueNode?,
	getFlag: (self: DialogueSession, key: string) -> FlagValue?,
	setFlag: (self: DialogueSession, key: string, value: FlagValue) -> (),
	getFlags: (self: DialogueSession) -> FlagMap,
	hasVisited: (self: DialogueSession, nodeId: string) -> boolean,
	getHistory: (self: DialogueSession) -> { string },
	isFinished: (self: DialogueSession) -> boolean,
}

local OubaDialogueEngine = {}
OubaDialogueEngine.__index = OubaDialogueEngine

local function copyFlags(source: FlagMap?): FlagMap
	local copy: FlagMap = {}
	if source then
		for key, value in pairs(source) do
			copy[key] = value
		end
	end
	return copy
end

local function matchesRequires(flags: FlagMap, requires: FlagMap?): boolean
	if not requires then
		return true
	end
	for key, expected in pairs(requires) do
		local actual = flags[key]
		if expected == true then
			if not actual then
				return false
			end
		elseif expected == false then
			if actual then
				return false
			end
		elseif actual ~= expected then
			return false
		end
	end
	return true
end

local function matchesForbids(flags: FlagMap, forbids: FlagMap?): boolean
	if not forbids then
		return true
	end
	for key, forbidden in pairs(forbids) do
		local actual = flags[key]
		if forbidden == true then
			if actual then
				return false
			end
		elseif actual == forbidden then
			return false
		end
	end
	return true
end

local function applyFlags(session: DialogueSession, flagPatch: FlagMap?)
	if not flagPatch then
		return
	end
	for key, value in pairs(flagPatch) do
		session:setFlag(key, value)
	end
end

local function enterNode(session: DialogueSession, nodeId: string?): DialogueNode?
	if not nodeId then
		local lastNode = session:getCurrentNode()
		session.currentNodeId = nil
		session.finished = true
		if session.callbacks.onComplete then
			session.callbacks.onComplete(lastNode, session)
		end
		return nil
	end

	local node = session.story.nodes[nodeId]
	if not node then
		error("OubaDialogueEngine cannot enter unknown node: " .. tostring(nodeId))
	end

	session.currentNodeId = nodeId
	session.visited[nodeId] = true
	table.insert(session.history, nodeId)
	applyFlags(session, node.setFlags)

	if node.isEnding then
		session.finished = true
	end

	if session.callbacks.onNodeEnter then
		session.callbacks.onNodeEnter(node, session)
	end

	if node.isEnding and session.callbacks.onComplete then
		session.callbacks.onComplete(node, session)
	end

	return node
end

function OubaDialogueEngine.validateStory(storyData: StoryData): (boolean, { string })
	local errors: { string } = {}
	if type(storyData) ~= "table" then
		table.insert(errors, "Story data must be a table.")
		return false, errors
	end
	if type(storyData.nodes) ~= "table" then
		table.insert(errors, "Story data must include a nodes table.")
		return false, errors
	end
	if type(storyData.startNode) ~= "string" or not storyData.nodes[storyData.startNode] then
		table.insert(errors, "Story startNode is missing or does not exist in nodes.")
	end

	for nodeId, node in pairs(storyData.nodes) do
		if type(node.text) ~= "string" then
			table.insert(errors, "Node '" .. tostring(nodeId) .. "' is missing text.")
		end
		if node.next and not storyData.nodes[node.next] then
			table.insert(
				errors,
				"Node '" .. tostring(nodeId) .. "' points to missing next node '" .. tostring(node.next) .. "'."
			)
		end
		if node.choices then
			local seenIds: { [string]: boolean } = {}
			for idx, choice in ipairs(node.choices) do
				if type(choice.id) ~= "string" or choice.id == "" then
					table.insert(errors, "Choice #" .. tostring(idx) .. " in '" .. tostring(nodeId) .. "' needs an id.")
				elseif seenIds[choice.id] then
					table.insert(errors, "Duplicate choice id '" .. choice.id .. "' in '" .. tostring(nodeId) .. "'.")
				else
					seenIds[choice.id] = true
				end
				if choice.next and not storyData.nodes[choice.next] then
					table.insert(
						errors,
						"Choice '"
							.. tostring(choice.id)
							.. "' in '"
							.. tostring(nodeId)
							.. "' points to missing node '"
							.. tostring(choice.next)
							.. "'."
					)
				end
			end
		end
	end

	return #errors == 0, errors
end

function OubaDialogueEngine.new(
	storyData: StoryData,
	initialFlags: FlagMap?,
	callbacks: SessionCallbacks?
): DialogueSession
	local ok, validationErrors = OubaDialogueEngine.validateStory(storyData)
	if not ok then
		error("OubaDialogueEngine invalid story: " .. table.concat(validationErrors, " | "))
	end

	local mergedFlags = copyFlags(storyData.initialFlags)
	if initialFlags then
		for key, value in pairs(initialFlags) do
			mergedFlags[key] = value
		end
	end

	local sessionData = {
		story = storyData,
		flags = mergedFlags,
		currentNodeId = nil,
		history = {},
		visited = {},
		finished = false,
		callbacks = callbacks or {},
	}

	return (setmetatable(sessionData, OubaDialogueEngine) :: any) :: DialogueSession
end

function OubaDialogueEngine.start(self: DialogueSession, startNodeId: string?): DialogueNode?
	self.finished = false
	self.history = {}
	self.visited = {}
	local entryId = startNodeId or self.story.startNode
	return enterNode(self, entryId)
end

function OubaDialogueEngine.reset(self: DialogueSession, initialFlags: FlagMap?)
	local merged = copyFlags(self.story.initialFlags)
	if initialFlags then
		for key, value in pairs(initialFlags) do
			merged[key] = value
		end
	end
	self.flags = merged
	self.currentNodeId = nil
	self.history = {}
	self.visited = {}
	self.finished = false
end

function OubaDialogueEngine.getCurrentNode(self: DialogueSession): DialogueNode?
	if not self.currentNodeId then
		return nil
	end
	return self.story.nodes[self.currentNodeId]
end

function OubaDialogueEngine.getAvailableChoices(self: DialogueSession): { ChoiceDef }
	local node = self:getCurrentNode()
	local available: { ChoiceDef } = {}
	if not node or not node.choices then
		return available
	end

	for _, choice in ipairs(node.choices) do
		if matchesRequires(self.flags, choice.requires) and matchesForbids(self.flags, choice.forbids) then
			table.insert(available, choice)
		end
	end
	return available
end

function OubaDialogueEngine.choose(self: DialogueSession, indexOrId: number | string): DialogueNode?
	local node = self:getCurrentNode()
	if not node then
		return nil
	end

	local available = self:getAvailableChoices()
	local selected: ChoiceDef? = nil

	if type(indexOrId) == "number" then
		selected = available[indexOrId]
	elseif type(indexOrId) == "string" then
		for _, choice in ipairs(available) do
			if choice.id == indexOrId then
				selected = choice
				break
			end
		end
	end

	if not selected then
		error("OubaDialogueEngine choice not available: " .. tostring(indexOrId))
	end

	applyFlags(self, selected.setFlags)

	if selected.callback then
		selected.callback(self, selected)
	end
	if selected.callbackName and self.callbacks.namedCallbacks then
		local namedFn = self.callbacks.namedCallbacks[selected.callbackName]
		if namedFn then
			namedFn(self, selected)
		end
	end
	if self.callbacks.onChoice then
		self.callbacks.onChoice(selected, node, self)
	end

	return enterNode(self, selected.next)
end

function OubaDialogueEngine.advance(self: DialogueSession): DialogueNode?
	local node = self:getCurrentNode()
	if not node then
		return nil
	end
	local available = self:getAvailableChoices()
	if #available > 0 then
		error("OubaDialogueEngine:advance() called on a node with active choices; use choose() instead.")
	end
	return enterNode(self, node.next)
end

function OubaDialogueEngine.getFlag(self: DialogueSession, key: string): FlagValue?
	return self.flags[key]
end

function OubaDialogueEngine.setFlag(self: DialogueSession, key: string, value: FlagValue)
	local previous = self.flags[key]
	self.flags[key] = value
	if previous ~= value and self.callbacks.onFlagChanged then
		self.callbacks.onFlagChanged(key, value, self)
	end
end

function OubaDialogueEngine.getFlags(self: DialogueSession): FlagMap
	return copyFlags(self.flags)
end

function OubaDialogueEngine.hasVisited(self: DialogueSession, nodeId: string): boolean
	return self.visited[nodeId] == true
end

function OubaDialogueEngine.getHistory(self: DialogueSession): { string }
	local result: { string } = {}
	for i, nodeId in ipairs(self.history) do
		result[i] = nodeId
	end
	return result
end

function OubaDialogueEngine.isFinished(self: DialogueSession): boolean
	return self.finished
end

-- Typewriter display helper: pure deterministic UTF-8 text slice
function OubaDialogueEngine.getTypewriterSlice(
	text: string,
	elapsedSeconds: number,
	charsPerSecond: number?
): TypewriterSlice
	local speed = charsPerSecond or 36
	if speed <= 0 then
		speed = 36
	end

	local totalCount = utf8.len(text) or #text
	if totalCount == 0 then
		return {
			visibleText = "",
			visibleCount = 0,
			totalCount = 0,
			progress = 1,
			isDone = true,
		}
	end

	local clampedElapsed = math.max(0, elapsedSeconds)
	local visibleCount = math.min(totalCount, math.floor(clampedElapsed * speed))
	local visibleText = ""

	if visibleCount >= totalCount then
		visibleText = text
	elseif visibleCount > 0 then
		local nextByteOffset = utf8.offset(text, visibleCount + 1)
		if nextByteOffset then
			visibleText = string.sub(text, 1, nextByteOffset - 1)
		else
			visibleText = string.sub(text, 1, visibleCount)
		end
	end

	return {
		visibleText = visibleText,
		visibleCount = visibleCount,
		totalCount = totalCount,
		progress = visibleCount / totalCount,
		isDone = visibleCount >= totalCount,
	}
end

-- Typewriter display helper: animates a Roblox TextLabel smoothly with skip support
function OubaDialogueEngine.playTypewriter(textLabel: any, text: string, options: TypewriterOptions?)
	local opts = options or {}
	local speed = opts.charsPerSecond or 36
	local totalCount = utf8.len(text) or #text

	textLabel.Text = text
	if textLabel.MaxVisibleGraphemes ~= nil then
		textLabel.MaxVisibleGraphemes = 0
	end

	local startTime = os.clock()
	while true do
		if opts.shouldSkip and opts.shouldSkip() then
			if textLabel.MaxVisibleGraphemes ~= nil then
				textLabel.MaxVisibleGraphemes = -1
			else
				textLabel.Text = text
			end
			if opts.onComplete then
				opts.onComplete()
			end
			return
		end

		local elapsed = os.clock() - startTime
		local slice = OubaDialogueEngine.getTypewriterSlice(text, elapsed, speed)

		if textLabel.MaxVisibleGraphemes ~= nil then
			textLabel.MaxVisibleGraphemes = slice.visibleCount
		else
			textLabel.Text = slice.visibleText
		end

		if opts.onTick then
			opts.onTick(slice)
		end

		if slice.isDone or totalCount == 0 then
			if textLabel.MaxVisibleGraphemes ~= nil then
				textLabel.MaxVisibleGraphemes = -1
			end
			if opts.onComplete then
				opts.onComplete()
			end
			return
		end

		task.wait()
	end
end

return OubaDialogueEngine
