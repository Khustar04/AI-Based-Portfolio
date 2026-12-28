<div align="center">

# ⚡ AI-Powered Developer Portfolio & CMS

[![Live Demo](https://img.shields.io/badge/Live-Demo-00C7B7?style=for-the-badge&logo=vercel&logoColor=white)](https://khustarhussain.vercel.app/)
[![React 19](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini_AI-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)

<p align="center">
  <b>A state-of-the-art, full-stack reactive developer portfolio engineered for Khustar Hussain.</b><br/>
  Featuring real-time multi-device Supabase cloud sync, Google Gemini streaming AI assistant (FRIDAY), MFA-protected CMS control panel, custom resume PDF cloud storage, and glassmorphic UI.
</p>

[Explore Features](#-key-features) • [Architecture](#-system-architecture) • [AI Integration](#-ai-assistant-friday-engineering) • [Getting Started](#-getting-started) • [Deployment](#-deployment-guide)

---

</div>

## 🌟 Key Features

### 🤖 1. FRIDAY — Embedded Gemini AI Assistant
- **SSE Real-Time Streaming**: Responses render progressively as text arrives through `ReadableStream` and server-sent events, reducing perceived wait time.
- Both chats clear after 60 minutes without a new message. Opening the panel does not extend the deadline. Visitor history is stored locally with its expiry and checked again on reopening. Admin chat and unpublished drafts stay in memory and also clear on logout. Adjust CHAT_MINUTES in src/utils/chatHistory.js.
- **Strict Portfolio-Oriented Guardrails**: Accurately explains Khustar's skills, projects, and architecture; rejects off-topic queries gracefully.
- Admin mode requires verified MFA and asks for confirmation before applying AI-generated changes.
- **Offline Smart Knowledge Fallback**: Seamless fallback engine when API keys are unconfigured or offline.

### ⚡ 2. 3-Layer Real-Time Multi-Device Synchronization
- The only published source is the JSONB payload of the main_portfolio row in Supabase portfolio_data. Initialize that row before serving the site. The UI and both assistants use the same data. No bundled profile or browser portfolio cache is used when a read fails.
- The admin panel updates the loaded revision and displays the row returned by Supabase. If another editor has saved a newer revision, refresh and review before retrying.
- Realtime, tab notifications, focus, network recovery and a one-minute visible-tab refresh trigger fresh database reads. Notifications never supply content directly.

### 🎛️ 3. Full-Featured MFA-Protected CMS Admin Panel (`/manage-portfolio`)
- **Profile & Bio Manager**: Real-time editor for titles, bio, location, contact, and experience.
- **Project Case Study Manager**: Add, edit, reorder, or delete projects with live tags, GitHub URLs, problem statements, and solutions.
- **Skills & Tech Stack Manager**: Categorized skill management with instant updates.
- **Certificates & Education Timelines**: Manage credential URLs, skills learned, institutions, and dates.
- **Resume auto-fill** - Select a PDF up to 5 MB from Profile & Bio or Edit Resume Page. The authenticated Edge Function sends it to Gemini. Review the name, phone, location and resume skills, edit values or deselect entries, then choose **Publish PDF & fields**. Selected skills replace the entire Skills section, including manually added skills. Duplicates are removed across categories. If no skills are found or selected, existing skills stay unchanged. Blank contact fields keep existing values. Projects, certifications and other sections remain manual. **Publish PDF only** replaces the download without applying suggestions. Cancel closes the preview without publishing. Published PDFs are public.
- **Custom Resume PDF Cloud Storage**: Upload custom `.pdf` files through the verified Edge Function to Supabase Storage with cache-busting CDN links (replaces obsolete generator scripts).
- **JSON Backup & Restore**: One-click full portfolio backup export and import.

### 🎨 4. Ultra-Smooth Glassmorphic UI/UX
- **Modern Glassmorphism**: Tailored backdrop filters, subtle glowing gradients, and dynamic light/dark mode toggles.
- **Snappy Micro-Animations**: Hardware-accelerated GPU transitions (`cubic-bezier(0.16, 1, 0.3, 1)`) for buttery-smooth modal entrances and section navigation.
- **Responsive Layout**: Layouts adapt across desktop, tablet, and mobile widths; verify final behavior on target browsers and devices.

---

## 🏗️ System Architecture

```mermaid
graph TD
    A[Client Browser / Mobile Visitor] -->|React 19 + Vite SPA| B[Portfolio State Context]
    B <-->|Postgres Changes| C[Supabase Cloud Realtime Channel]
    B <-->|PostgreSQL JSONB Update/Fetch| D[Supabase Database]
    B <-->|PDF / Image CDN URL| E[Supabase Storage Bucket]
    
    F[Admin Panel /manage-portfolio] -->|Supabase Auth + MFA| B
    
    G[AI Assistant FRIDAY] -->|Supabase Edge Function + SSE| H[Google Gemini API]
    G -->|Profile questions| I[Published Supabase snapshot]
    G -.->|Action Interceptor| B
```

---

## 🧠 AI Assistant (FRIDAY) Engineering

### Technical Highlights
1. The browser streams text from the rate-limited `portfolio-api` function. Only the server sends credentials to Gemini.
2. Common profile, skills, resume and project questions use the latest Supabase snapshot. Other questions stream from Gemini with recent turns and relevant portfolio evidence. Standard requests start with Gemini 3.5 Flash-Lite. Detailed questions try Gemini 4 Hydrogen first. The server also supports Gemini 3.1 Flash-Lite as a fallback. It switches before streaming on busy responses or a slow start, and temporarily skips unavailable models on the same worker. Free-tier quotas vary by Google project.
3. **Structured System Instruction**: Injects live portfolio snapshot (projects, skills, certs) as grounded ground truth to prevent hallucinations.
4. The verified admin editor sends instructions, recent turns, pending edits and selected portfolio fields to Gemini through the admin draft endpoint. Do not enter credentials. Drafts stay in memory and need an explicit **Publish changes** click. Review generated prose and suggested features for factual accuracy.
5. Ask FRIDAY to draft or revise profile and resume fields, projects, skills, education, certificates and social links. It can create homepage sections with cards, lists or expandable FAQs. Ask for revisions by title. The editor validates changes locally and saves the reviewed batch in one portfolio update. It cannot run arbitrary code or deploy application changes.
6. Admin tools open the relevant dashboard tab for uploads, imports, refresh and restoring saved data. Downloading a backup uses the existing export action. Offline answers are limited to visitor chat.

---

## 🚀 Tech Stack

| Domain | Technology |
| :--- | :--- |
| **Frontend Framework** | React 19 (SPA with React Router v7) |
| **Build Tool & Bundler** | Vite 8 |
| **Styling & Icons** | Custom CSS, Tailwind CSS v4, Lucide React |
| **Backend & Cloud Database** | Supabase (PostgreSQL, JSONB, Storage) |
| **Realtime Engine** | Supabase Realtime WebSockets & Broadcast Channels |
| **AI LLM Engine** | Google Gemini via Supabase Edge Functions |
| **Deployment & Hosting** | Vercel (CI/CD Git integration with SPA Rewrites) |

---

## 📦 Getting Started

### 1. Clone the Repository
```bash
git clone https://github.com/Khustar04/AI-Based-Portfolio.git
cd AI-Based-Portfolio
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Follow [the security setup and recovery guide](SECURITY.md) before deployment. Store the Gemini key only in Supabase Edge Function secrets. Never prefix it with `VITE_`.

Create a `.env` file in the root directory:
```env
# Optional Cloudflare Turnstile public key
VITE_TURNSTILE_SITE_KEY=your_turnstile_site_key_here

# Supabase Credentials
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key_here

# Optional Contact Form Sheet URL
VITE_GOOGLE_SHEET_URL=your_google_apps_script_url_here
```

### 4. Run Locally
```bash
npm run dev
```

### 5. Run Quality Checks
```bash
npm run lint
npm test
npm audit
npm run build
```
GitHub Actions runs these checks on pushes and pull requests to `main` with Node.js 22 and 24.

---

## 🚢 Deployment Guide

### Vercel Deployment
1. Import repository into [Vercel](https://vercel.com).
2. Add Environment Variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY`, `VITE_GOOGLE_SHEET_URL`).
3. Deploy! The `vercel.json` rewrite file handles SPA sub-routing automatically.

---

## 📄 License
No `LICENSE` file is currently included. The owner must choose a license before others can reuse or redistribute this project.

<div align="center">
  <b>Designed & Engineered with ❤️ by <a href="https://github.com/Khustar04">Khustar Hussain</a></b>
</div>
