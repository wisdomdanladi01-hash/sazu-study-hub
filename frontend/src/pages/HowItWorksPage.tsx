import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Search,
  BookOpen,
  ShieldCheck,
  CreditCard,
  ListChecks,
  ArrowRight,
  Sparkles,
  WifiOff,
  CloudDownload,
  Play,
  Pause,
  CheckCircle2,
  Clock,
  GraduationCap,
} from 'lucide-react';

interface WalkthroughScene {
  id: string;
  title: string;
  subtitle: string;
  duration: string;
  badge: string;
  headline: string;
  description: string;
  features: string[];
  mockup: {
    tag: string;
    course: string;
    document: string;
    details: string;
    status: string;
  };
}

const WALKTHROUGH_SCENES: WalkthroughScene[] = [
  {
    id: 'search',
    title: '1. Course Discovery',
    subtitle: 'Find exact courses & materials',
    duration: '0:45',
    badge: 'Search & Catalogue',
    headline: 'Instant Course Matching by Department & Level',
    description:
      'Search directly for course codes like MTH 201, BIO 101, or CSC 220. Filter by academic session, semester, and material type (Exam Past Questions, CA Tests, Handouts, Worked Solutions).',
    features: [
      'Live search auto-suggests courses across all Faculties and Departments',
      'Filtered by 100L through 400L academic levels',
      'Deduplicated course cards group past exams by session and year',
    ],
    mockup: {
      tag: 'Search Result',
      course: 'MTH 201 · Mathematical Methods I',
      document: 'Certified Past Examination Papers & Worked Marking Criteria',
      details: 'Level 200 · First Semester · 4 Sessions Available',
      status: 'Ready to Read',
    },
  },
  {
    id: 'viewer',
    title: '2. In-App Document Reader',
    subtitle: 'High-definition digital reading',
    duration: '1:15',
    badge: 'Secure Viewer',
    headline: 'Protected Academic Reader with Clean Typography',
    description:
      'Read official lecture notes, mathematical problem sets, and past exams inside a book-styled digital viewer. Word documents (.docx) and PDFs render as crisp digital pages optimized for mobile and desktop.',
    features: [
      'No clunky downloads required — instant streaming of watermarked pages',
      'Structured chapter headings, bullet points, and high-contrast formulas',
      'Account-stamped watermarking preserves academic integrity',
    ],
    mockup: {
      tag: 'Secure Viewer Active',
      course: 'CSC 220 · Operating System I',
      document: 'Process Lifecycle, CPU Scheduling & Semaphore Notes',
      details: 'Page 3 of 12 · Digital Document Reader Mode',
      status: 'Watermarked & Verified',
    },
  },
  {
    id: 'offline',
    title: '3. 1-Click Offline Saving',
    subtitle: 'Study anywhere without data',
    duration: '2:00',
    badge: 'Offline PWA Technology',
    headline: 'Save Encrypted Copies to Your Device for Zero-Data Study',
    description:
      'Low connectivity on campus? Click "Save for Offline" to store the entire course document securely in your browser storage. Access and revise your notes anytime even with airplane mode or no internet.',
    features: [
      'One-click local caching stored safely in browser IndexedDB',
      'Dedicated Offline Library page lists all saved materials on your device',
      'Zero network usage after saving — study during power cuts or remote travel',
    ],
    mockup: {
      tag: 'Offline Storage',
      course: 'BIO 101 · General Biology & Parasitology',
      document: 'Human Parasitology Handout & Diagnostic Vector Charts',
      details: 'Saved on Device · Valid for 30 Days of Zero-Data Study',
      status: 'Available Offline',
    },
  },
  {
    id: 'practice',
    title: '4. Practice Tests & Mastery',
    subtitle: 'Prepare for exams with CBT',
    duration: '2:45',
    badge: 'Interactive Exam CBT',
    headline: 'Timed Mock Examinations with Step-by-Step Explanations',
    description:
      'Test your comprehension with genuine past test questions. Experience timed exam conditions, immediate score calculation, and detailed rationale for each question.',
    features: [
      'Genuine university past question bank with multiple-choice and theory prompts',
      'Live countdown timer simulating actual examination hall conditions',
      'Instant post-test diagnostic score and breakdown of weak areas',
    ],
    mockup: {
      tag: 'Mock CBT Exam',
      course: 'GST 103 · Computer Fundamentals & Library',
      document: 'National Open University Reference & Practice Test',
      details: 'Score: 88% (22/25 Correct) · Review Answers Available',
      status: 'Passed with Distinction',
    },
  },
];

const PROCEDURAL_STEPS = [
  {
    step: '01',
    title: 'Search Your Course',
    desc: 'Enter your course code (e.g. MTH201, CSC220, GST103) to see all curated handouts, past questions, and solved test papers in one grouped card.',
    icon: Search,
    time: '30 seconds',
    tip: 'Filter by academic level to view all materials for your current semester.',
  },
  {
    step: '02',
    title: 'Inspect Syllabus & Excerpt',
    desc: 'Review document metadata, session years, and sample excerpts to ensure the material exactly matches your lecturer’s outline.',
    icon: BookOpen,
    time: '1 minute',
    tip: 'Check the "Pass-Booster" badges for courses with historically tough exams.',
  },
  {
    step: '03',
    title: 'Choose Your Access Pass',
    desc: 'Unlock single materials for ₦300 or get unlimited access to all courses in your level with a ₦1,500 semester or ₦2,000 session pass via Paystack.',
    icon: CreditCard,
    time: 'Instant Checkout',
    tip: 'Session passes include all courses for both 1st and 2nd semesters.',
  },
  {
    step: '04',
    title: 'Read & Watch Course Lessons',
    desc: 'Open course documents in the reader or watch linked YouTube lessons on the resource page. Sign in to keep personal notes beside each video.',
    icon: Play,
    time: 'At your own pace',
    tip: 'Video notes save automatically on this device.',
  },
  {
    step: '05',
    title: 'Save 1-Click for Offline Study',
    desc: 'Hit "Save for offline" to store the material on your phone or laptop. Study freely in lecture halls or hostels without mobile data.',
    icon: CloudDownload,
    time: 'Instant Offline Cache',
    tip: 'Your saved materials stay accessible offline for up to 30 days.',
  },
  {
    step: '06',
    title: 'Take Practice Tests',
    desc: 'Attempt timed CBT mock exams with genuine past continuous assessment questions to benchmark your exam readiness before test day.',
    icon: ListChecks,
    time: '15-30 minutes',
    tip: 'Review step-by-step explanations for every question you missed.',
  },
];

export function HowItWorksPage() {
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  const scene = WALKTHROUGH_SCENES[activeSceneIdx];

  // Auto-advance video walkthrough when playing
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setActiveSceneIdx((prev) => (prev + 1) % WALKTHROUGH_SCENES.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [isPlaying]);

  return (
    <div className="py-10 sm:py-14 space-y-16">
      {/* Hero Section with High-Resolution Educational Photography */}
      <section className="container-page">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-5 animate-slide-up">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-teal-600" />
              Platform Guide &amp; Student Success Workflow
            </span>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-ink-950 tracking-tight leading-[1.15]">
              How SAZU Study Hub Powers Your Academic Success
            </h1>
            <p className="text-base sm:text-lg text-ink-700 leading-relaxed max-w-2xl font-normal">
              Find course materials, watch linked video lessons, take notes, and prepare with practice tests. Here is how SAZU Study Hub supports your degree journey.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/materials">
                <Button size="lg" leftIcon={<BookOpen className="h-4 w-4" />} rightIcon={<ArrowRight className="h-4 w-4" />} className="shadow-md">
                  Explore Learning Materials
                </Button>
              </Link>
              <Link to="/pricing">
                <Button size="lg" variant="outline" leftIcon={<CreditCard className="h-4 w-4" />}>
                  View Access Plans
                </Button>
              </Link>
            </div>
            <div className="pt-4 flex flex-wrap items-center gap-4 text-xs font-semibold text-ink-600">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-600" /> Verified Course Syllabi</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-600" /> 1-Click Offline PWA Reader</span>
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-600" /> 100L to 400L Past Papers</span>
            </div>
          </div>

          <div className="lg:col-span-5 animate-slide-up-delay-1">
            <div className="relative overflow-hidden rounded-3xl shadow-2xl border border-ink-200 group">
              <img
                src="https://images.pexels.com/photos/5905709/pexels-photo-5905709.jpeg?auto=compress&cs=tinysrgb&w=1200"
                alt="University students studying together in a modern academic library"
                className="w-full h-80 sm:h-96 object-cover transition-transform duration-700 group-hover:scale-105"
                loading="eager"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-ink-950/40 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-300 bg-teal-950/80 backdrop-blur-xs px-2.5 py-0.5 rounded-full border border-teal-500/30">
                  <GraduationCap className="h-3.5 w-3.5" /> University Scholar Experience
                </span>
                <p className="font-display font-bold text-base sm:text-lg text-white">
                  Designed for Serious Scholars Targeting First-Class &amp; Upper Honors
                </p>
                <p className="text-xs text-slate-300 line-clamp-2">
                  Equal access to verified study materials, continuous assessment problem sets, and solved past questions.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Video Demonstration & Interactive Walkthrough Player */}
      <section className="container-page">
        <div className="text-center max-w-2xl mx-auto mb-8 space-y-2">
          <Badge tone="teal" className="font-bold">Interactive Platform Walkthrough</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink-950">
            See the Platform in Action
          </h2>
          <p className="text-sm text-ink-600">
            Watch our interactive guided walkthrough demonstrating course search, digital document reading, and zero-data offline caching.
          </p>
        </div>

        {/* Video Player Console */}
        <div className="max-w-4xl mx-auto rounded-2xl bg-ink-950 border border-slate-700 shadow-2xl overflow-hidden text-white">
          {/* Player Top Bar */}
          <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-red-500/80 inline-block" />
              <span className="h-3 w-3 rounded-full bg-amber-500/80 inline-block" />
              <span className="h-3 w-3 rounded-full bg-emerald-500/80 inline-block" />
              <span className="font-mono text-slate-400 ml-2 text-[11px] hidden sm:inline">
                SAZU Study Hub Walkthrough Demonstration &bull; HD 1080p
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="bg-teal-500/20 text-teal-300 text-[10px] font-bold px-2 py-0.5 rounded border border-teal-500/30">
                PWA Enabled
              </span>
              <button
                type="button"
                onClick={() => setIsPlaying(!isPlaying)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold transition"
              >
                {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {isPlaying ? 'Pause Auto-Play' : 'Resume'}
              </button>
            </div>
          </div>

          {/* Interactive Stage Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 bg-slate-900/90 border-b border-slate-800">
            {WALKTHROUGH_SCENES.map((item, idx) => {
              const isActive = idx === activeSceneIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSceneIdx(idx);
                    setIsPlaying(false);
                  }}
                  className={`p-3 text-left transition border-b-2 sm:border-b-0 sm:border-r border-slate-800 last:border-r-0 ${
                    isActive ? 'bg-slate-800/90 border-b-teal-400 text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold">{item.title}</span>
                    <span className="text-[10px] font-mono opacity-60">{item.duration}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">{item.subtitle}</p>
                </button>
              );
            })}
          </div>

          {/* Simulation Display Frame */}
          <div className="p-6 sm:p-10 bg-gradient-to-br from-ink-950 via-slate-900 to-ink-950 grid md:grid-cols-12 gap-8 items-center">
            {/* Left: Explanatory Content */}
            <div className="md:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-teal-300 bg-teal-950/80 border border-teal-500/40">
                <Sparkles className="h-3 w-3" /> {scene.badge}
              </span>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                {scene.headline}
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                {scene.description}
              </p>
              <ul className="space-y-2 pt-1 text-xs text-slate-300">
                {scene.features.map((feat, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right: Live Interactive Mockup Card */}
            <div className="md:col-span-5">
              <div className="rounded-xl bg-slate-900 border border-slate-700/80 p-5 shadow-xl space-y-3 relative overflow-hidden">
                <div className="absolute -right-8 -top-8 w-24 h-24 bg-teal-500/10 rounded-full blur-xl" />
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400 bg-teal-950/80 px-2 py-0.5 rounded border border-teal-500/30">
                    {scene.mockup.tag}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                    {scene.mockup.status}
                  </span>
                </div>

                <div>
                  <h4 className="font-display font-bold text-sm text-white">
                    {scene.mockup.course}
                  </h4>
                  <p className="text-xs text-slate-300 mt-1 line-clamp-2">
                    {scene.mockup.document}
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono mt-1">
                    {scene.mockup.details}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400 text-[11px] flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-teal-400" /> Genuine Syllabus
                  </span>
                  <Link to="/materials">
                    <Button size="sm" className="text-xs py-1 h-7 bg-teal-600 hover:bg-teal-500 text-white">
                      Inspect Live
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Player Bottom Progress Bar */}
          <div className="px-6 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono text-[11px]">
              Walkthrough Scene {activeSceneIdx + 1} of {WALKTHROUGH_SCENES.length}
            </span>
            <div className="flex items-center gap-1.5">
              {WALKTHROUGH_SCENES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setActiveSceneIdx(i);
                    setIsPlaying(false);
                  }}
                  className={`h-1.5 rounded-full transition-all ${
                    i === activeSceneIdx ? 'w-6 bg-teal-400' : 'w-2 bg-slate-700 hover:bg-slate-500'
                  }`}
                  aria-label={`Go to scene ${i + 1}`}
                />
              ))}
            </div>
            <span className="font-mono text-[11px] text-teal-400">
              {isPlaying ? 'Auto-Advancing • Click to pause' : 'Paused • Click to resume'}
            </span>
          </div>
        </div>
      </section>

      {/* Step-by-Step Procedure Cards */}
      <section className="container-page">
        <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
          <Badge tone="teal" className="font-bold">Step-by-Step Procedures</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink-950">
            How to Use SAZU Study Hub in 6 Simple Steps
          </h2>
          <p className="text-sm text-ink-600">
            Follow this streamlined process to discover your syllabus, study verified materials, and prepare for high exam scores.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 max-w-6xl mx-auto">
          {PROCEDURAL_STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <Card key={s.step} className="group relative flex min-h-[260px] flex-col overflow-hidden border border-ink-200 p-0 transition-all duration-200 hover:-translate-y-1 hover:border-teal-300 hover:shadow-lg">
                <div className="h-1 w-full bg-gradient-to-r from-teal-500 via-teal-300 to-transparent" />
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <div className="mb-5 flex items-center justify-between">
                    <span className="font-mono text-xs font-bold tracking-[0.18em] text-teal-700">STEP {s.step}</span>
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 transition-colors group-hover:bg-teal-600 group-hover:text-white">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold leading-snug text-ink-950">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-600">{s.desc}</p>
                  <div className="mt-auto pt-5">
                    <div className="flex items-center gap-1.5 border-t border-ink-100 pt-3 text-xs font-semibold text-ink-500">
                      <Clock className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                      {s.time}
                    </div>
                    <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-teal-800">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{s.tip}</span>
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Offline Storage & Academic Security Information */}
      <section className="container-page">
        <div className="max-w-4xl mx-auto rounded-2xl p-6 sm:p-8 bg-gradient-to-br from-ink-950 via-teal-950 to-slate-900 text-white shadow-xl space-y-6">
          <div className="flex items-start gap-4">
            <span className="p-3 rounded-2xl bg-teal-500/20 text-teal-300 border border-teal-500/30 shrink-0">
              <WifiOff className="h-6 w-6" />
            </span>
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-white">
                Offline PWA Storage &amp; Academic Equality
              </h3>
              <p className="text-sm text-slate-200 leading-relaxed">
                We believe that erratic internet connectivity and expensive mobile data must never prevent university students from studying. That is why SAZU Study Hub is engineered with Progressive Web App (PWA) offline caching.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
              <h4 className="font-bold text-sm text-teal-300">1. Offline Caching</h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Save materials directly into your device&apos;s browser memory. Access notes seamlessly on flight mode or in remote areas.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
              <h4 className="font-bold text-teal-300 text-sm">2. Automatic Watermarking</h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Every viewed page is traceable to your verified student account, protecting official academic syllabi and authors.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
              <h4 className="font-bold text-teal-300 text-sm">3. Flexible Micro-Access</h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Unlock just one material for ₦300 when preparing for an urgent quiz, or get a semester pass for complete coverage.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <Link to="/materials">
              <Button leftIcon={<BookOpen className="h-4 w-4" />} className="bg-teal-500 hover:bg-teal-400 text-ink-950 font-bold">
                Start Exploring Materials
              </Button>
            </Link>
            <Link to="/offline">
              <Button variant="outline" leftIcon={<CloudDownload className="h-4 w-4" />} className="border-white/30 text-white hover:bg-white/10">
                View Offline Library
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}