import SectionHeading from "./SectionHeading";

export default function ExtraSections({ sections }) {
  if (!Array.isArray(sections)) return null;
  return sections.map((section, index) => {
    if (typeof section?.title !== "string") return null;
    const items = Array.isArray(section.items) ? section.items.filter(item => typeof item === "string") : [];
    return <section key={index} id={"extra-" + index} className="py-16 px-6 max-w-[1200px] mx-auto text-slate-900 dark:text-slate-100">
      <SectionHeading title={section.title} subtitle={typeof section.description === "string" ? section.description : ""} />
      <div className={section.layout === "cards" ? "grid sm:grid-cols-2 lg:grid-cols-3 gap-5" : "max-w-3xl mx-auto space-y-3"}>
        {items.map((item, i) => {
          const [title, ...parts] = item.split("|");
          const body = parts.join("|").trim();
          const style = "rounded-2xl p-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm";
          const content = body && <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">{body}</p>;
          return section.layout === "faq" && body
            ? <details key={i} className={style}><summary className="font-semibold cursor-pointer">{title.trim()}</summary>{content}</details>
            : <article key={i} className={style}><h3 className="font-semibold">{title.trim()}</h3>{content}</article>;
        })}
      </div>
    </section>;
  });
}
