import { CHAT_MINUTES } from "../utils/chatHistory";
import { useChatExpiry } from "../utils/useChatExpiry";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, Loader2, Sparkles, X, RotateCcw, PencilLine, Layers, FolderPlus } from "lucide-react";
import { adminPrompt, buildPlan, groundedActions, tools } from "../utils/adminPlan";
import { requestAdminDraft } from "../utils/aiAssistant";

const examples = [
  [PencilLine, "Rewrite bio", "Rewrite my bio and short bio for a Java backend role using my existing projects."],
  [FolderPlus, "Add project", "Add a project called LinkForge, a Java URL shortener. Draft the project details."],
  [Layers, "Create section", "Create an FAQ section using my skills and projects."],
];
const display = value => Array.isArray(value) ? value.join("\n") : String(value ?? "");
const label = value => value.replace(/[A-Z]/g, c => " " + c.toLowerCase());

export default function AdminStudio({ data, open, close }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState("");
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [tool, setTool] = useState("");
  const request = useRef(null);
  const editor = useRef(null);
  const feed = useRef(null);
  const preview = useRef(null);
  const { touch, setDeadline, expired } = useChatExpiry(open, 0, resetChat);

  function resetChat() {
    request.current?.abort();
    setDeadline(0);
    setBusy("");
    setDraft(null);
    setMessages([]);
    setError("");
    setInput("");
    setTool("");
  }
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (open) editor.current?.focus();
  }, [open]);
  useEffect(() => {
    if (!open || !feed.current) return;
    if (draft && !busy && messages.at(-1)?.content.startsWith("Draft ready.")) feed.current.scrollTop = preview.current.offsetTop - 12;
    else feed.current.scrollTop = feed.current.scrollHeight;
  }, [open, messages, draft, busy, tool]);

  function openTool(name) {
    if (!data.isAdminAuthenticated || !Object.hasOwn(tools, name)) return;
    if (name === "export") data.exportDataJSON();
    else {
      window.dispatchEvent(new CustomEvent("portfolio:tool", { detail: name }));
      close();
    }
    setTool("");
  }

  async function send() {
    const text = input.trim();
    if (!text || busy || !data.isAdminAuthenticated) return;
    if (expired()) return resetChat();
    const deadline = touch();
    const controller = new AbortController();
    request.current = controller;
    setInput("");
    setTool("");
    setError("");
    setBusy("Drafting");
    const next = [...messages, { role: "user", content: text }];
    setMessages(next);
    try {
      const result = await requestAdminDraft(adminPrompt(data, draft?.actions, text), messages, text, controller.signal);
      if (controller.signal.aborted) return;
      if (Date.now() >= deadline) return resetChat();
      if (result.actions.length) {
        const actions = groundedActions(result.actions, next.filter(m => m.role === "user").map(m => m.content).join("\n"), draft?.actions, data);
        const plan = buildPlan(data, actions);
        setDraft({ changes: plan.changes, actions });
      } else if (result.tool && Object.hasOwn(tools, result.tool)) setTool(result.tool);
      touch();
      setMessages([...next, { role: "assistant", content: result.actions.length ? "Draft ready. Check the suggested wording and features before publishing." : result.message || "What would you like to change?" }]);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (Date.now() >= deadline) return resetChat();
      setInput(text);
      setMessages(messages);
      setError((err.status === 429 ? "Too many requests. Please try again later." : err.status >= 500 ? "Gemini is unavailable. Please retry." : err.message) +
        (draft ? " Your previous draft is unchanged." : " Nothing was published."));
    } finally {
      if (!controller.signal.aborted) setBusy("");
    }
  }

  async function publish() {
    if (!draft || busy || !data.isAdminAuthenticated) return;
    if (draft.changes.some(c => c.op === "delete") && !window.confirm("Publish these changes, including the marked deletions?")) return;
    if (expired()) return resetChat();
    touch();
    setBusy("Publishing");
    setError("");
    try {
      await data.publishAdminPlan(draft.actions, draft.changes);
      const changed = draft.changes.filter(c => c.section === "personalInfo").flatMap(c => Object.keys(c.patch));
      window.dispatchEvent(new CustomEvent("portfolio:published", { detail: changed }));
      touch();
      setMessages(prev => [...prev, { role: "assistant", content: "Published " + draft.changes.map(c => c.label).join(", ") + "." }]);
      setDraft(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  if (!open) return null;
  return (
    <aside aria-label="FRIDAY editor" data-lenis-prevent onKeyDown={e => { if (e.key === "Escape") close(); }}
      className="fixed right-3 sm:right-6 bottom-22 z-[65] flex flex-col w-[min(460px,calc(100vw-24px))] h-[min(680px,calc(100dvh-104px))] rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm">
      <header className="flex items-center gap-3 p-4 bg-slate-950 text-white">
        <Sparkles className="text-amber-300" size={21} />
        <div className="flex-1"><h2 className="font-bold tracking-wide">FRIDAY <span className="text-indigo-300 font-normal">/ Portfolio editor</span></h2>
          <p className="text-xs text-slate-400">Chat and drafts clear after {CHAT_MINUTES} min idle</p></div>
        <button aria-label="New chat" disabled={!!busy} onClick={() => {
          if (draft && !window.confirm("Discard this draft and start again?")) return;
          resetChat();
        }}><RotateCcw size={17}/></button>
        <button aria-label="Close AI Assistant" onClick={close}><X size={20}/></button>
      </header>
      <div ref={feed} className="relative min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 bg-slate-50 dark:bg-slate-950">
        {!messages.length && <div className="space-y-3">
          <h3 className="text-xl font-bold tracking-tight">What should we update?</h3>
          <p className="text-slate-600 dark:text-slate-300">Send rough notes in Hindi, Hinglish or English. I’ll fill in the draft using your portfolio. You review before publishing.</p>
          <div className="grid gap-2">{examples.map(([Icon, title, prompt]) =>
            <button key={title} onClick={() => { setInput(prompt); editor.current.focus(); }}
              className="flex items-start gap-3 text-left rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800 hover:border-indigo-400">
              <Icon className="shrink-0 text-indigo-500" size={17}/><span><b>{title}</b><span className="block text-xs mt-1 text-slate-500 dark:text-slate-400">{prompt}</span></span>
            </button>)}</div>
        </div>}
        {messages.map((m,i) => <p key={i} className={"w-fit max-w-[95%] rounded-2xl p-3 whitespace-pre-wrap break-words " + (m.role === "user" ? "ml-auto bg-indigo-600 text-white" : "bg-white dark:bg-slate-800 shadow-sm")}>{m.content}</p>)}
        {tool && <button className="text-indigo-600 dark:text-indigo-300 font-bold" onClick={() => openTool(tool)}>{tools[tool]} →</button>}
        {draft && <div ref={preview} className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 overflow-hidden">
          <h3 className="font-bold p-3 bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">Review draft · {draft.changes.length} pending</h3>
          <p className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">Verify suggested details and claims. Ask for corrections before publishing.</p>
          {draft.changes.map(({ op, section, label: title, previous, patch }, i) =>
            <div key={i} className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2 break-words">
              <p className={"font-bold capitalize " + (op === "delete" ? "text-red-500" : "")}>{op} · {label(section)} / {title}</p>
              {Object.entries(patch).map(([field, value]) => <div key={field}>
                <span className="block text-xs capitalize font-semibold text-slate-500 dark:text-slate-400">{label(field)}</span>
                {display(previous?.[field]) && <del className="block whitespace-pre-line text-xs text-slate-500">{display(previous[field])}</del>}
                <span className="whitespace-pre-line">{display(value) || "(clear field)"}</span>
              </div>)}
            </div>)}
          <div className="flex items-center justify-between gap-3 p-3">
            <button disabled={!!busy} onClick={() => { touch(); setDraft(null); setError(""); setMessages(prev => [...prev, { role: "assistant", content: "Draft discarded." }]); }}>Discard</button>
            <button disabled={!!busy} onClick={publish} className="rounded-xl bg-indigo-600 text-white font-semibold px-4 py-2 flex gap-2 items-center disabled:opacity-50"><Check size={16}/>Publish changes</button>
          </div>
        </div>}
      </div>
      <div className="p-3 space-y-2 border-t border-slate-200 dark:border-slate-700">
        {busy && <p role="status" className="flex gap-2 items-center text-xs"><Loader2 className="animate-spin" size={15}/>{busy}…</p>}
        {error && <p role="alert" className="text-red-600 dark:text-red-400 text-xs">{error}</p>}
        <div className="flex gap-2 items-center">
          <select aria-label="Open admin tool" className="max-w-36 text-xs bg-transparent font-semibold dark:bg-slate-900" value="" onChange={e => openTool(e.target.value)}>
            <option value="">Admin tools</option>{Object.entries(tools).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{draft ? "Ask for revisions below" : "Shift + Enter for a new line"}</span>
        </div>
        <div className="flex gap-2 items-end rounded-2xl p-2 border border-slate-300 dark:border-slate-600 focus-within:border-indigo-500">
          <textarea ref={editor} rows={2} maxLength={4000} value={input} onChange={e => setInput(e.target.value)}
            aria-label="Ask AI Assistant" placeholder={draft ? "Make it shorter, add a feature…" : "Describe your update…"}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
            className="w-full p-1 max-h-32 bg-transparent resize-y outline-none" />
          <button aria-label="Send message" disabled={!!busy || !input.trim()} className="rounded-xl p-2 bg-indigo-600 text-white disabled:opacity-40" onClick={send}><ArrowUp size={18}/></button>
        </div>
      </div>
    </aside>
  );
}
