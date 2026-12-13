import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import KordMark from '../common/KordMark';

const LINKS = [
  { href: '#product', label: 'Product' },
  { href: '#workspace', label: 'Workspace' },
  { href: '#security', label: 'Security' },
];

export default function LandingNav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        scrolled
          ? 'border-b border-white/[0.08] bg-ink-900/95 backdrop-blur-sm'
          : 'border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between px-5 sm:px-8 lg:px-10">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Kord home">
          <KordMark size="sm" />
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-paper">Kord</span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Sections">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-[13px] text-paper-200 transition-colors hover:text-paper"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <Link
            to="/login"
            className="rounded-md px-3 py-2 text-[13px] text-paper-200 transition-colors hover:text-paper"
          >
            Sign in
          </Link>
          <Link
            to="/register"
            className="group inline-flex items-center gap-1.5 rounded-md bg-paper px-3.5 py-2 text-[13px] font-medium text-ink-900 transition-colors hover:bg-white"
          >
            Open Kord
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}
