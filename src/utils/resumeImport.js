export const sections = { personalInfo: "Contact details", skills: "Resume skills" };

const clean = (s) => typeof s === "string" && !/^(?:n\/a|unknown|not (?:provided|specified)|null|none|-+)$/i.test(s.trim())
  ? s.trim().slice(0, 6000) : "";

const key = (text) => String(text ?? "").normalize("NFKC").toLowerCase().replace(/[\s._-]+/g, "");
// Keep distinct language names such as C, C# and C++ separate.
const aliases = new Map([
  ["reactjs", "react"], ["vuejs", "vue"], ["js", "javascript"], ["ts", "typescript"],
  ["postgres", "postgresql"], ["tailwind", "tailwindcss"], ["vscode", "visualstudiocode"],
]);
const skillKey = (text) => aliases.get(key(text)) || key(text);

export function normalizeResume(raw) {
  const result = {};
  const profile = {};
  for (const field of ["name", "phone", "location"]) {
    const value = clean(raw?.personalInfo?.[field]);
    if (value) profile[field] = value;
  }
  if (Object.keys(profile).length) result.personalInfo = profile;

  // Deduplicate within this PDF only. Overlapping skills must stay in the replacement.
  const seen = new Set();
  for (const group of Array.isArray(raw?.skills) ? raw.skills : []) {
    const title = clean(group?.title);
    if (!key(title) || !Array.isArray(group.items)) continue;
    const items = [];
    for (const item of group.items) {
      const value = clean(item);
      const id = skillKey(value);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      items.push(value);
    }
    if (items.length) (result.skills ??= []).push({ title, items });
  }
  return result;
}

// Recheck against the latest snapshot after review, including any manual edits.
export function mergeResume(current, raw) {
  const data = normalizeResume(raw);
  const updates = {};
  if (data.personalInfo) {
    const profile = { ...data.personalInfo };
    if (profile.name) {
      const parts = profile.name.split(/\s+/);
      profile.firstName = parts[0];
      profile.lastName = parts.slice(1).join(" ");
      profile.initials = (parts[0][0] + (parts.length > 1 ? parts.at(-1)[0] : "")).toUpperCase();
    }
    updates.personalInfo = { ...current.personalInfo, ...profile };
  }
  if (data.skills) {
    const groups = [];
    for (const { title, items } of data.skills) {
      const index = groups.findIndex((group) => key(group.title) === key(title));
      if (index >= 0) {
        const group = groups[index];
        groups[index] = { ...group, items: [...(group.items || []), ...items] };
      } else {
        const previous = current.skills?.find((group) => key(group.title) === key(title));
        const base = previous?.id || key(title).replace(/[^a-z0-9]/g, "") || "skills";
        let id = base;
        for (let n = 2; groups.some((group) => group.id === id); n++) id = base + "-" + n;
        groups.push({ id, icon: previous?.icon || "Code2", title, items });
      }
    }
    updates.skills = groups;
  }
  return updates;
}
