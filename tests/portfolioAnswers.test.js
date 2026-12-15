import test from "node:test";
import assert from "node:assert/strict";
import { quickAnswer, suggestedQuestions, portfolioFacts } from "../src/utils/portfolioAnswers.js";

const data = {
  personalInfo: { name: "Khustar Hussain", titles: ["Java Developer"], location: "Siwan", email: "dev@example.org", profilePhoto: "data:hidden" },
  projects: [{ title: "Notebook — Notes project", slug: "notebook", technologies: ["Java"], shortDescription: "Organize notes.", technicalImplementation: "Java collections" }],
  skills: [{ title: "Languages", items: ["Java"] }], socialLinks: [{ showInContact: false, url: "hidden" }],
  education: [{ institution: "Example College" }], certifications: [{ title: "Example Certificate" }],
};

test("all prompts on the welcome panel resolve from current records", () => {
  for (const q of suggestedQuestions(data)) assert.ok(quickAnswer(q, data), q);
  const next = { ...data, personalInfo: { name: "New Name", location: "Delhi", titles: ["Engineer"] }, projects: [] };
  const intro = quickAnswer("Tell me about New Name", next);
  assert.match(intro, /Delhi/);
  assert.doesNotMatch(intro, /Khustar|Notebook/);
  assert.equal(quickAnswer("Tell me about Notebook", next), null);
});

test("Hindi and Hinglish lookups stay local, compound questions use the model", () => {
  assert.match(quickAnswer("खुस्तर के बारे में बताओ", data), /इन्होंने/);
  assert.match(quickAnswer("Khustar ke bare me batao", data), /Inhone/);
  assert.match(quickAnswer("uski skills kya hain?", data), /Java/);
  assert.match(quickAnswer("What is Java?", data), /notebook/);
  for (const q of ["Compare his projects", "Why is he a good fit?", "What skills did he use in Notebook?", "What is Java used for?"]) {
    assert.equal(quickAnswer(q, data), null);
  }
});

test("model sees project evidence and public facts, excluding unrelated private data", () => {
  const facts = portfolioFacts(data, "Notebook", { friends: { summary: "private" } });
  assert.match(facts, /Java collections/);
  assert.match(facts, /Example Certificate/);
  assert.doesNotMatch(facts, /hidden|private/);
});
