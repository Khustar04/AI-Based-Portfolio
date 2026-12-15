const shortTitle = project => project.title?.split(/\s+[—–|]\s+/)[0] || "";
const compact = value => String(value ?? "").replace(/\s+/g, " ").trim();
const projectLink = p => "/projects/" + encodeURIComponent(p.slug || p.id);
const summary = (value, limit = 290) => {
  const text = compact(value);
  if (text.length <= limit) return text;
  return text.slice(0, limit).replace(/\s+\S*$/, "") + "…";
};

export function suggestedQuestions({ personalInfo: info, projects }) {
  return [
    "Tell me about " + info.name,
    ...projects.filter(p => p.title).slice(0, 2).map(p => "Tell me about " + shortTitle(p)),
    "What are his skills?", "Where can I download his resume?", "How can I contact him?",
  ];
}

// Match direct lookups only. Comparisons, compound questions and follow-ups go to Gemini.
export function quickAnswer(input, data) {
  const { personalInfo: info, projects, skills, certifications, education } = data;
  const q = compact(input).toLowerCase().replace(/[?!.।]+$/, "");
  const hi = /[\u0900-\u097f]/.test(q);
  const hinglish = !hi && /\b(batao|bataiye|kaun|kya|kaise|uske|uski|iske|ki|ke|hai|hain|dikhao)\b/.test(q);
  const lang = (en, hindi, roman) => hi ? hindi : hinglish ? roman : en;
  const name = info.name || "";
  const names = [name, info.firstName, name.split(" ")[0]].filter(Boolean).map(n => compact(n).toLowerCase()).sort((a,b) => b.length-a.length);
  const subject = names.find(n => q.includes(n));
  const question = (subject ? q.replace(subject, "him") : q).replace(/(?:खुस्तर|खुस्टर|खुश्तर|ख़ुस्तर)(?: हुसैन)?/g, "him");
  const definitions = {
    java: "Java is a statically typed language that runs on the JVM. It is widely used to build backend services.",
    "spring boot": "Spring Boot uses auto-configuration and embedded servers to simplify building and running Java applications.",
    git: "Git is a distributed version control system for tracking code changes and collaborating through branches.",
    github: "GitHub hosts Git repositories and provides code review, issues and automation tools.",
  };
  const concept = q.match(/^(?:what is|explain) (java|spring boot|git|github)$/)?.[1];
  if (concept) {
    const example = projects.find(p => p.technologies?.some(t => t.toLowerCase() === concept));
    return definitions[concept] + (example ? "\n\n" + name + " used it in [" + shortTitle(example) + "](" + projectLink(example) + ")." : "");
  }
  const work = "[Projects](#projects)";
  const cv = "[Resume](/resume)";
  if (/^(hi|hey|hello|namaste|नमस्ते)( friday)?$/.test(q)) {
    return lang("Hi! Ask me about " + name + "’s projects, skills or experience.", "नमस्ते! आप " + name + " के काम, स्किल्स या पढ़ाई के बारे में पूछ सकते हैं।", "Namaste! " + name + " ke projects ya skills ke baare mein poochiye.");
  }
  if (/^(who is (him|he)|(?:tell me |more )?about (him|the developer)|introduce him|him (?:kaun hai|कौन है|कौन हैं|के बारे में बताओ|के बारे में बताइए)|(?:him|उसके|उनके) (?:ke (?:baare|bare) (?:me|mein) (?:batao|bataiye)|के बारे में बताओ|के बारे में बताइए)|(?:उसके|उनके) बारे में बताओ)$/.test(question)) {
    const role = info.titles?.[0] || info.currentRole;
    const intro = role ? lang("**" + name + "** is a **" + role + "**" + (info.location ? " based in " + info.location : "") + ".",
      "**" + name + "** एक **" + role + "** हैं।", "**" + name + "** ek **" + role + "** hain.") : "**" + name + "**";
    const p = projects.find(p => p.title && p.shortDescription);
    const example = p && "[" + shortTitle(p) + "](" + projectLink(p) + ") — " + summary(p.shortDescription, 170);
    if (hi || hinglish) {
      const stack = p?.technologies?.slice(0, 4).join(", ");
      const project = p && "[" + shortTitle(p) + "](" + projectLink(p) + ")";
      return [intro, info.location && lang("", "स्थान · ", "Location · ") + info.location,
        project && stack && lang("", "इन्होंने " + project + " में " + stack + " का इस्तेमाल किया है।",
          "Inhone " + project + " mein " + stack + " use kiya hai."), work + " · " + cv].filter(Boolean).join("\n\n");
    }
    return [intro, summary(info.bio || info.shortBio), example, work + " · " + cv].filter(Boolean).join("\n\n");
  }
  if (/^(?:where can i download (?:his |the )?|download |show (?:me )?|him ka )?(?:resume|résumé|cv|रिज्यूमे)(?: link| dikhao| दो)?$/.test(question)) return cv;
  if (/^(?:how (?:can|do) i )?(?:contact|reach)(?: (?:him|details))?$|^(?:email|phone|contact info|him se contact kaise kare|संपर्क)$/.test(question)) {
    return ["**" + name + "**", info.email && "[Email](mailto:" + info.email + ") · " + info.email,
      info.phone, info.linkedin && "[LinkedIn](" + info.linkedin + ")", info.github && "[GitHub](" + info.github + ")", "[Contact form](#contact)"].filter(Boolean).join("\n");
  }
  const topic = question.replace(/^(?:what are |show me |list |tell me about )?((?:his|him's|him|uske|uski|उनकी|उसकी) )?(?:(?:ki|ke|की|के|technical) )?/, "").replace(/ (?:batao|dikhao|kya hai|kya hain|बताओ|क्या हैं|दिखाओ)$/, "");
  const list = (rows, url, title) => rows.length ? rows.join("\n") + "\n\n[" + title + "](" + url + ")" : null;
  if (/^(skills|tech stack|स्किल्स)$/.test(topic)) return list(skills.map(s => "• **" + s.title + "** — " + (s.items || []).join(", ")), "#skills", "Skills");
  if (/^(projects|प्रोजेक्ट्स)$/.test(topic)) return list(projects.slice(0,5).map(p => "• [" + shortTitle(p) + "](" + projectLink(p) + ") — " + summary(p.shortDescription,110)), "#projects", "All projects");
  if (/^(education|degree|पढ़ाई)$/.test(topic)) return list(education.map(e => "• " + [e.degree,e.field,e.institution,e.duration].filter(Boolean).join(" · ")), "#education", "Education");
  if (/^(certificates|certifications)$/.test(topic)) return list(certifications.map(c => "• " + [c.title,c.organization,c.date].filter(Boolean).join(" · ")), "#certifications", "Certificates");
  const title = q.replace(/^(tell me about (the )?|what is |show me )/, "").replace(/ project$/, "");
  const project = projects.find(p => shortTitle(p).toLowerCase() === title || p.title?.toLowerCase() === title);
  if (project && title) return ["**" + project.title + "**", summary(project.shortDescription || project.fullDescription),
    project.technologies?.join(" · "), "[View project](" + projectLink(project) + ")"].filter(Boolean).join("\n\n");
  return null;
}

export function portfolioFacts(data, question) {
  const { personalInfo: info, projects, certifications, skills, education, socialLinks } = data;
  const terms = new Set(question.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter(w => w.length > 2));
  const score = p => [shortTitle(p), ...(p.technologies || [])].reduce((n,v) => n + (terms.has(v.toLowerCase()) ? 1 : 0), 0);
  const facts = {
    profile: [info.name, info.titles, info.currentRole, info.location, info.bio, info.shortBio, info.lookingFor, info.yearsOfExperience],
    contact: [info.email, info.phone, info.github, info.linkedin],
    socials: socialLinks.filter(s => s.showInContact !== false).map(s => [s.platform || s.name,s.url]),
    skills: skills.map(s => [s.title,s.items]),
    projects: [...projects].sort((a,b) => score(b)-score(a)).map((p,i) => ({
      title:p.title, stack:p.technologies, summary:summary(p.shortDescription || p.fullDescription),
      path:projectLink(p), demo:p.liveUrl, repo:p.githubUrl,
      ...(i < 2 || score(p) ? { features:p.features?.slice(0,5), implementation:summary(p.technicalImplementation,420),
        problem:summary(p.problemStatement,220), solution:summary(p.solution,220) } : {}),
    })),
    education: education.map(e => [e.degree,e.field,e.institution,e.duration,e.score]),
    certificates: certifications.map(c => [c.title,c.organization,c.date,c.skillsLearned || c.skillsCovered]),
    extra: info.extraSections?.map(s => [s.title,s.description,s.items]),
    publicDetails: info.publicDetails,
  };
  return JSON.stringify(facts).slice(0, 20500);
}
