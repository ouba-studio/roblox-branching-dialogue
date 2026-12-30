import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const engineSrc = fs.readFileSync(path.join(ROOT, 'src', 'OubaDialogueEngine.luau'), 'utf8').replace(/\r\n/g, '\n');
const storySrc = fs.readFileSync(path.join(ROOT, 'src', 'SampleMysteryStory.luau'), 'utf8').replace(/\r\n/g, '\n');

const readmeScriptSrc = `--[[
    Ouba Branching Dialogue & Story Kit
    Created by Ouba Studio (MIT License)

    Quick Start:
    1. Place the OubaDialogueKit folder inside ReplicatedStorage.
    2. Require OubaDialogueEngine and SampleMysteryStory from a LocalScript or Script:

        local ReplicatedStorage = game:GetService("ReplicatedStorage")
        local Kit = ReplicatedStorage:WaitForChild("OubaDialogueKit")
        local DialogueEngine = require(Kit:WaitForChild("OubaDialogueEngine"))
        local SampleStory = require(Kit:WaitForChild("SampleMysteryStory"))

        local session = DialogueEngine.new(SampleStory, nil, {
            onNodeEnter = function(node)
                print("[" .. node.speaker .. " | " .. tostring(node.mood or "neutral") .. "] " .. node.text)
            end,
            onComplete = function(lastNode)
                if lastNode and lastNode.endingTitle then
                    print("Reached: " .. lastNode.endingTitle)
                end
            end,
        })

        session:start()
        local choices = session:getAvailableChoices()
        for index, choice in ipairs(choices) do
            print(index .. ". " .. choice.text)
        end

    3. Animate a TextLabel with the built-in typewriter helper:

        DialogueEngine.playTypewriter(myTextLabel, session:getCurrentNode().text, {
            charsPerSecond = 40,
        })
]]
`;

function escapeCdata(content) {
  return content.replace(/\]\]>/g, ']]]]><![CDATA[>');
}

function buildRbxmx() {
  return `<roblox version="4">
\t<Meta name="ExplicitAutoJoints">true</Meta>
\t<Item class="Folder" referent="RBX0001">
\t\t<Properties>
\t\t\t<string name="Name">OubaDialogueKit</string>
\t\t</Properties>
\t\t<Item class="ModuleScript" referent="RBX0002">
\t\t\t<Properties>
\t\t\t\t<string name="Name">OubaDialogueEngine</string>
\t\t\t\t<ProtectedString name="Source"><![CDATA[${escapeCdata(engineSrc)}]]></ProtectedString>
\t\t\t</Properties>
\t\t</Item>
\t\t<Item class="ModuleScript" referent="RBX0003">
\t\t\t<Properties>
\t\t\t\t<string name="Name">SampleMysteryStory</string>
\t\t\t\t<ProtectedString name="Source"><![CDATA[${escapeCdata(storySrc)}]]></ProtectedString>
\t\t\t</Properties>
\t\t</Item>
\t\t<Item class="Script" referent="RBX0004">
\t\t\t<Properties>
\t\t\t\t<string name="Name">README</string>
\t\t\t\t<bool name="Disabled">true</bool>
\t\t\t\t<ProtectedString name="Source"><![CDATA[${escapeCdata(readmeScriptSrc)}]]></ProtectedString>
\t\t\t</Properties>
\t\t</Item>
\t</Item>
</roblox>
`;
}

function buildPluginLuau() {
  if (engineSrc.includes(']===]') || storySrc.includes(']===]') || readmeScriptSrc.includes(']===]')) {
    throw new Error('Source contains reserved Luau delimiter ]===]');
  }

  return `--[[
    Ouba Dialogue Studio Plugin
    Created by Ouba Studio (MIT License)

    Lightweight Roblox Studio toolbar plugin that inserts the OubaDialogueKit
    starter ModuleScripts and sample mystery story into ReplicatedStorage in one click.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Selection = game:GetService("Selection")
local ChangeHistoryService = game:GetService("ChangeHistoryService")

local ENGINE_SOURCE = [===[
${engineSrc}]===]

local STORY_SOURCE = [===[
${storySrc}]===]

local README_SOURCE = [===[
${readmeScriptSrc}]===]

local toolbar = plugin:CreateToolbar("Ouba Studio")
local insertButton = toolbar:CreateButton(
\t"OubaInsertDialogueKit",
\t"Insert OubaDialogueKit ModuleScripts and The Clocktower Key sample story into ReplicatedStorage",
\t"rbxassetid://4458901886",
\t"Insert Dialogue Kit"
)
insertButton.ClickableWhenViewportHidden = true

local function upsertScript(parent, className, name, source, isDisabled)
\tlocal existing = parent:FindFirstChild(name)
\tlocal instance = existing
\tif not instance or instance.ClassName ~= className then
\t\tif existing then
\t\t\texisting:Destroy()
\t\tend
\t\tinstance = Instance.new(className)
\t\tinstance.Name = name
\t\tinstance.Parent = parent
\tend
\tinstance.Source = source
\tif className == "Script" and isDisabled ~= nil then
\t\tinstance.Disabled = isDisabled
\tend
\treturn instance
end

local function insertDialogueKit()
\tlocal recording = nil
\tlocal okRecord, recordResult = pcall(function()
\t\treturn ChangeHistoryService:TryBeginRecording("InsertOubaDialogueKit", "Insert Ouba Dialogue Kit")
\tend)
\tif okRecord then
\t\trecording = recordResult
\tend

\tlocal kitFolder = ReplicatedStorage:FindFirstChild("OubaDialogueKit")
\tif not kitFolder or not kitFolder:IsA("Folder") then
\t\tkitFolder = Instance.new("Folder")
\t\tkitFolder.Name = "OubaDialogueKit"
\t\tkitFolder.Parent = ReplicatedStorage
\tend

\tupsertScript(kitFolder, "ModuleScript", "OubaDialogueEngine", ENGINE_SOURCE)
\tupsertScript(kitFolder, "ModuleScript", "SampleMysteryStory", STORY_SOURCE)
\tupsertScript(kitFolder, "Script", "README", README_SOURCE, true)

\tSelection:Set({ kitFolder })

\tif recording then
\t\tpcall(function()
\t\t\tChangeHistoryService:FinishRecording(recording, Enum.FinishRecordingOperation.Commit)
\t\tend)
\telse
\t\tpcall(function()
\t\t\tChangeHistoryService:SetWaypoint("Insert Ouba Dialogue Kit")
\t\tend)
\tend

\tprint("[Ouba Studio] Inserted OubaDialogueKit into ReplicatedStorage (OubaDialogueEngine, SampleMysteryStory, README).")
end

insertButton.Click:Connect(insertDialogueKit)
`;
}

fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'plugin'), { recursive: true });

const rbxmxPath = path.join(ROOT, 'dist', 'OubaBranchingDialogueKit.rbxmx');
const pluginPath = path.join(ROOT, 'plugin', 'OubaDialogueStudioPlugin.server.luau');

fs.writeFileSync(rbxmxPath, buildRbxmx(), 'utf8');
fs.writeFileSync(pluginPath, buildPluginLuau(), 'utf8');

console.log(`Built ${rbxmxPath}`);
console.log(`Built ${pluginPath}`);
