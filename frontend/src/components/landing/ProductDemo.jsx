import React, { useEffect, useState } from 'react';
import Avatar from './LandingAvatar';
import {
  AtSign,
  Check,
  CheckCheck,
  ChevronDown,
  Hash,
  Lock,
  Mic,
  MicOff,
  Monitor,
  Paperclip,
  PhoneOff,
  Pin,
  Plus,
  Search,
  Settings,
  Smile,
  Video,
  Volume2,
} from 'lucide-react';

const TABS = [
  { id: 'direct', label: 'Direct message', hint: '@nadia' },
  { id: 'channel', label: 'Channel', hint: '#design' },
  { id: 'voice', label: 'Voice room', hint: '#voice-lounge' },
];

const THREADS = {
  direct: {
    header: 'Nadia Sokolova',
    meta: '@nadia · direct message',
    composer: 'Message @nadia',
    messages: [
      {
        id: 'd1',
        initials: 'NS',
        name: 'Nadia',
        time: '09:41',
        text: 'Pushed the revised nav. The active state was doing too much, so I dropped it to a hairline.',
      },
      {
        id: 'd2',
        initials: 'YO',
        name: 'You',
        time: '09:42',
        text: 'Better. Does it hold at the 1280 breakpoint?',
        tick: 'read',
      },
      {
        id: 'd3',
        initials: 'NS',
        name: 'Nadia',
        time: '09:44',
        text: 'Holds. Labels stay in mono so they stop competing with the headings.',
        reaction: '2',
      },
    ],
  },
  channel: {
    header: '# design',
    meta: '12 members · pinned thread',
    composer: 'Message #design',
    messages: [
      {
        id: 'c1',
        initials: 'ML',
        name: 'Marcus',
        role: 'Admin',
        time: '08:12',
        text: 'Moved #announcements to admin-write-only. Members can still react and reply in thread.',
        pinned: true,
      },
      {
        id: 'c2',
        initials: 'PR',
        name: 'Priya',
        time: '08:15',
        text: "Then I'll put the release notes there and cross-post the summary to #general.",
      },
      {
        id: 'c3',
        initials: 'ML',
        name: 'Marcus',
        role: 'Admin',
        time: '08:16',
        text: 'Works. Expiry on the invite links is 7 days, 5 uses — worth saying out loud.',
      },
    ],
  },
};

const VOICE = [
  { initials: 'NS', name: 'Nadia', speaking: true, muted: false },
  { initials: 'ML', name: 'Marcus', speaking: false, muted: false },
  { initials: 'PR', name: 'Priya', speaking: false, muted: true },
  { initials: 'YO', name: 'You', speaking: false, muted: false },
];

const BARS = Array.from({ length: 34 }, (_, i) => ({
  height: 5 + ((i * 7) % 17),
  delay: (i % 9) * 0.08,
}));

function Sidebar() {
  return (
    <aside className="hidden w-[198px] shrink-0 border-r border-white/[0.07] px-3 py-3.5 md:block">
      <div className="flex items-center justify-between rounded-md px-1.5 py-1">
        <div className="flex items-center gap-2">
          <span className="grid h-5 w-5 place-items-center rounded border border-white/10 bg-white/[0.05] text-[9px] font-semibold text-paper">
            A
          </span>
          <span className="text-[12px] font-medium text-paper">Acme Studio</span>
        </div>
        <ChevronDown className="h-3 w-3 text-paper-500" />
      </div>

      <p className="mt-4 px-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-paper-500">
        Text channels
      </p>
      <div className="mt-1 space-y-0.5">
        {[
          { name: 'general', active: false },
          { name: 'design', active: true },
          { name: 'announcements', locked: true },
          { name: 'development', active: false },
        ].map((channel) => (
          <div
            key={channel.name}
            className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[12px] ${
              channel.active
                ? 'border-l-2 border-brand-500 bg-white/[0.05] pl-1 text-paper'
                : 'text-paper-400'
            }`}
          >
            <Hash className="h-3 w-3 shrink-0 opacity-60" />
            <span className="truncate">{channel.name}</span>
            {channel.locked && <Lock className="ml-auto h-2.5 w-2.5 shrink-0 opacity-50" />}
          </div>
        ))}
      </div>

      <p className="mt-4 px-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-paper-500">
        Voice
      </p>
      <div className="mt-1 flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[12px] text-paper-400">
        <Volume2 className="h-3 w-3 shrink-0 opacity-60" />
        <span className="truncate">voice-lounge</span>
        <span className="ml-auto rounded-full bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[9px] text-emerald-400">
          3
        </span>
      </div>

      <div className="mt-4 border-t border-white/[0.07] pt-3">
        <div className="flex items-center gap-2 px-1">
          <span className="relative">
            <Avatar initials="YO" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-ink-850 bg-emerald-400" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-paper-200">You</p>
            <p className="truncate font-mono text-[9px] text-paper-500">online</p>
          </div>
          <Settings className="ml-auto h-3 w-3 shrink-0 text-paper-500" />
        </div>
      </div>
    </aside>
  );
}

function Message({ message, index }) {
  return (
    <div
      className="lp-msg flex gap-2.5 px-4 py-1.5"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <Avatar initials={message.initials} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[12px] font-medium text-paper">{message.name}</span>
          {message.role && (
            <span className="rounded border border-white/10 px-1 py-px font-mono text-[8px] uppercase tracking-[0.12em] text-paper-400">
              {message.role}
            </span>
          )}
          {message.pinned && (
            <span className="inline-flex items-center gap-1 font-mono text-[9px] text-paper-500">
              <Pin className="h-2.5 w-2.5" /> pinned
            </span>
          )}
          <span className="font-mono text-[9px] text-paper-500">{message.time}</span>
          {message.tick === 'read' && (
            <span className="inline-flex items-center gap-1 font-mono text-[9px] text-emerald-400">
              <CheckCheck className="h-2.5 w-2.5" /> read
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[12.5px] leading-[1.5] text-paper-200">{message.text}</p>
        {message.reaction && (
          <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-paper-200">
            <Check className="h-2.5 w-2.5 text-emerald-400" />
            {message.reaction}
          </span>
        )}
      </div>
    </div>
  );
}

function VoiceRoom() {
  return (
    <div className="px-4 py-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {VOICE.map((person) => (
          <div
            key={person.name}
            className={`relative grid place-items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2 py-3.5 ${
              person.speaking ? 'lp-speaking' : ''
            }`}
          >
            <Avatar initials={person.initials} size="lg" />
            <p className="text-[10.5px] text-paper-200">{person.name}</p>
            <span className="absolute right-1.5 top-1.5 text-paper-500">
              {person.muted ? (
                <MicOff className="h-2.5 w-2.5 text-rose-400" />
              ) : (
                <Mic className="h-2.5 w-2.5" />
              )}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4 flex h-9 items-center gap-[3px] overflow-hidden rounded-md border border-white/[0.07] bg-white/[0.02] px-3">
        {BARS.map((bar, i) => (
          <span
            key={i}
            className="lp-wave"
            style={{ animationDelay: `${bar.delay}s` }}
            aria-hidden="true"
          >
            <span style={{ height: `${bar.height}px` }} />
          </span>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-paper-200">
          <Mic className="h-3 w-3" /> Mic
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-paper-200">
          <Video className="h-3 w-3" /> Camera
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-paper-200">
          <Monitor className="h-3 w-3" /> Screen
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
          <PhoneOff className="h-3 w-3" /> Leave
        </span>
      </div>
    </div>
  );
}

export default function ProductDemo() {
  const [tab, setTab] = useState('direct');
  const [step, setStep] = useState(0);

  const thread = THREADS[tab];

  useEffect(() => {
    if (!thread) {
      setStep(0);
      return undefined;
    }
    setStep(0);
    const timers = thread.messages.map((_, i) =>
      window.setTimeout(() => setStep(i + 1), 340 + i * 520)
    );
    return () => timers.forEach(window.clearTimeout);
  }, [tab, thread]);

  const visible = thread ? thread.messages.slice(0, step) : [];
  const typing = thread ? step > 0 && step < thread.messages.length : false;

  return (
    <div className="w-full">
      <div className="flex items-end justify-between gap-4 border-b border-white/[0.08]">
        <div role="tablist" aria-label="Kord workspace preview" className="flex gap-5 sm:gap-7">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`-mb-px border-b pb-3 pt-1 text-left text-[12.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                tab === item.id
                  ? 'border-brand-500 text-paper'
                  : 'border-transparent text-paper-400 hover:text-paper-200'
              }`}
            >
              {item.label}
              <span className="ml-2 hidden font-mono text-[10px] text-paper-500 sm:inline">
                {item.hint}
              </span>
            </button>
          ))}
        </div>
        <span className="hidden pb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-paper-500 sm:block">
          Live preview
        </span>
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border border-white/10 bg-ink-850">
        {/* Workspace bar */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="grid h-6 w-6 place-items-center rounded border border-white/10 bg-white/[0.05] text-[10px] font-semibold text-paper">
              A
            </span>
            <span className="text-[12px] font-medium text-paper-200">Acme Studio</span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.16em] text-paper-500 sm:inline">
              workspace
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-paper-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            4 online
          </span>
        </div>

        <div className="flex">
          <Sidebar />

          <div className="min-w-0 flex-1">
            {/* Channel header */}
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                {tab === 'direct' && <AtSign className="h-3.5 w-3.5 shrink-0 text-paper-400" />}
                {tab === 'channel' && <Hash className="h-3.5 w-3.5 shrink-0 text-paper-400" />}
                {tab === 'voice' && <Volume2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                <span className="truncate text-[12.5px] font-medium text-paper">
                  {tab === 'voice' ? 'voice-lounge' : thread.header}
                </span>
                <span className="hidden truncate font-mono text-[9.5px] text-paper-500 sm:inline">
                  {tab === 'voice' ? '4 connected · 00:04:12' : thread.meta}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-paper-500">
                <Search className="h-3 w-3" />
                {tab === 'voice' ? <Monitor className="h-3 w-3" /> : <Video className="h-3 w-3" />}
                <Pin className="h-3 w-3" />
              </div>
            </div>

            {/* Body */}
            {tab === 'voice' ? (
              <VoiceRoom />
            ) : (
              <div className="min-h-[236px] py-3">
                {visible.map((message, i) => (
                  <Message key={message.id} message={message} index={i} />
                ))}
                {typing && (
                  <div className="flex items-center gap-2.5 px-4 py-2 text-[11px] text-paper-500">
                    <span className="lp-typing inline-flex items-center">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>
                      {tab === 'direct' ? 'Nadia' : 'Priya'} is typing
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Composer */}
            <div className="border-t border-white/[0.07] px-3 py-2.5">
              {tab === 'voice' ? (
                <div className="flex items-center gap-2 rounded-md border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span className="text-[11px] text-emerald-300">Connected to voice-lounge</span>
                  <span className="ml-auto font-mono text-[9px] text-paper-500">mic on</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-md border border-white/[0.07] bg-white/[0.02] px-2.5 py-2">
                  <Plus className="h-3.5 w-3.5 text-paper-500" />
                  <span className="text-[11.5px] text-paper-500">{thread.composer}</span>
                  <span className="ml-auto flex items-center gap-2 text-paper-500">
                    <Paperclip className="h-3 w-3" />
                    <Smile className="h-3 w-3" />
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
