import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import '../landing.css';
import LandingNav from '../components/landing/LandingNav';
import ProductDemo from '../components/landing/ProductDemo';
import LandingFooter from '../components/landing/LandingFooter';
import { HeroControls } from '../components/landing/HeroControls';

// Three.js is large: keep it out of the entry chunk used by login and app pages.
const HeroScene = lazy(() => import('../components/landing/HeroScene'));
import {
  Reveal,
  StatStrip,
  ConversationsSection,
  WorkspaceSection,
  CallsSection,
  CommitmentsSection,
  SecuritySection,
  InviteSection,
  ClosingSection,
} from '../components/landing/Sections';

const INSIDE = [
  { index: '01', label: 'Direct messages' },
  { index: '02', label: 'Groups' },
  { index: '03', label: 'Team workspaces' },
  { index: '04', label: 'Text & voice channels' },
  { index: '05', label: 'WebRTC calls' },
];

export default function LandingPage() {
  const heroRef = useRef(null);
  const [sceneShape, setSceneShape] = useState(0);

  // Keep the hero shape in step with the product chapter on screen.
  useEffect(() => {
    const chapters = [
      ['messages', 0],
      ['workspace', 1],
      ['calls', 2],
    ]
      .map(([id, shape]) => ({ el: document.getElementById(id), shape }))
      .filter((item) => item.el);
    if (!chapters.length) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const chapter = chapters.find((item) => item.el === entry.target);
          if (chapter) setSceneShape(chapter.shape);
        });
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
    );
    chapters.forEach((item) => observer.observe(item.el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="lp min-h-screen w-full bg-ink-900">
      <LandingNav />

      <main>
        {/* Hero */}
        <div ref={heroRef} className="relative isolate overflow-hidden">
          <Suspense fallback={null}>
            <HeroScene containerRef={heroRef} shape={sceneShape} />
          </Suspense>
          <section className="relative z-10 mx-auto w-full max-w-[1240px] px-5 pb-10 pt-28 sm:px-8 sm:pt-32 sm:pb-14 lg:px-10 lg:pt-36">
          <Reveal>
            <div className="flex items-center gap-3">
              <span className="h-1 w-1 rounded-full bg-emerald-400" />
              <span className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-paper-400">
                Messaging · Channels · Calls
              </span>
            </div>

            <h1 className="mt-7 max-w-[820px] font-display text-[clamp(2.7rem,6.8vw,5.2rem)] leading-[0.93] tracking-[-0.02em] text-paper">
              Every conversation your team has,{' '}
              <span className="italic text-paper-200">in one workspace.</span>
            </h1>
          </Reveal>

          <div className="mt-9 grid gap-10 lg:grid-cols-12 lg:gap-12">
            <Reveal delay={80} className="lg:col-span-7">
              <p className="max-w-[540px] text-[15px] leading-[1.7] text-paper-200">
                Direct messages with read receipts, groups with real admins, team channels with
                server-enforced roles, and WebRTC calls — running on your own MongoDB instead of
                someone else&apos;s queue.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to="/register"
                  className="group inline-flex items-center gap-2 rounded-md bg-paper px-4 py-2.5 text-[13.5px] font-medium text-ink-900 transition-colors hover:bg-white"
                >
                  Create an account
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  to="/login"
                  className="group inline-flex items-center gap-2 rounded-md border border-white/[0.12] px-4 py-2.5 text-[13.5px] text-paper-200 transition-colors hover:border-white/25 hover:text-paper"
                >
                  Sign in
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </div>

              <p className="mt-4 font-mono text-[9.5px] uppercase tracking-[0.14em] text-paper-500">
                No credit card · self-hosted · 18 screens
              </p>
            </Reveal>

            <Reveal delay={140} className="lg:col-span-4 lg:col-start-9">
              <div className="rounded-xl border border-white/[0.08] bg-ink-950/75 p-4 backdrop-blur-md">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-paper-500">
                  Inside Kord
                </p>
                <ul className="mt-3 divide-y divide-white/[0.07] border-y border-white/[0.07]">
                  {INSIDE.map((item) => (
                    <li key={item.index} className="flex items-center gap-3 py-2.5">
                      <span className="font-mono text-[9.5px] text-paper-500">{item.index}</span>
                      <span className="text-[12.5px] text-paper-200">{item.label}</span>
                    </li>
                  ))}
                </ul>
                <HeroControls shape={sceneShape} onChange={setSceneShape} />
              </div>
            </Reveal>
          </div>
          </section>
        </div>

        {/* Live workspace preview */}
        <section className="mx-auto mt-16 w-full max-w-[1240px] px-5 sm:mt-20 sm:px-8 lg:px-10">
          <Reveal>
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-paper-500">
                Inside a workspace
              </span>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-paper-500">
                interactive · 3 views
              </span>
            </div>
            <ProductDemo />
          </Reveal>
        </section>

        <StatStrip />

        <ConversationsSection />
        <WorkspaceSection />
        <CallsSection />
        <CommitmentsSection />
        <SecuritySection />
        <InviteSection />
        <ClosingSection />
      </main>

      <LandingFooter />
    </div>
  );
}
