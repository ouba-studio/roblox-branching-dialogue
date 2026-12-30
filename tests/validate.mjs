import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ENGINE_PATH = path.join(ROOT, 'src', 'OubaDialogueEngine.luau');
const STORY_PATH = path.join(ROOT, 'src', 'SampleMysteryStory.luau');
const PLUGIN_PATH = path.join(ROOT, 'plugin', 'OubaDialogueStudioPlugin.server.luau');
const RBXMX_PATH = path.join(ROOT, 'dist', 'OubaBranchingDialogueKit.rbxmx');
const STORE_DESC_PATH = path.join(ROOT, 'CREATOR_STORE_DESCRIPTION.txt');

/**
 * Strip Luau comments and string literals while keeping structural tokens
 * so delimiters and block keywords can be verified accurately.
 */
function stripLuauCommentsAndStrings(source) {
  let out = '';
  let i = 0;
  const len = source.length;

  function matchLongBracket(pos) {
    if (source[pos] !== '[') return null;
    let j = pos + 1;
    while (j < len && source[j] === '=') j += 1;
    if (j < len && source[j] === '[') {
      return j - pos - 1;
    }
    return null;
  }

  while (i < len) {
    // Line or multiline comment
    if (source[i] === '-' && source[i + 1] === '-') {
      const eqCount = matchLongBracket(i + 2);
      if (eqCount !== null) {
        const closeToken = ']' + '='.repeat(eqCount) + ']';
        const endIdx = source.indexOf(closeToken, i + 4 + eqCount);
        assert.notEqual(endIdx, -1, `Unterminated Luau block comment at index ${i}`);
        const newlines = source.slice(i, endIdx + closeToken.length).replace(/[^\n]/g, '');
        out += newlines;
        i = endIdx + closeToken.length;
        continue;
      }
      const nl = source.indexOf('\n', i);
      if (nl === -1) break;
      out += '\n';
      i = nl + 1;
      continue;
    }

    // Long string literal [===[ ... ]===]
    const eqCount = matchLongBracket(i);
    if (eqCount !== null) {
      const closeToken = ']' + '='.repeat(eqCount) + ']';
      const endIdx = source.indexOf(closeToken, i + 2 + eqCount);
      assert.notEqual(endIdx, -1, `Unterminated Luau long string at index ${i}`);
      const newlines = source.slice(i, endIdx + closeToken.length).replace(/[^\n]/g, '');
      out += ' "" ' + newlines;
      i = endIdx + closeToken.length;
      continue;
    }

    // Single or double quoted string
    if (source[i] === '"' || source[i] === "'") {
      const quote = source[i];
      let j = i + 1;
      let closed = false;
      while (j < len) {
        if (source[j] === '\\') {
          j += 2;
          continue;
        }
        if (source[j] === '\n') {
          break;
        }
        if (source[j] === quote) {
          closed = true;
          j += 1;
          break;
        }
        j += 1;
      }
      assert.equal(closed, true, `Unterminated Luau string starting at index ${i}`);
      out += ' "" ';
      i = j;
      continue;
    }

    out += source[i];
    i += 1;
  }

  return out;
}

function checkLuauBalance(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const stripped = stripLuauCommentsAndStrings(raw);

  // Check (), {}, [] delimiter stack
  const stack = [];
  const pairs = { '(': ')', '{': '}', '[': ']' };
  const closers = new Set([')', '}', ']']);
  for (let i = 0; i < stripped.length; i += 1) {
    const ch = stripped[i];
    if (pairs[ch]) {
      stack.push(pairs[ch]);
    } else if (closers.has(ch)) {
      const expected = stack.pop();
      assert.equal(
        ch,
        expected,
        `Mismatched delimiter "${ch}" in ${path.basename(filePath)} (expected "${expected}")`
      );
    }
  }
  assert.equal(stack.length, 0, `Unclosed delimiters in ${path.basename(filePath)}: ${stack.join(', ')}`);

  // Remove export type / type alias blocks before counting runtime block keywords
  const runtimeLines = stripped
    .split('\n')
    .filter((line) => !/^\s*(?:export\s+)?type\s+\w+\s*=/.test(line))
    .join('\n');

  // Count block openers vs "end":
  // Openers that close with `end`: `function`, `if` (not `elseif`), `for`, `while`, standalone `do`
  // Note: `for ... do` and `while ... do` share a single `end`, so skip `do` when preceded by `for`/`while`.
  const tokens = runtimeLines.match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) ?? [];
  let blockDepth = 0;
  let waitingForLoopDo = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const prev = tokens[i - 1];
    if (prev === '.') {
      continue;
    }

    if (tok === 'function') {
      blockDepth += 1;
    } else if (tok === 'if') {
      blockDepth += 1;
    } else if (tok === 'for' || tok === 'while') {
      blockDepth += 1;
      waitingForLoopDo = true;
    } else if (tok === 'do') {
      if (waitingForLoopDo) {
        waitingForLoopDo = false;
      } else {
        blockDepth += 1;
      }
    } else if (tok === 'end') {
      blockDepth -= 1;
      assert.ok(blockDepth >= 0, `Unexpected "end" in ${path.basename(filePath)}`);
    }
  }

  assert.equal(
    blockDepth,
    0,
    `Unbalanced Luau block depth (${blockDepth}) in ${path.basename(filePath)}`
  );
}

/**
 * Lightweight Luau table parser tailored for SampleMysteryStory.luau graph verification.
 */
function parseSampleStoryGraph(source) {
  const startMatch = source.match(/startNode\s*=\s*"([^"]+)"/);
  assert.ok(startMatch, 'SampleMysteryStory must define startNode');
  const startNode = startMatch[1];

  const nodesBlockIdx = source.indexOf('nodes = {');
  assert.notEqual(nodesBlockIdx, -1, 'SampleMysteryStory must define nodes table');

  // Extract each top-level node entry inside `nodes = { ... }` by brace depth
  const nodesStartBrace = source.indexOf('{', nodesBlockIdx);
  let depth = 0;
  let i = nodesStartBrace;
  let nodesBody = '';
  for (; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') {
      depth += 1;
      if (depth === 1) continue;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
    if (depth >= 1) {
      nodesBody += ch;
    }
  }

  const nodes = new Map();
  const nodeHeaderRegex = /^\t\t([a-zA-Z0-9_]+)\s*=\s*\{/gm;
  let match;
  const headers = [];
  while ((match = nodeHeaderRegex.exec(nodesBody)) !== null) {
    headers.push({ id: match[1], index: match.index });
  }

  for (let idx = 0; idx < headers.length; idx += 1) {
    const { id, index } = headers[idx];
    const end = idx + 1 < headers.length ? headers[idx + 1].index : nodesBody.length;
    const chunk = nodesBody.slice(index, end);

    const idFieldMatch = chunk.match(/\bid\s*=\s*"([^"]+)"/);
    const speakerMatch = chunk.match(/\bspeaker\s*=\s*"([^"]+)"/);
    const textMatch = chunk.match(/\btext\s*=\s*"([^"]+)"/);
    const isEnding = /\bisEnding\s*=\s*true\b/.test(chunk);

    const nextRefs = [...chunk.matchAll(/\bnext\s*=\s*"([^"]+)"/g)].map((m) => m[1]);

    const setFlags = new Set();
    for (const sf of chunk.matchAll(/setFlags\s*=\s*\{([^}]*)\}/g)) {
      for (const kv of sf[1].matchAll(/([a-zA-Z0-9_]+)\s*=/g)) {
        setFlags.add(kv[1]);
      }
    }

    const requiredFlags = new Set();
    for (const rq of chunk.matchAll(/requires\s*=\s*\{([^}]*)\}/g)) {
      for (const kv of rq[1].matchAll(/([a-zA-Z0-9_]+)\s*=/g)) {
        requiredFlags.add(kv[1]);
      }
    }

    nodes.set(id, {
      id,
      declaredId: idFieldMatch?.[1] ?? null,
      speaker: speakerMatch?.[1] ?? null,
      text: textMatch?.[1] ?? null,
      isEnding,
      nextRefs,
      setFlags,
      requiredFlags,
    });
  }

  return { startNode, nodes };
}

function validateXmlWellFormed(xmlText) {
  assert.ok(xmlText.startsWith('<roblox version="4">'), 'RBXMX must begin with <roblox version="4">');
  assert.ok(xmlText.trimEnd().endsWith('</roblox>'), 'RBXMX must end with </roblox>');

  // Strip CDATA payloads before checking tag structure
  const withoutCdata = xmlText.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, 'CDATA_CONTENT');
  assert.ok(!withoutCdata.includes('<![CDATA['), 'Unclosed CDATA section detected');

  const tagRegex = /<\/?([A-Za-z_][A-Za-z0-9_:-]*)(\s[^>]*)?\/?>/g;
  const tagStack = [];
  let m;
  while ((m = tagRegex.exec(withoutCdata)) !== null) {
    const full = m[0];
    const name = m[1];
    const isClosing = full.startsWith('</');
    const isSelfClosing = full.endsWith('/>');
    if (isSelfClosing) {
      continue;
    }
    if (isClosing) {
      const top = tagStack.pop();
      assert.equal(top, name, `Mismatched XML closing tag </${name}> (expected </${top}>)`);
    } else {
      tagStack.push(name);
    }
  }
  assert.equal(tagStack.length, 0, `Unclosed XML tags: ${tagStack.join(', ')}`);
}

test('All Luau files have balanced delimiters, strings, comments, and control blocks', () => {
  checkLuauBalance(ENGINE_PATH);
  checkLuauBalance(STORY_PATH);
  checkLuauBalance(PLUGIN_PATH);
});

test('OubaDialogueEngine exports all core branching, state, and typewriter methods', () => {
  const engineSrc = fs.readFileSync(ENGINE_PATH, 'utf8');
  const requiredMethods = [
    'validateStory',
    'new',
    'start',
    'reset',
    'getCurrentNode',
    'getAvailableChoices',
    'choose',
    'advance',
    'getFlag',
    'setFlag',
    'getFlags',
    'hasVisited',
    'getHistory',
    'isFinished',
    'getTypewriterSlice',
    'playTypewriter',
  ];
  for (const fn of requiredMethods) {
    assert.ok(
      engineSrc.includes(`function OubaDialogueEngine.${fn}(`),
      `Missing expected method OubaDialogueEngine.${fn}`
    );
  }
});

test('SampleMysteryStory graph has valid startNode, zero broken refs, full reachability, and satisfiable flags', () => {
  const storySrc = fs.readFileSync(STORY_PATH, 'utf8');
  const { startNode, nodes } = parseSampleStoryGraph(storySrc);

  assert.ok(nodes.size >= 10, `Expected >= 10 nodes in sample story, found ${nodes.size}`);
  assert.ok(nodes.has(startNode), `startNode "${startNode}" does not exist in nodes`);

  const allSetFlags = new Set();
  const allRequiredFlags = new Set();
  let endingCount = 0;

  for (const [nodeId, node] of nodes.entries()) {
    assert.equal(node.declaredId, nodeId, `Node "${nodeId}" id property mismatch`);
    assert.ok(node.speaker, `Node "${nodeId}" missing speaker`);
    assert.ok(node.text, `Node "${nodeId}" missing text`);
    if (node.isEnding) {
      endingCount += 1;
    }
    for (const target of node.nextRefs) {
      assert.ok(nodes.has(target), `Broken node reference "${target}" in node "${nodeId}"`);
    }
    for (const f of node.setFlags) allSetFlags.add(f);
    for (const f of node.requiredFlags) allRequiredFlags.add(f);
  }

  assert.ok(endingCount >= 2, `Expected >= 2 endings, found ${endingCount}`);

  // BFS reachability from startNode
  const visited = new Set([startNode]);
  const queue = [startNode];
  while (queue.length > 0) {
    const currentId = queue.shift();
    const current = nodes.get(currentId);
    for (const nextId of current.nextRefs) {
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  const unreachable = [...nodes.keys()].filter((id) => !visited.has(id));
  assert.deepEqual(unreachable, [], `Unreachable orphan nodes found: ${unreachable.join(', ')}`);

  for (const reqFlag of allRequiredFlags) {
    assert.ok(allSetFlags.has(reqFlag), `Required flag "${reqFlag}" is never set by any node or choice`);
  }
});

test('OubaBranchingDialogueKit.rbxmx is valid XML containing synced ModuleScripts and README Script', () => {
  const xml = fs.readFileSync(RBXMX_PATH, 'utf8');
  validateXmlWellFormed(xml);

  assert.ok(xml.includes('<Item class="Folder" referent="RBX0001">'));
  assert.ok(xml.includes('<string name="Name">OubaDialogueKit</string>'));
  assert.ok(xml.includes('<string name="Name">OubaDialogueEngine</string>'));
  assert.ok(xml.includes('<string name="Name">SampleMysteryStory</string>'));
  assert.ok(xml.includes('<string name="Name">README</string>'));
  assert.ok(xml.includes('<bool name="Disabled">true</bool>'));

  const engineSrc = fs.readFileSync(ENGINE_PATH, 'utf8').replace(/\r\n/g, '\n');
  const storySrc = fs.readFileSync(STORY_PATH, 'utf8').replace(/\r\n/g, '\n');
  assert.ok(xml.includes(engineSrc), 'RBXMX OubaDialogueEngine payload must match src/OubaDialogueEngine.luau');
  assert.ok(xml.includes(storySrc), 'RBXMX SampleMysteryStory payload must match src/SampleMysteryStory.luau');

  const pluginSrc = fs.readFileSync(PLUGIN_PATH, 'utf8').replace(/\r\n/g, '\n');
  assert.ok(pluginSrc.includes(engineSrc), 'Studio plugin must embed synced OubaDialogueEngine source');
  assert.ok(pluginSrc.includes(storySrc), 'Studio plugin must embed synced SampleMysteryStory source');
});

test('Roblox Creator Store assets and copy contain ZERO external URLs or .art domains', () => {
  const filesToCheck = [ENGINE_PATH, STORY_PATH, PLUGIN_PATH, RBXMX_PATH, STORE_DESC_PATH];
  const forbiddenPatterns = [
    /https?:\/\//i,
    /\bwww\./i,
    /\.art\b/i,
    /\.com\b/i,
    /\.io\b/i,
    /\bgithub\b/i,
  ];

  for (const filePath of filesToCheck) {
    const content = fs.readFileSync(filePath, 'utf8');
    assert.ok(content.includes('Ouba Studio'), `${path.basename(filePath)} should include Ouba Studio attribution`);
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden external URL/domain pattern ${pattern} found in ${path.basename(filePath)}`
      );
    }
    assert.equal(
      content.includes('\u2014'),
      false,
      `Em dash found in ${path.basename(filePath)}`
    );
  }
});
