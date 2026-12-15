import test from "node:test";
import assert from "node:assert/strict";
import { portfolioSnapshot } from "../src/utils/portfolioSnapshot.js";
import { portfolioFacts, quickAnswer, suggestedQuestions } from "../src/utils/portfolioAnswers.js";
import { adminPrompt } from "../src/utils/adminPlan.js";

test("Supabase supplies both assistants, including records added after startup", () => {
  const payload = {
    personalInfo: { name: "Sample Owner", bio: "New published biography", shortBio: "A short pitch", publicDetails: { languages: ["Hindi"] } },
    projects: [{ id: "new", title: "New publication" }],
    certifications: [{ id: "award", title: "New award" }],
  };
  const snapshot = portfolioSnapshot(payload);
  assert.match(quickAnswer("Tell me about Sample Owner", snapshot), /New published biography/);
  assert.match(quickAnswer("certificates", snapshot), /New award/);
  assert.ok(suggestedQuestions(snapshot).includes("Tell me about New publication"));
  for (const text of [portfolioFacts(snapshot, "projects"), adminPrompt(snapshot, [], "project")]) {
    for (const fact of ["New published biography", "New publication", "New award"]) assert.ok(text.includes(fact));
  }
  assert.deepEqual(snapshot.projects[0].features, []);
  assert.equal(payload.projects[0].features, undefined);
});

test("removals, empty lists and absent sections stay empty and invalid responses fail closed", () => {
  const fresh = portfolioSnapshot({ personalInfo: { name: "Sample Owner" }, projects: [] });
  for (const key of ["skills", "education", "socialLinks", "projects", "certifications"]) assert.deepEqual(fresh[key], []);
  assert.equal(quickAnswer("Tell me about New publication", fresh), null);
  assert.doesNotMatch(portfolioFacts(fresh, "certificates"), /New award|New publication|New published biography/);
  for (const payload of [null, {}, { personalInfo: {}, projects: "bad" }, { personalInfo: {}, certifications: [null] }]) {
    assert.throws(() => portfolioSnapshot(payload));
  }
});
