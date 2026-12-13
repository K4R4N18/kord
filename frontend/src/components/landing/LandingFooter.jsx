import React from 'react';
import { Link } from 'react-router-dom';
import KordMark from '../common/KordMark';

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Conversations', href: '#product' },
      { label: 'Workspace', href: '#workspace' },
      { label: 'Calls', href: '#product' },
      { label: 'Security', href: '#security' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Sign in', href: '/login' },
      { label: 'Create an account', href: '/register' },
      { label: 'Accept an invitation', href: '/login' },
    ],
  },
];

export default function LandingFooter() {
  return (
    <footer className="mx-auto mt-24 w-full max-w-[1240px] px-5 pb-10 sm:px-8 lg:px-10">
      <div className="border-t border-white/[0.08] pt-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-2.5">
              <KordMark size="sm" />
              <span className="text-[15px] font-semibold tracking-[-0.01em] text-paper">Kord</span>
            </div>
            <p className="mt-4 max-w-xs text-[12.5px] leading-relaxed text-paper-400">
              Unified team communication: direct messages, groups, team workspaces, channels and
              WebRTC calls in one self-hosted application.
            </p>
          </div>

          {COLUMNS.map((column) => (
            <div key={column.title} className="lg:col-span-3">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-paper-500">
                {column.title}
              </p>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) =>
                  link.href.startsWith('#') ? (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        className="text-[12.5px] text-paper-200 transition-colors hover:text-paper"
                      >
                        {link.label}
                      </a>
                    </li>
                  ) : (
                    <li key={link.label}>
                      <Link
                        to={link.href}
                        className="text-[12.5px] text-paper-200 transition-colors hover:text-paper"
                      >
                        {link.label}
                      </Link>
                    </li>
                  )
                )}
              </ul>
            </div>
          ))}

          <div className="lg:col-span-1" />
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-white/[0.08] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[9.5px] text-paper-500">
            Self-hosted — MongoDB · Express · Socket.IO · React
          </p>
          <p className="font-mono text-[9.5px] text-paper-500">© 2026 Kord</p>
        </div>
      </div>
    </footer>
  );
}
