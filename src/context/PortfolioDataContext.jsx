import { buildPlan } from "../utils/adminPlan";
import { mergeResume } from "../utils/resumeImport";
import { useAdminSession } from "./useAdminSession";
import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import {
  fetchCloudPortfolio,
  saveCloudPortfolio,
  getSupabaseCredentials,
  uploadImageToSupabase,
  uploadResumeToSupabase,
  getSupabase,
} from "../utils/supabaseClient";

const PortfolioDataContext = createContext(null);

function routeKeys(records) {
  return new Set(records.flatMap(({ id, slug }) =>
    [id, slug].map((key) => String(key ?? "").trim().toLowerCase())
  ));
}

function uniqueRoute(records, value, fallback) {
  const base = String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || fallback;
  const taken = routeKeys(records);
  let route = base;
  for (let i = 2; taken.has(route); i++) route = base + "-" + i;
  return route;
}

export function PortfolioDataProvider({ children }) {
  const { isAdminAuthenticated, adminAccess, logoutAdmin } = useAdminSession();
  const cloudStatus = getSupabaseCredentials();
  const [row, setRow] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [syncError, setSyncError] = useState(false);
  const latest = useRef(null);
  const revision = useRef(null);
  const pendingSave = useRef(Promise.resolve());
  const sequence = useRef({ id: 0 });
  const channel = useRef(null);

  const applyRow = useCallback(next => {
    latest.current = next.payload;
    revision.current = next.updatedAt;
    setRow(next);
    setLoadError("");
    setSyncError(false);
  }, []);

  const refresh = useCallback(async () => {
    const id = ++sequence.current.id;
    try {
      const next = await fetchCloudPortfolio();
      if (id !== sequence.current.id) return false;
      applyRow(next);
      return true;
    } catch (error) {
      if (id === sequence.current.id) {
        setLoadError(error.message);
        setSyncError(true);
      }
      return false;
    }
  }, [applyRow]);

  useEffect(() => {
    // Events can only trigger a read under RLS. Their payload is never rendered.
    const client = getSupabase();
    const check = () => { if (!document.hidden) void refresh(); };
    const requests = sequence.current;
    const initial = setTimeout(refresh, 0);
    let hasConnected = false;
    const realtime = client?.channel("portfolio_live_channel")
      .on("postgres_changes", { event: "*", schema: "public", table: "portfolio_data" }, check)
      .subscribe(status => {
        // The initial read is already in flight. Avoid replacing it with a
        // second read when the first realtime connection comes online.
        if (status === "SUBSCRIBED" && hasConnected) check();
        if (status === "SUBSCRIBED") hasConnected = true;
      });
    const tabs = window.BroadcastChannel ? new BroadcastChannel("portfolio_state_broadcast") : null;
    channel.current = tabs;
    tabs?.addEventListener("message", check);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    // Realtime may be disabled on the database or interrupted by the network.
    const interval = window.setInterval(check, 60000);
    return () => {
      requests.id++;
      clearTimeout(initial);
      clearInterval(interval);
      if (realtime) client.removeChannel(realtime);
      channel.current = null;
      tabs?.close();
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);

  const { personalInfo, projects, skills, certifications, education, socialLinks } = row?.payload || {};

  const syncNowToCloud = async () => ({ success: await refresh(), message: "Could not refresh from Supabase." });
  const uploadImageFile = uploadImageToSupabase;
  const publishReviewed = async prepare => {
    if (!isAdminAuthenticated) throw new Error("Please sign in again.");
    const publish = async () => {
      const current = latest.current;
      const updates = prepare(current);
      try {
        const saved = await saveCloudPortfolio({ ...current, ...updates }, revision.current);
        sequence.current.id++;
        applyRow(saved);
        channel.current?.postMessage({ type: "PORTFOLIO_UPDATED" });
      } catch (error) {
        setSyncError(true);
        throw error;
      }
    };
    const task = pendingSave.current.then(publish, publish);
    pendingSave.current = task;
    await task;
  };

  const commitChange = updates => {
    const base = row.updatedAt;
    return publishReviewed(() => {
      if (revision.current !== base) throw new Error("Portfolio changed. Please review and retry.");
      return updates;
    });
  };

  const publishAdminPlan = (actions, preview) => publishReviewed((current) => {
    const { updates, changes } = buildPlan(current, actions);
    if (JSON.stringify(changes) !== JSON.stringify(preview)) {
      throw new Error("Portfolio changed. Ask FRIDAY to refresh the draft before publishing.");
    }
    return updates;
  });

  // Reuse a completed upload if saving the portfolio row fails and the user retries.
  const resumeUploads = useRef(new WeakMap());
  const uploadResumeFile = async (file, selected) => {
    if (!isAdminAuthenticated) throw new Error("Please sign in again.");
    const url = resumeUploads.current.get(file) || await uploadResumeToSupabase(file);
    resumeUploads.current.set(file, url);
    await publishReviewed((current) => {
      const updates = mergeResume(current, selected);
      updates.personalInfo = {
        ...(updates.personalInfo || current.personalInfo),
        resumeUrl: url, resumePdfUrl: url, resumeFileName: file.name,
      };
      return updates;
    });
    resumeUploads.current.delete(file);
  };

  const updatePersonalInfo = async (updatedFields) => {
    const prev = latest.current.personalInfo;
    const parts = updatedFields.name?.trim().split(/\s+/);
    const nextPersonalInfo = {
      ...prev,
      ...updatedFields,
      firstName: updatedFields.firstName || parts?.[0] || prev.firstName,
      lastName: updatedFields.lastName ?? (parts?.[0] ? parts.slice(1).join(" ") : prev.lastName),
      initials: updatedFields.initials || (parts?.[0]
        ? (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase()
        : prev.initials),
      titles: Array.isArray(updatedFields.titles) ? updatedFields.titles : prev.titles,
    };
    await commitChange({ personalInfo: nextPersonalInfo });
  };

  // Projects CRUD
  const addProject = async (newProject) => {
    const projects = latest.current.projects;
    const slug = uniqueRoute(projects, newProject.slug || newProject.title, "project");

    const projectWithId = {
      ...newProject,
      id: newProject.id && !routeKeys(projects).has(String(newProject.id).trim().toLowerCase()) ? newProject.id : slug,
      slug,
      status: newProject.status || "featured",
      technologies: Array.isArray(newProject.technologies)
        ? newProject.technologies
        : [],
      features: Array.isArray(newProject.features) ? newProject.features : [],
    };

    const nextProjects = [projectWithId, ...projects];
    await commitChange({ projects: nextProjects });
    return projectWithId;
  };

  const updateProject = async (id, updatedProject) => {
    const projects = latest.current.projects;
    const targetId = String(id || "").trim();
    const nextProjects = projects.map((p) => {
      const isMatch =
        String(p.id).trim() === targetId ||
        (p.slug && p.slug.trim().toLowerCase() === targetId.toLowerCase());

      if (!isMatch) return p;

      return {
        ...p,
        ...updatedProject,
        id: p.id,
        slug: updatedProject.slug && updatedProject.slug !== p.slug
          ? uniqueRoute(projects.filter((item) => item !== p), updatedProject.slug, p.slug || targetId)
          : p.slug || targetId,
        technologies: Array.isArray(updatedProject.technologies)
          ? updatedProject.technologies
          : p.technologies || [],
        features: Array.isArray(updatedProject.features)
          ? updatedProject.features
          : p.features || [],
      };
    });

    await commitChange({ projects: nextProjects });
    return nextProjects;
  };

  const deleteProject = async (id) => {
    const projects = latest.current.projects;
    const targetId = String(id || "").trim();
    const nextProjects = projects.filter(
      (p) =>
        String(p.id).trim() !== targetId &&
        (!p.slug || p.slug.trim().toLowerCase() !== targetId.toLowerCase())
    );

    await commitChange({ projects: nextProjects });
    return nextProjects;
  };

  // Skills CRUD
  const addSkillCategory = async (newCategory) => {
    const skills = latest.current.skills;
    const categoryWithId = {
      ...newCategory,
      id: newCategory.id || `skill-${Date.now()}`,
      icon: newCategory.icon || "Code2",
      items: Array.isArray(newCategory.items) ? newCategory.items : [],
    };
    const nextSkills = [...skills, categoryWithId];
    await commitChange({ skills: nextSkills });
    return categoryWithId;
  };

  const updateSkillCategory = async (id, updatedCategory) => {
    const skills = latest.current.skills;
    const targetId = String(id || "").trim();
    const nextSkills = skills.map((s) =>
      String(s.id).trim() === targetId
        ? {
            ...s,
            ...updatedCategory,
            items: Array.isArray(updatedCategory.items)
              ? updatedCategory.items
              : s.items || [],
          }
        : s
    );
    await commitChange({ skills: nextSkills });
    return nextSkills;
  };

  const deleteSkillCategory = async (id) => {
    const skills = latest.current.skills;
    const targetId = String(id || "").trim();
    const nextSkills = skills.filter((s) => String(s.id).trim() !== targetId);
    await commitChange({ skills: nextSkills });
    return nextSkills;
  };

  // Certifications CRUD
  const addCertification = async (newCert) => {
    const certifications = latest.current.certifications;
    const slug = uniqueRoute(certifications, newCert.slug || newCert.title, "cert");

    const skills = Array.isArray(newCert.skillsLearned) && newCert.skillsLearned.length > 0
      ? newCert.skillsLearned
      : Array.isArray(newCert.skillsCovered)
      ? newCert.skillsCovered
      : [];
    const desc = (newCert.description || newCert.fullDescription || newCert.shortDescription || "").trim();
    const credUrl = (newCert.credentialUrl || newCert.verificationUrl || "").trim();
    const credId = (newCert.verificationCode || newCert.credentialId || "").trim();

    const certWithId = {
      ...newCert,
      id: newCert.id && !routeKeys(certifications).has(String(newCert.id).trim().toLowerCase()) ? newCert.id : slug,
      slug,
      skillsLearned: skills,
      skillsCovered: skills,
      description: desc,
      fullDescription: newCert.fullDescription || desc,
      shortDescription: newCert.shortDescription || (desc.length > 150 ? desc.slice(0, 147) + "..." : desc),
      credentialUrl: credUrl,
      verificationUrl: credUrl,
      verificationCode: credId,
      credentialId: credId,
      image: newCert.image || "",
    };
    const nextCerts = [...certifications, certWithId];
    await commitChange({ certifications: nextCerts });
    return certWithId;
  };

  const updateCertification = async (id, updatedCert) => {
    const certifications = latest.current.certifications;
    const targetId = String(id || "").trim();
    const nextCerts = certifications.map((c) => {
      if (String(c.id).trim() === targetId) {
        const skills = Array.isArray(updatedCert.skillsLearned)
          ? updatedCert.skillsLearned
          : Array.isArray(updatedCert.skillsCovered)
          ? updatedCert.skillsCovered
          : c.skillsLearned || c.skillsCovered || [];
        const desc = (updatedCert.description ?? updatedCert.fullDescription ?? updatedCert.shortDescription ?? c.description ?? c.fullDescription ?? c.shortDescription ?? "").trim();
        const credUrl = (updatedCert.credentialUrl ?? updatedCert.verificationUrl ?? c.credentialUrl ?? c.verificationUrl ?? "").trim();
        const credId = (updatedCert.verificationCode ?? updatedCert.credentialId ?? c.verificationCode ?? c.credentialId ?? "").trim();

        return {
          ...c,
          ...updatedCert,
          id: c.id,
          slug: c.slug,
          skillsLearned: skills,
          skillsCovered: skills,
          description: desc,
          fullDescription: updatedCert.fullDescription || desc,
          shortDescription: updatedCert.shortDescription || (desc.length > 150 ? desc.slice(0, 147) + "..." : desc),
          credentialUrl: credUrl,
          verificationUrl: credUrl,
          verificationCode: credId,
          credentialId: credId,
          image: updatedCert.image !== undefined ? updatedCert.image : c.image || "",
        };
      }
      return c;
    });
    await commitChange({ certifications: nextCerts });
    return nextCerts;
  };

  const deleteCertification = async (id) => {
    const certifications = latest.current.certifications;
    const targetId = String(id || "").trim();
    const nextCerts = certifications.filter((c) => String(c.id).trim() !== targetId);
    await commitChange({ certifications: nextCerts });
    return nextCerts;
  };

  // Education CRUD
  const addEducation = async (newEdu) => {
    const education = latest.current.education;
    const eduWithId = {
      ...newEdu,
      id: newEdu.id || `edu-${Date.now()}`,
      coursework: Array.isArray(newEdu.coursework) ? newEdu.coursework : [],
      highlights: Array.isArray(newEdu.highlights) ? newEdu.highlights : [],
    };
    const nextEdu = [...education, eduWithId];
    await commitChange({ education: nextEdu });
    return eduWithId;
  };

  const updateEducation = async (id, updatedEdu) => {
    const education = latest.current.education;
    const targetId = String(id || "").trim();
    const nextEdu = education.map((e) =>
      String(e.id).trim() === targetId
        ? {
            ...e,
            ...updatedEdu,
            subjects: Array.isArray(updatedEdu.coursework) ? updatedEdu.coursework : e.subjects,
            coursework: Array.isArray(updatedEdu.coursework)
              ? updatedEdu.coursework
              : e.coursework || [],
            highlights: Array.isArray(updatedEdu.highlights)
              ? updatedEdu.highlights
              : e.highlights || [],
          }
        : e
    );
    await commitChange({ education: nextEdu });
    return nextEdu;
  };

  const deleteEducation = async (id) => {
    const education = latest.current.education;
    const targetId = String(id || "").trim();
    const nextEdu = education.filter((e) => String(e.id).trim() !== targetId);
    await commitChange({ education: nextEdu });
    return nextEdu;
  };

  // Social Links CRUD
  const addSocialLink = async (newSocial) => {
    const socialLinks = latest.current.socialLinks;
    const socialWithId = {
      ...newSocial,
      id: newSocial.id || `social-${Date.now()}`,
      platform: newSocial.platform || newSocial.name || "Link",
      url: newSocial.url || "",
      username: newSocial.username !== undefined ? newSocial.username : (newSocial.handle || ""),
      icon: newSocial.icon || newSocial.iconName || "globe",
      iconName: newSocial.iconName || newSocial.icon || "globe",
    };
    const nextSocials = [...socialLinks, socialWithId];
    await commitChange({ socialLinks: nextSocials });
    return socialWithId;
  };

  const updateSocialLink = async (id, updatedSocial) => {
    const socialLinks = latest.current.socialLinks;
    const targetId = String(id || "").trim();
    const nextSocials = socialLinks.map((s) => {
      if (String(s.id).trim() === targetId) {
        return {
          ...s,
          ...updatedSocial,
          id: s.id,
          platform: updatedSocial.platform || updatedSocial.name || s.platform || "Link",
          url: updatedSocial.url || s.url || "",
          username: updatedSocial.username !== undefined ? updatedSocial.username : (s.username || ""),
          icon: updatedSocial.icon || updatedSocial.iconName || s.icon || "globe",
          iconName: updatedSocial.iconName || updatedSocial.icon || s.iconName || "globe",
        };
      }
      return s;
    });
    await commitChange({ socialLinks: nextSocials });
    return nextSocials;
  };

  const deleteSocialLink = async (id) => {
    const socialLinks = latest.current.socialLinks;
    const targetId = String(id || "").trim();
    const nextSocials = socialLinks.filter((s) => String(s.id).trim() !== targetId);
    await commitChange({ socialLinks: nextSocials });
    return nextSocials;
  };

  // Export & Import
  const exportDataJSON = () => {
    const fullData = {
      version: "1.0",
      exportDate: new Date().toISOString(),
      personalInfo,
      projects,
      skills,
      certifications,
      education,
      socialLinks,
    };
    const blob = new Blob([JSON.stringify(fullData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `portfolio_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const importDataJSON = async (jsonString) => {
    try {
      const data = typeof jsonString === "string" ? JSON.parse(jsonString) : jsonString;
      const updates = {};
      const isRecord = (value) => value && typeof value === "object" && !Array.isArray(value);
      if (!isRecord(data)) throw new Error("Expected a portfolio backup.");
      for (const key of ["personalInfo", "projects", "skills", "certifications", "education", "socialLinks"]) {
        if (!(key in data)) continue;
        const value = data[key];
        const records = key === "personalInfo" ? [value] : value;
        if (!Array.isArray(records) || !records.every(isRecord)) {
          throw new Error("Invalid " + key + " data.");
        }
        for (const record of records) {
          if (key !== "personalInfo" && (!["string", "number"].includes(typeof record.id) || !String(record.id).trim())) {
            throw new Error("Missing record ID in " + key + ".");
          }
          for (const field of ["slug", "name", "title", "description", "image", "url", "institution", "platform", "credentialUrl", "verificationUrl"]) {
            if (record[field] != null && typeof record[field] !== "string") {
              throw new Error("Invalid " + field + " in " + key + ".");
            }
          }
          for (const field of ["subjects", "titles", "items", "features", "technologies", "skillsCovered", "skillsLearned", "highlights", "coursework"]) {
            if (field in record && (!Array.isArray(record[field]) || !record[field].every((item) => typeof item === "string"))) {
              throw new Error("Invalid " + field + " list.");
            }
          }
        }
        if (key !== "personalInfo") {
          const ids = new Set(records.map((record) => String(record.id).trim()));
          if (ids.size !== records.length) throw new Error("Duplicate IDs in " + key + ".");
          if (key === "projects" || key === "certifications") {
            const routes = new Set();
            for (const record of records) {
              for (const route of routeKeys([record])) {
                if (!route) continue;
                if (routes.has(route)) throw new Error("Duplicate route in " + key + ".");
                routes.add(route);
              }
            }
          }
        }
        updates[key] = key === "personalInfo" ? { ...latest.current.personalInfo, ...value } : value;
      }
      if (!Object.keys(updates).length) throw new Error("No portfolio data found.");
      await commitChange(updates);
      return { success: true, profileImported: Boolean(updates.personalInfo), message: "Portfolio data successfully imported!" };
    } catch (err) {
      return { success: false, message: "Import failed: " + err.message };
    }
  };

  if (!row || loadError) {
    if (loadError) {
      return (
        <main className="min-h-screen grid place-items-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">
          <div className="text-center space-y-4">
            <p role="alert">{loadError}</p>
            <button type="button" className="rounded-xl bg-blue-600 text-white px-5 py-2" onClick={refresh}>Try again</button>
          </div>
        </main>
      );
    }

    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white" aria-busy="true">
        <p role="status" className="sr-only">Loading portfolio</p>
        <div aria-hidden="true" className="mx-auto max-w-[1200px] px-6 pt-8 pb-12 animate-pulse motion-reduce:animate-none">
          <div className="h-14 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80 mb-8" />
          <div className="grid md:grid-cols-2 gap-8 items-center min-h-[440px]">
            <div className="mx-auto h-72 w-64 md:h-[390px] md:w-80 rounded-3xl bg-slate-200/80 dark:bg-slate-800/80" />
            <div className="space-y-5">
              <div className="h-5 w-28 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-12 w-4/5 rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-5 w-3/5 rounded-lg bg-slate-200 dark:bg-slate-800" />
              <div className="h-24 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80" />
              <div className="flex gap-3"><div className="h-11 w-32 rounded-xl bg-slate-200 dark:bg-slate-800" /><div className="h-11 w-32 rounded-xl bg-slate-200 dark:bg-slate-800" /></div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <PortfolioDataContext.Provider
      value={{
        // Data
        personalInfo,
        projects,
        skills,
        certifications,
        education,
        socialLinks,
        isAdminAuthenticated,
        adminAccess,

        // Auth
        logoutAdmin,

        // Mutators
        updatePersonalInfo,
        addProject,
        updateProject,
        deleteProject,
        addSkillCategory,
        updateSkillCategory,
        deleteSkillCategory,
        addCertification,
        updateCertification,
        deleteCertification,
        addEducation,
        updateEducation,
        deleteEducation,
        addSocialLink,
        updateSocialLink,
        deleteSocialLink,

        // Cloud & Image / Resume Storage
        cloudStatus,
        syncNowToCloud,
        syncError,
        uploadImageFile,
        uploadResumeFile,
        publishAdminPlan,

        // Utilities
        exportDataJSON,
        importDataJSON,
      }}
    >
      {children}
    </PortfolioDataContext.Provider>
  );
}

export function usePortfolioData() {
  const context = useContext(PortfolioDataContext);
  if (!context) {
    throw new Error("usePortfolioData must be used within a PortfolioDataProvider");
  }
  return context;
}
