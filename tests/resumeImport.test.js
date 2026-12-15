import test from "node:test";
import assert from "node:assert/strict";
import { normalizeResume, mergeResume } from "../src/utils/resumeImport.js";
import { certifications } from "../src/data/certifications.js";
import { projects } from "../src/data/projects.js";
import { education } from "../src/data/education.js";

const current = {
  personalInfo: { name: "Old name", phone: "123", profilePhoto: "/photo.jpg", bio: "Keep" },
  skills: [{ id: "backend", title: "Backend", items: ["Java", "SQL"], icon: "Server" }],
  projects, certifications, education,
  socialLinks: [{ id: "github", platform: "GitHub", url: "https://github.com/old", showInContact: false }],
};

test("ignore all manual sections, even when the old extractor returns them", () => {
  const raw = {
    personalInfo: { name: "  ", phone: "N/A", email: "new@example.org", github: "https://github.com/new", bio: "Changed", resumeUrl: "bad" },
    projects: [{ title: projects[0].title, duration: "Changed" }, { title: "New" }],
    certifications: [{ title: "New certificate" }], education: [{ institution: "New school" }],
    socialLinks: [{ platform: "GitHub", url: "https://github.com/new" }],
  };
  assert.deepEqual(normalizeResume(raw), {});
  assert.deepEqual(mergeResume(current, raw), {});
  const updates = mergeResume(current, { ...raw, personalInfo: { ...raw.personalInfo, name: "Avery Sample", location: "Delhi" } });
  assert.deepEqual(updates, { personalInfo: { ...current.personalInfo, name: "Avery Sample", firstName: "Avery", lastName: "Sample", initials: "AS", location: "Delhi" } });
  assert.deepEqual(mergeResume(current, { personalInfo: { phone: "+91 123" } }), { personalInfo: { ...current.personalInfo, phone: "+91 123" } });
});

test("replace all old skills with only the current resume, including overlapping skills", () => {
  const before = { ...current, skills: [...current.skills, { id: "old", title: "Other", items: ["Legacy"] }] };
  const raw = { skills: [
    { title: "Backend", items: ["Java", "Spring Boot", "Spring  Boot"] },
    { title: "Languages", items: ["JAVA", "C", "C#", "C++", "c++"] },
    { title: "Tools", items: ["spring-boot", "c#"] },
  ] };
  const result = mergeResume(before, normalizeResume(raw));
  assert.deepEqual(result, { skills: [
    { id: "backend", title: "Backend", icon: "Server", items: ["Java", "Spring Boot"] },
    { id: "languages", title: "Languages", icon: "Code2", items: ["C", "C#", "C++"] },
  ] });
  assert.deepEqual(before.skills[0].items, ["Java", "SQL"]);
  assert.deepEqual(mergeResume({ ...before, ...result }, raw), result);
  const next = mergeResume({ ...before, ...result }, { skills: [{ title: "Backend", items: ["Java"] }] });
  assert.deepEqual(next.skills, [{ ...current.skills[0], items: ["Java"] }]);
});

test("deduplicate aliases across the resume and combine repeated categories", () => {
  const raw = { skills: [
    { title: "Web", items: ["React", "NodeJS", "JS"] },
    { title: "Frontend", items: ["React.js", "Node.js", "JavaScript"] },
    { title: "web", items: ["CSS"] },
  ] };
  assert.deepEqual(mergeResume(current, raw).skills.map(g => g.items), [["React", "NodeJS", "JS", "CSS"]]);
});

test("empty, invalid or skipped skills and PDF-only updates preserve the current list", () => {
  for (const skills of [undefined, [], null, [{ title: "Web", items: ["", "N/A"] }]]) {
    const update = mergeResume(current, { personalInfo: { phone: "555" }, skills });
    assert.equal(update.personalInfo.phone, "555");
    assert.equal("skills" in update, false);
  }
  assert.deepEqual(mergeResume(current, {}), {});
});
