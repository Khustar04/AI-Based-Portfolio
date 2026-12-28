import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "./context/ThemeContext";
import { PortfolioDataProvider, usePortfolioData } from "./context/PortfolioDataContext";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import AIAssistant from "./components/AIAssistant";
import ScrollToTop from "./components/ScrollToTop";
import HomePage from "./pages/HomePage";

// Code-split secondary routes for instantaneous initial loading
const ResumePage = lazy(() => import("./pages/ResumePage"));
const ProjectDetailPage = lazy(() => import("./pages/ProjectDetailPage"));
const CertificateDetailPage = lazy(() => import("./pages/CertificateDetailPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

function PageLoadingFallback() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
    </div>
  );
}

function AppLayout() {
  const location = useLocation();
  const { personalInfo, projects, certifications } = usePortfolioData();
  const { pathname } = location;
  const isAdminRoute = ["/admin", "/manage-portfolio"].includes(pathname);

  useEffect(() => {
    const decodeRouteValue = value => {
      try { return decodeURIComponent(value); } catch { return value; }
    };
    const routeSlug = pathname.split("/").filter(Boolean).at(-1) || "";
    const record = pathname.startsWith("/projects/")
      ? projects.find(item => [item.slug, item.id].some(value => String(value || "").toLowerCase() === decodeRouteValue(routeSlug).toLowerCase()))
      : pathname.startsWith("/certifications/")
        ? certifications.find(item => [item.slug, item.id].some(value => String(value || "").toLowerCase() === decodeRouteValue(routeSlug).toLowerCase()))
        : null;
    const name = personalInfo?.name || "Portfolio";
    const pageLabel = record?.title || (pathname === "/resume" ? "Resume" : pathname === "/" ? "" : "Page not found");
    const title = [pageLabel, name, !pageLabel ? personalInfo?.titles?.[0] : ""].filter(Boolean).join(" | ");
    const description = record?.shortDescription || record?.description || personalInfo?.shortBio || personalInfo?.bio || `${name}'s developer portfolio.`;
    const image = record?.image || personalInfo?.profilePhoto || "/logo.webp";
    const canonical = new URL(pathname, window.location.origin).href;
    const imageUrl = new URL(image, window.location.origin).href;
    document.title = title;

    const setMeta = (attribute, key, value) => {
      let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
      if (!element) {
        element = document.createElement("meta");
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
      }
      element.setAttribute("content", value);
    };
    setMeta("name", "description", description.slice(0, 300));
    setMeta("name", "author", name);
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", description.slice(0, 300));
    setMeta("property", "og:url", canonical);
    setMeta("property", "og:image", imageUrl);
    setMeta("name", "twitter:title", title);
    setMeta("name", "twitter:description", description.slice(0, 300));
    setMeta("name", "twitter:image", imageUrl);
    const canonicalLink = document.head.querySelector('link[rel="canonical"]');
    canonicalLink?.setAttribute("href", canonical);
  }, [pathname, personalInfo, projects, certifications]);

  return (
    <>
      <ScrollToTop />
      <div className="relative min-h-screen bg-slate-50/80 dark:bg-[#0b1120] text-gray-900 dark:text-gray-100 transition-colors duration-300 overflow-x-hidden">
        {/* Hardware-Accelerated Lightweight Background Ambient Glows */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10 gpu-layer">
          <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full ambient-glow-1" />
          <div className="absolute top-[35%] -left-40 w-[420px] h-[420px] rounded-full ambient-glow-2" />
          <div className="absolute bottom-20 -right-32 w-[450px] h-[450px] rounded-full ambient-glow-3" />
        </div>

        {!isAdminRoute && <Navbar />}
        <Suspense fallback={<PageLoadingFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/resume" element={<ResumePage />} />
            <Route path="/projects/:slug" element={<ProjectDetailPage />} />
            <Route path="/certifications/:slug" element={<CertificateDetailPage />} />
            <Route path="/manage-portfolio" element={<AdminPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
        {!isAdminRoute && <Footer />}
        {!isAdminRoute && <AIAssistant />}
      </div>
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <PortfolioDataProvider>
        <ReactLenis
          root
          options={{
            lerp: 0.09,
            duration: 1.1,
            smoothWheel: true,
            wheelMultiplier: 1,
            touchMultiplier: 1.5,
          }}
        >
          <MotionConfig reducedMotion="user">
            <BrowserRouter>
              <AppLayout />
            </BrowserRouter>
          </MotionConfig>
        </ReactLenis>
      </PortfolioDataProvider>
    </ThemeProvider>
  );
}
