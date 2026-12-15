import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, X } from "lucide-react";
import { normalizeResume, sections } from "../utils/resumeImport";

const label = (field) => ({ name: "Name", phone: "Phone", location: "Address / City", title: "Category", items: "Skills (one per line)" })[field];

export default function ResumeImport({ file, data, error, onCancel, onPublish }) {
  const dialog = useRef(null);
  const [saving, setSaving] = useState("");
  const [notice, setNotice] = useState("");
  const [skipped, setSkipped] = useState({});
  const groups = Object.entries(data || {});
  const loading = !data && !error;
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (saving || loading) return;
    const form = new FormData(event.currentTarget);
    const raw = {};
    const onlyPdf = event.nativeEvent.submitter?.value === "pdf";
    if (onlyPdf && groups.length && !window.confirm("Publish the PDF without changing portfolio fields?")) return;
    if (!onlyPdf) {
      for (const [section, value] of groups) {
        const records = Array.isArray(value) ? value : [value];
        const selected = [];
        for (const [index, row] of records.entries()) {
          const id = section + index;
          if (skipped[id]) continue;
          const edited = {};
          for (const [field, original] of Object.entries(row)) {
            const text = form.get(id + field)?.trim();
            if (text) edited[field] = Array.isArray(original) ? text.split("\n") : text;
          }
          if (Object.keys(edited).length) selected.push(edited);
        }
        if (selected.length) raw[section] = Array.isArray(value) ? selected : selected[0];
      }
    }
    const result = normalizeResume(raw);
    if (!onlyPdf && !Object.keys(result).length) return setNotice("Select at least one valid entry or choose PDF only.");
    for (const [section, rows] of Object.entries(raw)) {
      const source = Array.isArray(rows) ? rows : [rows];
      const cleaned = Array.isArray(rows) ? result[section] : [result[section]];
      if (!cleaned || cleaned.length !== source.length || source.some((row, i) =>
        Object.keys(row).some((field) => !cleaned[i]?.[field]))) {
        return setNotice("Check the required fields in " + sections[section] + " or deselect the incomplete entry.");
      }
    }
    setSaving(onlyPdf ? "pdf" : "all");
    setNotice("");
    try {
      await onPublish(result);
    } catch (err) {
      setNotice(err.message || "Unable to publish. Please try again.");
      setSaving("");
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="import-heading" data-lenis-prevent
      onCancel={(event) => { event.preventDefault(); if (!saving) onCancel(); }}
      className="m-auto w-[94vw] max-w-3xl rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xl backdrop:bg-slate-950/65">
      <form onSubmit={submit} className="flex max-h-[88dvh] flex-col">
        <header className="flex items-start gap-3 border-b border-slate-200 dark:border-slate-700 p-5">
          <FileText className="mt-1 shrink-0 text-blue-600" />
          <div className="min-w-0 flex-1">
            <h2 id="import-heading" className="text-lg font-bold">{loading ? "Reading your resume" : "Review resume import"}</h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{file.name}</p>
          </div>
          <button type="button" disabled={Boolean(saving)} aria-label="Close import" onClick={onCancel}><X /></button>
        </header>
        <div className="overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
          {loading ? <p role="status" className="flex gap-3 py-6 text-sm"><Loader2 className="animate-spin" /> Extracting fields with Gemini…</p> :
            <p className="text-sm text-slate-600 dark:text-slate-300">{error || "Review your name, phone and location. Blank contact fields keep their current values. Projects and certificates stay unchanged."}</p>}
          {!loading && !error && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
              {data.skills?.some((_, index) => !skipped["skills" + index])
                ? "Publishing these fields replaces your entire Skills section. Only the skills in the checked categories below will remain."
                : "No skills selected. Your current Skills section will stay unchanged."}
            </p>
          )}
          {groups.map(([section, value]) => {
            const rows = Array.isArray(value) ? value : [value];
            return <details key={section} open className="rounded-xl border border-slate-200 dark:border-slate-700">
              <summary className="cursor-pointer p-4 text-sm font-bold">{sections[section]} · {rows.length}</summary>
              {rows.map((row, index) => {
                const id = section + index;
                return <div key={id} className="border-t border-slate-200 dark:border-slate-700 p-4">
                  <label className="flex gap-2 items-center text-sm font-semibold">
                    <input type="checkbox" disabled={Boolean(saving)} checked={!skipped[id]} onChange={(e) => setSkipped({ ...skipped, [id]: !e.target.checked })} />
                    {row.title || row.name || "Include profile"}
                  </label>
                  <fieldset disabled={Boolean(saving || skipped[id])} className="mt-3 grid sm:grid-cols-2 gap-3 disabled:opacity-50">
                    {Object.entries(row).map(([field, original]) => {
                      const list = Array.isArray(original);
                      const multiline = list || original.length > 65;
                      const props = { name: id + field, defaultValue: list ? original.join("\n") : original,
                        className: "block mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 p-2 text-sm font-normal bg-slate-50 dark:bg-slate-800" };
                      return <label key={field} className={"text-xs font-semibold " + (multiline ? "sm:col-span-2" : "")}>
                        {label(field)}
                        {multiline ? <textarea {...props} rows={Math.min(8, Math.max(3, list ? original.length : Math.ceil(original.length / 75)))} /> : <input {...props} />}
                      </label>;
                    })}
                  </fieldset>
                </div>;
              })}
            </details>;
          })}
        </div>
        {notice && <p role="alert" className="px-5 py-2 text-sm text-red-600 dark:text-red-400">{notice}</p>}
        <footer className="border-t border-slate-200 dark:border-slate-700 p-4 flex flex-wrap gap-3 justify-end items-center text-sm font-bold">
          <button type="button" disabled={Boolean(saving)} className="mr-auto" onClick={onCancel}>Cancel</button>
          {!loading && <button type="submit" value="pdf" disabled={Boolean(saving)} className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800">
            {saving === "pdf" ? "Saving…" : "Publish PDF only"}
          </button>}
          {groups.length > 0 && <button type="submit" value="all" disabled={Boolean(saving)} className="px-4 py-2 rounded-lg text-white bg-blue-600 disabled:opacity-60">
            {saving === "all" ? "Saving…" : "Publish PDF & fields"}
          </button>}
        </footer>
      </form>
    </dialog>
  );
}
