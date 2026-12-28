import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, Sun, Moon } from "lucide-react";
import { useLenis } from "lenis/react";
import { useTheme } from "../context/ThemeContext";
import { usePortfolioData } from "../context/PortfolioDataContext";

const navLinks = [
  { name: "Home", path: "/", type: "route" },
  { name: "Resume", path: "/resume", type: "route" },
  { name: "Projects", path: "/#projects", type: "hash" },
  { name: "Contact", path: "/#contact", type: "hash" },
];

const hamburgerLinks = [
  { name: "About", path: "/#about", type: "hash" },
  { name: "Skills", path: "/#skills", type: "hash" },
  { name: "Projects", path: "/#projects", type: "hash" },
  { name: "Certifications", path: "/#certifications", type: "hash" },
  { name: "Education", path: "/#education", type: "hash" },
  { name: "Resume", path: "/resume", type: "route" },
  { name: "Contact", path: "/#contact", type: "hash" },
];

export default function Navbar() {
  const { personalInfo } = usePortfolioData();
  const location = useLocation();
  const [openMenuPath, setOpenMenuPath] = useState(null);
  const isMenuOpen = openMenuPath === location.pathname;
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > 20);
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const lenis = useLenis();

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrolled = window.scrollY > 20;
          setIsScrolled((prev) => (prev !== scrolled ? scrolled : prev));
          ticking = false;
        });
        ticking = true;
      }
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNavClick = (link) => {
    if (link.type === "hash") {
      const id = link.path.replace("/#", "");
      if (location.pathname === "/") {
        const el = document.getElementById(id);
        if (el) {
          if (lenis) {
            lenis.scrollTo(el, { offset: -80 });
          } else {
            el.scrollIntoView();
          }
        }
      } else {
        navigate({ pathname: "/", hash: id });
      }
    }
    setOpenMenuPath(null);
  };

  return (
    <nav
      aria-label="Main navigation"
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 backdrop-blur-md ${
        isScrolled
          ? "bg-white/80 dark:bg-slate-900/80 shadow-md shadow-blue-500/5 border-b border-white/40 dark:border-slate-800/80"
          : "bg-white/65 dark:bg-slate-900/65 border-b border-white/20 dark:border-slate-800/40"
      }`}
    >
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex items-center justify-between h-16 md:h-20">
          {/* Logo */}
          <Link
            to="/"
            onClick={(e) => {
              if (location.pathname === "/") {
                e.preventDefault();
                if (lenis) lenis.scrollTo(0);
                else window.scrollTo({ top: 0, behavior: "smooth" });
              }
              setOpenMenuPath(null);
            }}
            className="flex items-center gap-3 shrink-0 transition-transform hover:scale-105"
          >
            <picture>
              <source srcSet="/logo.webp" type="image/webp" />
              <img
                src="/logo.png"
                alt="Portfolio logo"
                width="48"
                height="48"
                fetchPriority="high"
                decoding="async"
                className="h-10 md:h-12 w-auto object-contain drop-shadow-sm dark:brightness-0 dark:invert"
              />
            </picture>
            <span className="text-xl font-extrabold text-slate-800 dark:text-white">{personalInfo.name}</span>
          </Link>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center gap-1 bg-white/50 dark:bg-slate-800/50 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/60 dark:border-slate-700/60 shadow-sm">
            {navLinks.map((link) =>
              link.type === "route" ? (
                <Link
                  key={link.name}
                  to={link.path}
                  onClick={(e) => {
                    if (link.path === "/" && location.pathname === "/") {
                      e.preventDefault();
                      if (lenis) lenis.scrollTo(0);
                      else window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                    setOpenMenuPath(null);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === link.path
                      ? "bg-blue-600 text-white shadow-sm shadow-blue-500/30"
                      : "text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white/60 dark:hover:bg-slate-700/60"
                  }`}
                >
                  {link.name}
                </Link>
              ) : (
                <button
                  key={link.name}
                  onClick={() => handleNavClick(link)}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white/60 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
                >
                  {link.name}
                </button>
              )
            )}
          </div>

          {/* Right Side: Theme Toggle + Hamburger */}
          <div className="flex items-center gap-2.5">
            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-800/60 backdrop-blur-md border border-white/60 dark:border-slate-700/60 text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 shadow-sm transition-all cursor-pointer"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* Hamburger Button */}
            <button
              onClick={() => setOpenMenuPath(isMenuOpen ? null : location.pathname)}
              aria-expanded={isMenuOpen}
              aria-controls="mobile-navigation"
              className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-800/60 backdrop-blur-md border border-white/60 dark:border-slate-700/60 text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 shadow-sm transition-all cursor-pointer md:block"
              aria-label="Toggle menu"
            >
              {isMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile/Hamburger Menu with Frosted Glass */}
      <div
        id="mobile-navigation"
        aria-hidden={!isMenuOpen}
        inert={!isMenuOpen}
        className={`overflow-hidden transition-all duration-300 ease-in-out ${
          isMenuOpen ? "max-h-[500px] opacity-100" : "max-h-0 opacity-0"
        }`}
      >
        <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl border-t border-white/30 dark:border-slate-800/60 px-6 py-4 shadow-xl">
          <div className="flex flex-col gap-1.5">
            {hamburgerLinks.map((link) =>
              link.type === "route" ? (
                <Link
                  key={link.name}
                  to={link.path}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-blue-50/80 dark:hover:bg-slate-800/80 hover:text-blue-600 dark:hover:text-blue-400 transition-all border border-transparent hover:border-blue-100 dark:hover:border-blue-900/40"
                  onClick={() => setOpenMenuPath(null)}
                >
                  {link.name}
                </Link>
              ) : (
                <button
                  key={link.name}
                  onClick={() => handleNavClick(link)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-blue-50/80 dark:hover:bg-slate-800/80 hover:text-blue-600 dark:hover:text-blue-400 transition-all text-left cursor-pointer border border-transparent hover:border-blue-100 dark:hover:border-blue-900/40"
                >
                  {link.name}
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
