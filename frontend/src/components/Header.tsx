import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/auth/AuthContext';
import {
  Menu,
  X,
  LogIn,
  UserPlus,
  LayoutDashboard,
  LogOut,
  House,
  BookOpen,
  ListChecks,
  Info,
  Tag,
  GraduationCap,
  Shield,
} from 'lucide-react';

type NavigationItem = { to: string; label: string; end?: boolean };

const HOME: NavigationItem = { to: '/', label: 'Home', end: true };
const DASHBOARD: NavigationItem = { to: '/dashboard', label: 'Dashboard', end: true };
const MATERIALS: NavigationItem = { to: '/materials', label: 'Materials' };
const PRACTICE: NavigationItem = { to: '/practice', label: 'Practice' };

const NAV: NavigationItem[] = [
  HOME,
  MATERIALS,
  { to: '/courses', label: 'Courses' },
  PRACTICE,
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/pricing', label: 'Passes' },
  { to: '/about', label: 'About' },
];

const STUDENT_NAV = [HOME, DASHBOARD, MATERIALS, PRACTICE];

export function Header() {
  const { isAuthenticated, isAdmin, signOut } = useAuth();
  const links = isAuthenticated ? [...NAV, DASHBOARD] : NAV;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const close = () => setOpen(false);
  const handleSignOut = () => {
    signOut();
    close();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-ink-100">
      <div className="container-page">
        <div className="flex h-16 items-center justify-between gap-4">
          <BrandMark />

          <nav className="hidden xl:flex items-center gap-1" aria-label="Primary">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    isActive ? 'text-teal-700 bg-teal-50' : 'text-ink-700 hover:text-ink-950 hover:bg-ink-50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden xl:flex items-center gap-2">
            {isAuthenticated ? (
              <>
                {isAdmin && (
                  <Link to="/admin">
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-teal-600 text-teal-700 hover:bg-teal-50 font-semibold"
                      leftIcon={<Shield className="h-4 w-4 text-teal-600" />}
                    >
                      Admin Portal
                    </Button>
                  </Link>
                )}
                <Button variant="ghost" size="sm" onClick={handleSignOut} leftIcon={<LogOut className="h-4 w-4" />}>
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm" leftIcon={<LogIn className="h-4 w-4" />}>
                    Log in
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm" leftIcon={<UserPlus className="h-4 w-4" />}>
                    Create account
                  </Button>
                </Link>
              </>
            )}
          </div>

          <button
            onClick={() => setOpen((v) => !v)}
            className="xl:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-700 hover:bg-ink-100"
            aria-label="Toggle menu"
            aria-expanded={open}
            aria-controls="mobile-primary-nav"
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <nav id="mobile-primary-nav" aria-label="Primary" className="xl:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-ink-100 bg-white animate-fade-in">
          <div className="container-page py-4 space-y-1">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={close}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold ${
                    isActive ? 'text-teal-700 bg-teal-50' : 'text-ink-800 hover:bg-ink-50'
                  }`
                }
              >
                <NavIcon to={item.to} />
                {item.label}
              </NavLink>
            ))}
            <div className="pt-3 mt-2 border-t border-ink-100 space-y-2">
              {isAuthenticated ? (
                <>
                  {isAdmin && (
                    <Link to="/admin" onClick={close}>
                      <Button
                        fullWidth
                        variant="outline"
                        className="border-teal-600 text-teal-700 hover:bg-teal-50"
                        leftIcon={<Shield className="h-4 w-4" />}
                      >
                        Admin Portal
                      </Button>
                    </Link>
                  )}
                  <Button fullWidth variant="ghost" onClick={handleSignOut} leftIcon={<LogOut className="h-4 w-4" />}>
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={close}>
                    <Button fullWidth variant="outline" leftIcon={<LogIn className="h-4 w-4" />}>
                      Log in
                    </Button>
                  </Link>
                  <Link to="/register" onClick={close}>
                    <Button fullWidth leftIcon={<UserPlus className="h-4 w-4" />}>
                      Create account
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}

function NavIcon({ to }: { to: string }) {
  const cls = 'h-4 w-4 text-ink-400';
  if (to === '/') return <House className={cls} />;
  if (to === '/materials') return <BookOpen className={cls} />;
  if (to === '/dashboard') return <LayoutDashboard className={cls} />;
  if (to === '/courses') return <GraduationCap className={cls} />;
  if (to === '/practice') return <ListChecks className={cls} />;
  if (to === '/about' || to === '/how-it-works') return <Info className={cls} />;
  if (to === '/pricing') return <Tag className={cls} />;
  return <BookOpen className={cls} />;
}

export function StudentBottomNav() {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const studyPage = pathname === '/' || pathname === '/dashboard' || pathname === '/practice' || /^\/materials(?:\/[^/]+)?$/.test(pathname);
  if (!isAuthenticated || !studyPage) return null;
  return (
    <>
      <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] lg:hidden" />
      <nav aria-label="Study navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 gap-1 border-t border-ink-200 bg-white px-3 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-md lg:hidden">
        {STUDENT_NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end}
            className={({ isActive }) => `flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold ${isActive ? 'bg-teal-50 text-teal-900' : 'text-ink-700'}`}>
            <NavIcon to={item.to} />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
