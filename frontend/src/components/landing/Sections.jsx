import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from './LandingAvatar';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Copy,
  Hash,
  Lock,
  Mic,
  MicOff,
  Monitor,
  PhoneOff,
  Plus,
  Shield,
  Video,
  Volume2,
} from 'lucide-react';
import useReveal from '../../hooks/useReveal';

/* ---------- primitives ---------- */

export function Reveal({ delay = 0, className = '', children }) {
  const ref = useReveal();
  return (
    <div ref={ref} className={`reveal min-w-0 ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

function SectionHead({ index, label }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[10.5px] tracking-[0.16em] text-paper-500">{index}</span>
      <span className="h-px w-5 bg-white/20" />
      <span className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-paper-400">
        {label}
      </span>
      <span className="h-px flex-1 bg-white/[0.08]" />
    </div>
  );
}

function Title({ children }) {
  return (
    <h2 className="font-display text-[clamp(1.85rem,3.3vw,2.75rem)] leading-[1.03] tracking-[-0.015em] text-paper">
      {children}
    </h2>
  );
}

function Lead({ children }) {
  return <p className="text-[14.5px] leading-[1.7] text-paper-200">{children}</p>;
}

function Facts({ items }) {
  return (
    <ul className="mt-6 divide-y divide-white/[0.07] border-y border-white/[0.07]">
      {items.map((item) => (
        <li key={item} className="flex items-center gap-3 py-2.5">
          <span className="h-1 w-1 rounded-full bg-paper-500" />
          <span className="font-mono text-[11px] text-paper-400">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Panel({ children, className = '' }) {
  return (
    <div className={`overflow-hidden rounded-lg border border-white/[0.08] bg-ink-850 ${className}`}>
      {children}
    </div>
  );
}

function PanelBar({ children }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-2.5">
      {children}
    </div>
  );
}

function Label({ children }) {
  return (
    <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-paper-500">
      {children}
    </span>
  );
}

/* ---------- stat strip ---------- */

const STATS = [
  { value: '04', label: 'Workspace roles', note: 'Owner · Admin · Moderator · Member' },
  { value: '18', label: 'App screens', note: 'Auth, DMs, teams, calls, settings' },
  { value: '25', unit: 'MB', label: 'Upload ceiling', note: 'Extension + MIME checked' },
  { value: 'P-256', label: 'Key exchange', note: 'ECDH in the browser, AES-256-GCM' },
];

export function StatStrip() {
  return (
    <div className="mt-14 border-y border-white/[0.08]">
      <div className="mx-auto grid w-full max-w-[1240px] grid-cols-1 px-5 sm:grid-cols-4 sm:px-8 lg:px-10">
        {STATS.map((stat, i) => (
          <Reveal
            key={stat.label}
            delay={i * 60}
            className={`border-white/[0.08] py-7 sm:border-l sm:px-6 sm:first:border-l-0 sm:first:pl-0 ${
              i > 0 ? 'border-t sm:border-t-0' : ''
            }`}
          >
            <p className="font-display text-[2rem] leading-none tracking-[-0.01em] text-paper">
              {stat.value}
              {stat.unit && <span className="ml-1 text-[1rem] text-paper-400">{stat.unit}</span>}
            </p>
            <p className="mt-2.5 text-[12.5px] text-paper-200">{stat.label}</p>
            <p className="mt-1 font-mono text-[9.5px] leading-relaxed text-paper-500">{stat.note}</p>
          </Reveal>
        ))}
      </div>
    </div>
  );
}

/* ---------- 01 conversations ---------- */

const DM_ROWS = [
  {
    initials: 'NS',
    name: 'Nadia Sokolova',
    preview: 'Holds. Labels stay in mono so they stop…',
    time: '09:44',
    status: 'bg-emerald-400',
    unread: 0,
  },
  {
    initials: 'ML',
    name: 'Marcus Lindqvist',
    preview: 'Moved #announcements to admin-write-only.',
    time: '08:12',
    status: 'bg-emerald-400',
    unread: 2,
  },
  {
    initials: 'PR',
    name: 'Priya Raman',
    preview: 'Release notes are drafted — want a look?',
    time: 'Yest.',
    status: 'bg-amber-400',
    unread: 0,
  },
  {
    initials: 'DK',
    name: 'Dana Kim',
    preview: 'Uploaded brand-marks.fig (12.4 MB)',
    time: 'Yest.',
    status: 'bg-white/25',
    unread: 0,
  },
];

function DirectMessages() {
  return (
    <Panel>
      <PanelBar>
        <Label>Direct messages</Label>
        <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] text-paper-500">
          <Bell className="h-2.5 w-2.5" /> 2 unread
        </span>
      </PanelBar>
      <div className="divide-y divide-white/[0.06]">
        {DM_ROWS.map((row) => (
          <div key={row.name} className="flex items-center gap-3 px-4 py-2.5">
            <span className="relative">
              <Avatar initials={row.initials} />
              <span
                className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-ink-850 ${row.status}`}
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate text-[12px] text-paper-200">{row.name}</p>
                <span className="shrink-0 font-mono text-[9px] text-paper-500">{row.time}</span>
              </div>
              <p className="truncate text-[11px] text-paper-500">{row.preview}</p>
            </div>
            {row.unread > 0 && (
              <span className="grid h-4 min-w-[16px] place-items-center rounded-full bg-brand-500 px-1 font-mono text-[9px] text-white">
                {row.unread}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-white/[0.07] px-4 py-2.5 text-[10.5px] text-paper-500">
        <span className="lp-typing inline-flex items-center">
          <i />
          <i />
          <i />
        </span>
        Nadia is typing
        <span className="ml-auto font-mono text-[9px] text-paper-500">E2EE on</span>
      </div>
    </Panel>
  );
}

const GROUP_MEMBERS = [
  { initials: 'NS', name: 'Nadia Sokolova', role: 'Admin' },
  { initials: 'ML', name: 'Marcus Lindqvist', role: 'Admin' },
  { initials: 'PR', name: 'Priya Raman', role: 'Member' },
  { initials: 'DK', name: 'Dana Kim', role: 'Member' },
];

function GroupPanel() {
  return (
    <Panel>
      <PanelBar>
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-md border border-white/10 bg-white/[0.05] font-mono text-[10px] text-paper-200">
            DG
          </span>
          <div>
            <p className="text-[12px] font-medium text-paper">Design Guild</p>
            <p className="font-mono text-[9px] text-paper-500">12 members · 3 admins</p>
          </div>
        </div>
        <ChevronDown className="h-3 w-3 text-paper-500" />
      </PanelBar>
      <p className="border-b border-white/[0.07] px-4 py-2.5 text-[11.5px] leading-relaxed text-paper-400">
        Critique, specs, and the occasional argument about spacing.
      </p>
      <div className="divide-y divide-white/[0.06]">
        {GROUP_MEMBERS.map((member) => (
          <div key={member.name} className="flex items-center gap-2.5 px-4 py-2">
            <Avatar initials={member.initials} />
            <p className="min-w-0 flex-1 truncate text-[11.5px] text-paper-200">{member.name}</p>
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em] ${
                member.role === 'Admin'
                  ? 'border-brand-500/40 bg-brand-500/10 text-brand-400'
                  : 'border-white/[0.08] text-paper-500'
              }`}
            >
              {member.role}
            </span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] text-paper-400">
          <Plus className="h-2.5 w-2.5" /> Add participant
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] text-paper-500">
          <Bell className="h-2.5 w-2.5" /> Muted
        </span>
      </div>
    </Panel>
  );
}

function TeamPanel() {
  return (
    <Panel>
      <PanelBar>
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-md border border-white/10 bg-white/[0.05] text-[10px] font-semibold text-paper">
            A
          </span>
          <div>
            <p className="text-[12px] font-medium text-paper">Acme Studio</p>
            <p className="font-mono text-[9px] text-paper-500">12 members · 8 channels · 3 voice</p>
          </div>
        </div>
        <span className="rounded border border-brand-500/40 bg-brand-500/10 px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-brand-400">
          Owner
        </span>
      </PanelBar>
      <div className="divide-y divide-white/[0.06]">
        {[
          { icon: Hash, name: 'general', note: 'everyone writes' },
          { icon: Hash, name: 'design', note: 'everyone writes' },
          { icon: Lock, name: 'announcements', note: 'admin write' },
          { icon: Volume2, name: 'voice-lounge', note: '3 connected', live: true },
        ].map((row) => {
          const Icon = row.icon;
          return (
            <div key={row.name} className="flex items-center gap-2.5 px-4 py-2">
              <Icon
                className={`h-3 w-3 shrink-0 ${row.live ? 'text-emerald-400' : 'text-paper-500'}`}
              />
              <span className="min-w-0 flex-1 truncate text-[11.5px] text-paper-200">{row.name}</span>
              <span className="shrink-0 font-mono text-[9px] text-paper-500">{row.note}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-1.5 border-t border-white/[0.07] px-4 py-2.5">
        <div className="flex -space-x-1.5">
          {['NS', 'ML', 'PR', 'DK'].map((initials) => (
            <span
              key={initials}
              className="grid h-5 w-5 place-items-center rounded-full border border-ink-850 bg-ink-750 font-mono text-[8px] text-paper-400"
            >
              {initials}
            </span>
          ))}
        </div>
        <span className="font-mono text-[9px] text-paper-500">+8</span>
        <span className="ml-auto font-mono text-[9px] text-paper-500">handover enabled</span>
      </div>
    </Panel>
  );
}

export function ConversationsSection() {
  const rows = [
    {
      index: '01.1',
      id: 'messages',
      title: 'Direct messages that behave like messages.',
      body:
        'Read receipts, typing indicators, replies, edits, deletes, reactions, pins, search and unread counts. Encryption is opt-in per conversation: generate an ECDH P-256 key pair in the browser and messages leave the client as AES-256-GCM.',
      facts: ['read · delivered · read', 'typing indicators', 'replies, pins, search', 'optional DM encryption'],
      panel: <DirectMessages />,
    },
    {
      index: '01.2',
      id: 'groups',
      title: 'Groups with an admin model you can act on.',
      body:
        'Descriptions, avatars, add and remove participants, promote or demote admins, mute notifications, and a dedicated info panel — not a list of names you cannot do anything with.',
      facts: ['promote / demote admins', 'mute per group', 'group info panel', 'unread counters'],
      panel: <GroupPanel />,
    },
    {
      index: '01.3',
      id: 'teams',
      title: 'Teams are a workspace, not a channel list.',
      body:
        'A team carries its members, roles, text channels, voice rooms and its own invitation policy. Ownership can be transferred without exporting anything or starting over.',
      facts: ['RBAC on every route', 'text + voice channels', 'ownership transfer', 'member directory'],
      panel: <TeamPanel />,
    },
  ];

  return (
    <section id="product" className="mx-auto w-full max-w-[1240px] px-5 pt-24 sm:px-8 sm:pt-28 lg:px-10">
      <Reveal>
        <SectionHead index="01" label="Conversations" />
      </Reveal>

      <div className="mt-10 space-y-16 sm:space-y-20">
        {rows.map((row, i) => (
          <Reveal key={row.index} delay={40}>
            <div id={row.id} className="grid scroll-mt-24 gap-8 lg:grid-cols-12 lg:gap-12">
              <div className={`lg:col-span-5 ${i % 2 === 1 ? 'lg:order-2' : ''}`}>
                <p className="font-mono text-[10.5px] tracking-[0.16em] text-paper-500">{row.index}</p>
                <div className="mt-3">
                  <Title>{row.title}</Title>
                </div>
                <div className="mt-5">
                  <Lead>{row.body}</Lead>
                </div>
                <Facts items={row.facts} />
              </div>
              <div className={`lg:col-span-7 ${i % 2 === 1 ? 'lg:order-1' : ''}`}>{row.panel}</div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ---------- 02 workspace ---------- */

const ROLES = [
  { name: 'Owner', note: 'Everything, including ownership transfer.' },
  { name: 'Admin', note: 'Channels, members, invitations.' },
  { name: 'Moderator', note: 'Removes messages, keeps order.' },
  { name: 'Member', note: 'Posts, reacts, joins voice.' },
];

const PERMISSIONS = [
  { name: '#general', rule: 'everyone writes' },
  { name: '#announcements', rule: 'admins write · members react', locked: true },
  { name: '#design', rule: 'everyone writes' },
  { name: '#voice-lounge', rule: 'everyone joins', voice: true },
];

export function WorkspaceSection() {
  return (
    <section
      id="workspace"
      className="mx-auto w-full max-w-[1240px] scroll-mt-8 px-5 pt-24 sm:px-8 sm:pt-28 lg:px-10"
    >
      <Reveal>
        <SectionHead index="02" label="Workspace" />
      </Reveal>

      <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <Reveal className="lg:col-span-5">
          <Title>Channels that know who is allowed to post.</Title>
          <div className="mt-5">
            <Lead>
              Roles are enforced on the server, not hidden in the UI. Every REST route and socket event
              re-checks DM participation, group membership or workspace role before it touches a
              message.
            </Lead>
          </div>
          <Facts
            items={[
              'per-channel write permissions',
              'voice rooms with live counts',
              'member directory + invitations',
              'role changes apply immediately',
            ]}
          />
        </Reveal>

        <Reveal delay={80} className="lg:col-span-7">
          <Panel>
            <PanelBar>
              <Label>Roles</Label>
              <span className="font-mono text-[9.5px] text-paper-500">server-enforced</span>
            </PanelBar>
            <div className="grid grid-cols-1 sm:grid-cols-2">
              {ROLES.map((role, i) => (
                <div
                  key={role.name}
                  className={`border-white/[0.07] px-4 py-4 ${
                    i > 0 ? 'border-t' : ''
                  } ${i % 2 === 1 ? 'sm:border-l' : ''} ${i === 2 ? 'sm:border-t' : ''}`}
                >
                  <p className="text-[12.5px] font-medium text-paper">{role.name}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-paper-500">{role.note}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-white/[0.07]">
              <div className="flex items-center justify-between px-4 py-2.5">
                <Label>Channel permissions</Label>
                <span className="inline-flex items-center gap-1.5 font-mono text-[9px] text-paper-500">
                  <Shield className="h-2.5 w-2.5" /> checked on write
                </span>
              </div>
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {PERMISSIONS.map((channel) => (
                  <div key={channel.name} className="flex items-center gap-2.5 px-4 py-2">
                    {channel.locked ? (
                      <Lock className="h-3 w-3 shrink-0 text-paper-500" />
                    ) : channel.voice ? (
                      <Volume2 className="h-3 w-3 shrink-0 text-emerald-400" />
                    ) : (
                      <Hash className="h-3 w-3 shrink-0 text-paper-500" />
                    )}
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-paper-200">
                      {channel.name}
                    </span>
                    <span className="shrink-0 font-mono text-[9px] text-paper-500">{channel.rule}</span>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- 03 calls ---------- */

const CALL_TILES = [
  { initials: 'NS', name: 'Nadia', speaking: true, muted: false },
  { initials: 'ML', name: 'Marcus', speaking: false, muted: false },
  { initials: 'PR', name: 'Priya', speaking: false, muted: true },
  { initials: 'YO', name: 'You', speaking: false, muted: false },
];

const CALL_BARS = Array.from({ length: 40 }, (_, i) => ({
  height: 4 + ((i * 5) % 15),
  delay: (i % 11) * 0.07,
}));

function CallFrame() {
  return (
    <Panel>
      <PanelBar>
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span className="text-[12px] font-medium text-paper">design standup</span>
          <span className="hidden font-mono text-[9.5px] text-paper-500 sm:inline">
            group call · 4 people
          </span>
        </div>
        <span className="font-mono text-[9.5px] text-paper-400">00:04:12</span>
      </PanelBar>

      <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-4">
        {CALL_TILES.map((person) => (
          <div
            key={person.name}
            className={`relative grid place-items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2 py-4 ${
              person.speaking ? 'lp-speaking' : ''
            }`}
          >
            <Avatar initials={person.initials} size="lg" />
            <p className="text-[10.5px] text-paper-200">{person.name}</p>
            <span className="absolute right-1.5 top-1.5">
              {person.muted ? (
                <MicOff className="h-2.5 w-2.5 text-rose-400" />
              ) : (
                <Mic className="h-2.5 w-2.5 text-paper-500" />
              )}
            </span>
          </div>
        ))}
      </div>

      <div className="mx-3 flex h-9 items-center gap-[3px] overflow-hidden rounded-md border border-white/[0.07] bg-white/[0.02] px-3">
        {CALL_BARS.map((bar, i) => (
          <span key={i} className="lp-wave" style={{ animationDelay: `${bar.delay}s` }} aria-hidden="true">
            <span style={{ height: `${bar.height}px` }} />
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 p-3">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-paper-200">
          <Mic className="h-3 w-3" /> Mic
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-paper-200">
          <Video className="h-3 w-3" /> Camera
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-brand-500/40 bg-brand-500/10 px-2.5 py-1.5 text-[11px] text-brand-400">
          <Monitor className="h-3 w-3" /> Sharing
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
          <PhoneOff className="h-3 w-3" /> End
        </span>
      </div>

      <div className="border-t border-white/[0.07] px-4 py-2.5">
        <span className="font-mono text-[9px] text-paper-500">
          MacBook Pro Microphone · FaceTime HD Camera · 1 device selected
        </span>
      </div>
    </Panel>
  );
}

export function CallsSection() {
  return (
    <section
      id="calls"
      className="mx-auto w-full max-w-[1240px] scroll-mt-8 px-5 pt-24 sm:px-8 sm:pt-28 lg:px-10"
    >
      <Reveal>
        <SectionHead index="03" label="Calls" />
      </Reveal>

      <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <Reveal className="lg:order-2 lg:col-span-5">
          <Title>Audio, video and screen sharing, peer to peer.</Title>
          <div className="mt-5">
            <Lead>
              Calls are real RTCPeerConnection sessions signalled over Socket.IO — no third-party call
              service in the path. Incoming calls surface wherever you are in the app, and call history
              persists with the conversation.
            </Lead>
          </div>
          <Facts
            items={[
              '1:1, group and voice-channel calls',
              'screen share + device picker',
              'mute, camera, ring, hang up',
              'history stored per conversation',
            ]}
          />
        </Reveal>

        <Reveal delay={80} className="lg:order-1 lg:col-span-7">
          <CallFrame />
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- 04 commitments ---------- */

function CommitmentsFlow() {
  return (
    <Panel>
      <PanelBar>
        <Label>Commitments</Label>
        <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] text-paper-500">
          <ClipboardCheck className="h-2.5 w-2.5" /> kord.commitments
        </span>
      </PanelBar>

      <div className="space-y-3 p-4">
        <div className="rounded-md border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-paper-500">
            01 · message
          </p>
          <p className="mt-1.5 text-[12.5px] text-paper-200">Send the release notes by Friday.</p>
        </div>

        <div className="flex items-center gap-2 pl-1 font-mono text-[9px] uppercase tracking-[0.16em] text-paper-500">
          <ChevronDown className="h-3 w-3 -rotate-90" />
          Make commitment
        </div>

        <div className="rounded-md border border-brand-500/25 bg-brand-500/[0.06] px-3 py-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-paper-500">
            02 · commitment card
          </p>
          <div className="mt-2.5 flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-500/15 text-brand-300">
              <ClipboardCheck className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-medium text-paper">Send the release notes</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-paper-400">
                <span className="inline-flex items-center gap-1.5">
                  <Avatar initials="NS" />
                  Nadia · owner
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 px-1.5 py-0.5 font-mono text-[9px] text-paper-300">
                  <Clock className="h-2.5 w-2.5" /> Due Fri · 17:00
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-300">
                  <Check className="h-2.5 w-2.5" /> Done
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-rose-500/25 bg-rose-500/[0.05] px-3 py-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-rose-300">
            03 · overdue reminder
          </p>
          <div className="mt-2 flex items-start gap-2.5">
            <Bell className="mt-0.5 h-3 w-3 shrink-0 text-rose-300" />
            <div>
              <p className="text-[11.5px] text-paper-200">
                Commitment overdue: Send the release notes
              </p>
              <p className="mt-0.5 font-mono text-[9px] text-paper-500">
                owner notified · card turns red in chat
              </p>
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}

export function CommitmentsSection() {
  return (
    <section
      id="commitments"
      className="mx-auto w-full max-w-[1240px] scroll-mt-8 px-5 pt-24 sm:px-8 sm:pt-28 lg:px-10"
    >
      <Reveal>
        <SectionHead index="04" label="Commitments" />
      </Reveal>

      <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <Reveal className="lg:col-span-5">
          <Title>Words become work.</Title>
          <div className="mt-5">
            <Lead>
              Turn any message in a DM, group or team channel into a commitment with one owner and
              a deadline. Kord reminds the owner when it is due, tracks overdue items, and marks the
              message done when the work is finished.
            </Lead>
          </div>
          <Facts
            items={[
              'message-linked cards in every chat',
              'one owner + one deadline',
              'overdue reminder notification',
              'open and closed history in the chat header',
            ]}
          />
        </Reveal>

        <Reveal delay={80} className="lg:col-span-7">
          <CommitmentsFlow />
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- 05 security ---------- */

const SECURITY_ROWS = [
  { label: 'transport', value: 'TLS · CORS pinned to CLIENT_URL' },
  { label: 'passwords', value: 'bcrypt · cost 10' },
  { label: 'sessions', value: 'JWT + sid revocation on logout' },
  { label: 'dm cipher', value: 'AES-256-GCM · opt-in' },
  { label: 'key exchange', value: 'ECDH P-256 · browser only' },
  { label: 'uploads', value: '25 MB · extension + MIME' },
  { label: 'headers', value: 'helmet · rate limited' },
];

export function SecuritySection() {
  return (
    <section
      id="security"
      className="mx-auto w-full max-w-[1240px] px-5 pt-24 sm:px-8 sm:pt-28 lg:px-10"
    >
      <Reveal>
        <SectionHead index="05" label="Security" />
      </Reveal>

      <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <Reveal className="lg:col-span-5">
          <Title>Self-hosted, so the data path is yours.</Title>
          <div className="mt-5">
            <Lead>
              Kord runs against your own MongoDB. Sessions are signed JWTs with a per-session id that
              logout revokes in the database, and every read or write is re-authorized server-side
              against the conversation, group or workspace it belongs to.
            </Lead>
          </div>
          <Facts
            items={[
              'private keys never leave the browser',
              'revoked sessions rejected immediately',
              'sanitized input on every write',
              'no analytics, no third-party scripts',
            ]}
          />
        </Reveal>

        <Reveal delay={80} className="lg:col-span-7">
          <Panel>
            <PanelBar>
              <Label>kord.security</Label>
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-emerald-400">
                <Shield className="h-2.5 w-2.5" /> checked per request
              </span>
            </PanelBar>
            <div className="divide-y divide-white/[0.05]">
              {SECURITY_ROWS.map((row, i) => (
                <div key={row.label} className="flex items-baseline gap-4 px-4 py-2.5">
                  <span className="w-4 shrink-0 font-mono text-[9px] text-paper-500">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="w-[92px] shrink-0 font-mono text-[10.5px] text-paper-500">
                    {row.label}
                  </span>
                  <span className="w-0 min-w-0 flex-1 truncate font-mono text-[10.5px] text-paper-200">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
            <p className="border-t border-white/[0.07] px-4 py-2.5 font-mono text-[9.5px] text-paper-500">
              // applied to every REST route and socket event, not just the UI
            </p>
          </Panel>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- 05 invitations ---------- */

function InviteCard() {
  const [copied, setCopied] = useState(false);
  const token = 'kord.app/invite/8f3a-6d21-c4e9';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`https://${token}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Panel>
      <PanelBar>
        <Label>Invitation</Label>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-paper-500">
          /invite/:token
        </span>
      </PanelBar>

      <div className="p-4">
        <div className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-paper-200">{token}</span>
          <button
            type="button"
            onClick={copy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded border border-white/[0.1] px-2 py-1 font-mono text-[9.5px] text-paper-200 transition-colors hover:border-white/25 hover:text-paper focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
          >
            {copied ? <Check className="h-2.5 w-2.5 text-emerald-400" /> : <Copy className="h-2.5 w-2.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            { label: 'Role', value: 'Member' },
            { label: 'Expires', value: '7 days' },
            { label: 'Uses left', value: '5 of 5' },
          ].map((chip) => (
            <div key={chip.label} className="rounded-md border border-white/[0.07] px-2.5 py-2">
              <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-paper-500">
                {chip.label}
              </p>
              <p className="mt-1 text-[11.5px] text-paper-200">{chip.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-white/[0.07] px-4 py-2.5">
        <span className="font-mono text-[9px] text-paper-500">revoke at any time</span>
        <span className="font-mono text-[9px] text-paper-500">unique token per invite</span>
      </div>
    </Panel>
  );
}

export function InviteSection() {
  return (
    <section className="mx-auto w-full max-w-[1240px] px-5 pt-24 sm:px-8 sm:pt-28 lg:px-10">
      <Reveal>
        <SectionHead index="06" label="Invitations" />
      </Reveal>

      <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <Reveal className="lg:col-span-5">
          <Title>Invite by link, with an expiry date.</Title>
          <div className="mt-5">
            <Lead>
              Generate a unique link, set how long it lives and how many times it can be used, then
              revoke it when the hiring round closes. Recipients land on a dedicated acceptance page —
              no shared password, no forwarding a generic join URL around.
            </Lead>
          </div>
          <Facts
            items={[
              'expiration + usage limits',
              'revoke without touching members',
              'email or username invites too',
              'role assigned on acceptance',
            ]}
          />
        </Reveal>

        <Reveal delay={80} className="lg:col-span-7">
          <InviteCard />
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- closing ---------- */

export function ClosingSection() {
  return (
    <section className="mx-auto w-full max-w-[1240px] px-5 pt-28 sm:px-8 lg:px-10">
      <Reveal>
        <div className="border-t border-white/[0.08] pt-12">
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <h2 className="font-display text-[clamp(2.2rem,5vw,3.9rem)] leading-[0.98] tracking-[-0.02em] text-paper">
                Start with a workspace.
                <br />
                <span className="italic text-paper-200">Invite the rest.</span>
              </h2>
              <p className="mt-5 max-w-md text-[14.5px] leading-[1.7] text-paper-200">
                Create an account, set up a team, and hand out a link that expires. Everything else —
                channels, voice rooms, calls, files — is already there.
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:col-span-4 lg:col-start-9 lg:justify-center">
              <Link
                to="/register"
                className="group inline-flex items-center justify-between gap-3 rounded-md bg-paper px-4 py-3 text-[13.5px] font-medium text-ink-900 transition-colors hover:bg-white"
              >
                Create an account
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/login"
                className="group inline-flex items-center justify-between gap-3 rounded-md border border-white/[0.12] px-4 py-3 text-[13.5px] text-paper-200 transition-colors hover:border-white/25 hover:text-paper"
              >
                Sign in to an existing one
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
              <p className="mt-1 font-mono text-[9.5px] leading-relaxed text-paper-500">
                Self-hosted · your MongoDB · no credit card
              </p>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
