import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ArrowRight, BookOpen, CalendarDays, Info, ListChecks } from 'lucide-react';

interface StaticPageProps {
  title: string;
  badge?: string;
  children: React.ReactNode;
}

function StaticPage({ title, badge = 'Information', children }: StaticPageProps) {
  return (
    <div className="container-page py-10 sm:py-14 max-w-3xl">
      <Badge tone="neutral" className="mb-3"><Info className="h-3 w-3" /> {badge}</Badge>
      <h1 className="font-display text-3xl font-bold text-ink-950">{title}</h1>
      <Card className="mt-6 p-6 sm:p-8 prose-doc max-w-none">{children}</Card>
    </div>
  );
}

export function AboutPage() {
  return (
    <article>
      <section className="bg-gradient-to-b from-[#f3f7ee] to-white">
        <div className="container-page pb-6 pt-9 sm:pt-14">
          <div className="mb-6 max-w-3xl sm:mb-8">
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-ink-950 sm:text-5xl">About SAZU Study Hub</h1>
            <p className="mt-4 text-base leading-relaxed text-ink-700 sm:text-lg">
              Our goal is to help students at Sa’adu Zungur University succeed in their studies and make the most of their time at university. We bring course materials, past papers, and practice tools together so students can spend their study time on the work that matters.
            </p>
          </div>
          <figure>
            <img src="/images/study-hub-online-learning-1600.jpg"
              srcSet="/images/study-hub-online-learning-768.jpg 768w, /images/study-hub-online-learning-1600.jpg 1600w"
              sizes="(max-width: 768px) 100vw, min(92vw, 1200px)"
              width={1600} height={1067}
              alt="A student watching an online lesson at a computer"
              className="aspect-[4/3] w-full rounded-[1.75rem] object-cover object-center shadow-soft ring-1 ring-ink-900/10 sm:aspect-[16/9]" />
            <figcaption className="mt-2 text-right text-xs text-ink-500">
              <a href="https://www.pexels.com/photo/4145197/" className="hover:underline">Photo from Pexels</a>
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="container-page grid items-start gap-6 py-8 sm:py-12 lg:grid-cols-[0.75fr_1.25fr]">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-3xl">Support through each academic session</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-600 sm:text-base">
            SAZU Study Hub is an independent study platform for the university’s students. Materials can be browsed by course, level, semester, and original academic session. A resource’s source is shown when recorded, including materials shared for supplementary reading.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: BookOpen, title: 'Find what you need', text: 'Open course handouts, past tests, and exams, with offline reading where available.' },
            { icon: ListChecks, title: 'Use practice to revise', text: 'Review explanations and see which topics would benefit from another study session.' },
            { icon: CalendarDays, title: 'Plan around your week', text: 'Schedule revision and return to the material or test when it’s time to study.' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-ink-200 bg-white p-4">
              <Icon className="h-5 w-5 text-teal-800" aria-hidden="true" />
              <h3 className="mt-3 font-display font-bold text-ink-950">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page pb-10 sm:pb-14">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-ink-950 p-5 text-white sm:p-7">
          <h2 className="font-display text-xl font-bold text-white">Find a material for your next study session</h2>
          <Link to="/materials" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-950 hover:bg-teal-50">
            Browse materials <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </article>
  );
}

export function HelpPage() {
  return (
    <StaticPage title="Help & Support" badge="Help">
      <h3>Accounts</h3>
      <ul>
        <li><strong>Can I browse without an account?</strong> Public resource listings can be browsed without signing in. Some actions require an account.</li>
        <li><strong>I cannot sign in.</strong> Check that you entered the email and password used to register. Password recovery is not currently available in the account interface.</li>
        <li><strong>Why can't I access a resource?</strong> Access is determined by the resource's availability and the account requirements shown by the platform.</li>
      </ul>
      <h3>Payments</h3>
      <p>Available packages and payment status are shown in your account. Complete payment only through the checkout opened by the platform, and contact your platform administrator if a payment status does not update.</p>
      <h3>Getting support</h3>
      <p>For account, verification, resource, or payment assistance, contact the SAZU Study Hub administrator through the support channel provided to you.</p>
    </StaticPage>
  );
}

export function PrivacyPage() {
  return (
    <StaticPage title="Privacy Policy" badge="Privacy">
      <p>This page describes the personal information handled by the current SAZU Study Hub experience.</p>
      <h3>Information you provide</h3>
      <p>When you register or submit academic verification details, the information you enter is sent to the platform backend to support your account and verification request.</p>
      <h3>Account session</h3>
      <p>Your sign-in token is stored in your browser so you can remain signed in. Signing out removes that token from the browser.</p>
      <h3>Payments</h3>
      <p>When checkout is available, payment processing is provided through the configured payment provider. The platform uses payment status and transaction details returned by that provider to update your account history.</p>
      <h3>Questions about your information</h3>
      <p>Contact the SAZU Study Hub administrator through the support channel provided to you for questions or requests concerning your account information.</p>
    </StaticPage>
  );
}

export function TermsPage() {
  return (
    <StaticPage title="Terms of Service" badge="Terms">
      <p>By using SAZU Study Hub, you agree to use the service lawfully and to provide accurate information when creating an account or requesting academic verification.</p>
      <h3>Accounts and academic information</h3>
      <ul>
        <li>Keep your account credentials private and notify the platform administrator if you believe your account has been accessed without permission.</li>
        <li>Submit only academic information that belongs to you and that you are authorized to provide.</li>
        <li>Verification decisions and access to individual resources are subject to platform review and the requirements displayed for each resource.</li>
      </ul>
      <h3>Materials and subscriptions</h3>
      <p>Resource availability, package details, and access conditions may vary. Review the information shown before purchasing a package or downloading a resource. Do not redistribute materials unless you have permission to do so.</p>
      <h3>Payments</h3>
      <p>Payments are handled through the payment provider presented during checkout. A subscription or access entitlement is applied only after the backend confirms the transaction.</p>
      <h3>Changes and assistance</h3>
      <p>Service features and resource availability may change. Contact the SAZU Study Hub administrator through the support channel provided to you with questions about these terms or your account.</p>
    </StaticPage>
  );
}
