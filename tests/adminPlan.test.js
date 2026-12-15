import test from "node:test";
import assert from "node:assert/strict";
import { adminPrompt, buildPlan, groundedActions } from "../src/utils/adminPlan.js";

const data = {
  personalInfo: { name: "Dev Test", bio: "Old", profilePhoto: "data:secret", extraSections: [] },
  projects: [{ id: "notes", title: "Notes", features: ["Search"], image: "data:hidden" }],
  education: [], certifications: [], socialLinks: [], skills: [{ id: "web", title: "Web", items: ["CSS"] }],
};
const add = (section, values) => ({ op: "add", section, values });

test("one plan edits every content type without mutating the original", () => {
  const { updates } = buildPlan(data, [
    { section: "personalInfo", op: "update", values: { name: "New Author", bio: "New" } },
    { section: "projects", op: "append", id: "notes", values: { features: ["Search", "Tags"] } },
    { section: "skills", op: "append", id: "web", values: { items: ["css", "JS"] } },
    add("education", { institution: "College", coursework: ["CS"] }),
    add("certifications", { title: "Course", verificationCode: "ABC" }),
    add("socialLinks", { platform: "Example", url: "https://example.com", showInFooter: false }),
    add("sections", { title: "FAQs", layout: "faq", items: ["Question | Answer"] }),
  ]);
  assert.equal(updates.personalInfo.initials, "NA");
  assert.equal(updates.personalInfo.extraSections[0].layout, "faq");
  assert.deepEqual(updates.projects[0].features, ["Search", "Tags"]);
  assert.deepEqual(data.projects[0].features, ["Search"]);
  assert.deepEqual(updates.skills[0].items, ["CSS", "JS"]);
  assert.equal(updates.education[0].subjects[0], "CS");
  assert.equal(updates.certifications[0].credentialId, "ABC");
  assert.equal(updates.socialLinks[0].showInFooter, false);
  assert.equal(buildPlan(updates, [{ op: "delete", section: "projects", id: "notes" }]).updates.projects.length, 0);
});

test("ground sparse instructions and revise an unpublished addition", () => {
  const pending = groundedActions([add("projects", { title: "NoteNest - Java organizer", duration: "2025", technologies: ["Java", "MySQL"], image: "/fake.png", status: "completed" })], "NoteNest Java");
  assert.deepEqual(pending[0].values, { title: "NoteNest", technologies: ["Java"] });
  const revised = groundedActions([{ op: "update", id: "notenest", section: "projects", values: { shortDescription: "Revised" } }], "NoteNest Java", pending, data);
  const result = buildPlan(data, revised).updates.projects;
  assert.equal(result[0].title, "NoteNest");
  assert.equal(result[0].shortDescription, "Revised");
  assert.equal(result[1], data.projects[0]);
  assert.doesNotMatch(adminPrompt(data, pending, "Notes"), /data:secret|data:hidden/);
});

test("reject dangerous links, malformed values, invented IDs, duplicates and unsupported actions", () => {
  for (const action of [
    add("projects", { title: "Notes" }), add("projects", { title: "X", slug: "notes" }),
    add("skills", { title: "Other", items: "text" }),
    add("socialLinks", { platform: "Test", url: "javascript:alert(1)" }),
    add("sections", { title: "x", layout: "script" }), add("__proto__", {}),
    { section: "personalInfo", op: "update", values: { isAdmin: true } },
    { section: "projects", op: "delete", id: "not" }, { section: "settings", op: "reset" },
  ]) assert.throws(() => buildPlan(data, [add("education", { institution: "Sample" }), action]));
  assert.deepEqual(data.education, []);
});
