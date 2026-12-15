const record = value => !!value && typeof value === "object" && !Array.isArray(value);

// Normalize only the shape. Absent sections never inherit data from a previous row.
export function portfolioSnapshot(payload) {
  if (!record(payload) || !record(payload.personalInfo)) throw new Error("Missing portfolio profile.");
  const snapshot = { ...payload, personalInfo: { ...payload.personalInfo } };
  const lists = {
    projects: ["technologies", "features"],
    skills: ["items"],
    certifications: ["skillsLearned", "skillsCovered"],
    education: ["coursework", "subjects", "highlights"],
    socialLinks: [],
  };
  for (const [section, fields] of Object.entries(lists)) {
    const rows = payload[section] ?? [];
    if (!Array.isArray(rows) || !rows.every(record)) throw new Error("Invalid portfolio section.");
    snapshot[section] = rows.map(row => {
      const item = { ...row };
      for (const field of fields) {
        if (item[field] != null && !Array.isArray(item[field])) throw new Error("Invalid portfolio list.");
      }
      if (section === "projects") {
        item.features ??= [];
        item.technologies ??= [];
      }
      if (section === "skills") item.items ??= [];
      return item;
    });
  }
  return snapshot;
}
