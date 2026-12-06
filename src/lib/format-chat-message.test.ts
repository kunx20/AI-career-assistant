import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatMessageBlocks, parseInlineSegments } from './format-chat-message.ts';

test('parseChatMessageBlocks converts raw markdown tables with <br> into clean structured cards', () => {
  const rawTable = `| Layer | Recommended Tech (lightweight, industry-relevant) | What to build for proof-point |
|---|---|---|
| **Front-end** | • **HTML5 + CSS3** (Flexbox/Grid)<br>• **JavaScript (ES6+)**<br>• **React** | A responsive Portfolio site that lists your projects. |
| **Backend (Python)** | • **FastAPI** – production-grade, async<br>• **PostgreSQL** | A CRUD Task Manager API with JWT login. |`;

  const blocks = parseChatMessageBlocks(rawTable);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'structuredCards');

  if (blocks[0].type === 'structuredCards') {
    assert.equal(blocks[0].items.length, 2);
    assert.equal(blocks[0].items[0].title, 'Front-end');
    assert.equal(blocks[0].items[0].details.length, 2);
    assert.equal(blocks[0].items[0].details[0].label, 'Recommended Tech (lightweight, industry-relevant)');
    assert.equal(blocks[0].items[0].details[0].points.length, 3);
    assert.ok(!blocks[0].items[0].details[0].points.join(' ').includes('<br>'));
    assert.equal(blocks[0].items[1].title, 'Backend (Python)');
  }
});

test('parseChatMessageBlocks handles headings, paragraphs, bullets, and numbered lists cleanly', () => {
  const sample = `### 7-Day Study Plan

Focus on practical projects first.

1. Build a FastAPI backend with PostgreSQL.
2. Add Docker containerization.

- Keep commits small and readable.
- Write unit tests for core endpoints.`;

  const blocks = parseChatMessageBlocks(sample);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['heading', 'paragraph', 'numberedList', 'bulletList']
  );
});

test('parseInlineSegments parses bold and code without leaking raw HTML or asterisks', () => {
  const segs = parseInlineSegments('Learn **FastAPI** and run `pytest` <br> daily.');
  assert.equal(segs.some((s) => s.type === 'bold' && s.value === 'FastAPI'), true);
  assert.equal(segs.some((s) => s.type === 'code' && s.value === 'pytest'), true);
  assert.equal(segs.map((s) => s.value).join('').includes('<br>'), false);
  assert.equal(segs.map((s) => s.value).join('').includes('**'), false);
});
