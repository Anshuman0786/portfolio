import { test } from "node:test";
import assert from "node:assert/strict";
import { matchTopic, questionMail } from "../../src/lib/talk.js";
import { talk, person } from "../../src/content.js";

test("every written question matches its own topic", () => {
  for (const t of talk.topics) assert.ok(t.a.length && t.a.every((l) => typeof l === "string" && l.length > 10), t.id);
  assert.equal(matchTopic(talk.topics, "do you know docker and redis?")?.id, "stack");
  assert.equal(matchTopic(talk.topics, "Are you available for an internship?")?.id, "next");
  assert.equal(matchTopic(talk.topics, "how can I contact you")?.id, "reach");
  assert.equal(matchTopic(talk.topics, "tell me about yourself")?.id, "who");
});

test("unknown, empty and hostile input match nothing", () => {
  for (const q of ["", "   ", "favourite food", "<script>alert(1)</script>", "__proto__", null, undefined, "?".repeat(5000)])
    assert.equal(matchTopic(talk.topics, q), null, String(q).slice(0, 20));
});

test("the email fallback carries the question, encoded and bounded", () => {
  const href = questionMail(person.email, "what's your favourite food? & why\n");
  assert.ok(href.startsWith(`mailto:${person.email}?subject=`));
  assert.ok(href.includes("body=what's%20your%20favourite%20food%3F%20%26%20why"));
  assert.ok(questionMail(person.email, "x".repeat(5000)).length < 700);
});
