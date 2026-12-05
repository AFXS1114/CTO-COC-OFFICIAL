'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FileText, Globe, ArrowRight, BookUser, Settings, User, HeartPulse, Laptop } from 'lucide-react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import TodaySpotlight from '@/components/today-spotlight';

export default function Home() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    let frame = 0;
    const onMove = (e: MouseEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Opposite of cursor position: bg drifts away from the mouse
        const x = -(e.clientX / window.innerWidth - 0.5) * 40;
        const y = -(e.clientY / window.innerHeight - 0.5) * 40;
        setOffset({ x, y });
      });
    };
    window.addEventListener('mousemove', onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);

  // Lock page scrolling on the homepage only
  useEffect(() => {
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    };
  }, []);

  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden antialiased">
      {/* Stretched background image with parallax (drifts opposite to mouse) */}
      <div
        className="absolute -inset-[48px] overflow-hidden"
        aria-hidden
      >
        <img
          src="/bg-image.jpg"
          alt=""
          className="h-full w-full object-cover will-change-transform transition-transform duration-300 ease-out saturate-[1.4] brightness-110 contrast-105"
          style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
        />
      </div>
      {/* Opaque bluish overlay */}
      <div className="absolute inset-0 bg-blue-950/50" />

      <header className="absolute top-4 right-4 z-20">
        <ThemeToggle />
      </header>
      <main className="relative z-10 flex w-full flex-1 flex-col items-center gap-8 overflow-y-auto pt-16 pb-4 min-h-0">
        <div className="grid w-full max-w-6xl grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          <div className="w-full md:col-span-2 lg:col-span-3">
            <TodaySpotlight />
          </div>

          <Link href="/profile" className="group">
            <Card className="group/card relative h-full overflow-hidden border-2 border-transparent transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/25 before:pointer-events-none before:absolute before:inset-0 before:-translate-x-[150%] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent before:transition-transform before:duration-1000 before:ease-out before:group-hover/card:translate-x-[150%]">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-xl font-headline group-hover:text-primary transition-colors">
                  <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                    <User className="h-6 w-6" />
                  </div>
                  My Profile
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-base">
                  Check your current balances for CTO, COC, and WAN. Manage your account settings and password.
                </CardDescription>
                <Button variant="link" className="p-0 mt-4 font-semibold text-primary group-hover:gap-3 transition-all">
                  Go to profile <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/leave-cto" className="group">
            <Card className="group/card relative h-full overflow-hidden border-2 border-transparent transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/25 before:pointer-events-none before:absolute before:inset-0 before:-translate-x-[150%] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent before:transition-transform before:duration-1000 before:ease-out before:group-hover/card:translate-x-[150%]">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-xl font-headline group-hover:text-primary transition-colors">
                  <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                    <FileText className="h-6 w-6" />
                  </div>
                  File Leave/CTO
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-base">
                  Submit a new application for Leave or Compensatory Time-Off. Digital forms ready for printing.
                </CardDescription>
                <Button variant="link" className="p-0 mt-4 font-semibold text-primary group-hover:gap-3 transition-all">
                  Go to form <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/wellness-leave" className="group">
            <Card className="group/card relative h-full overflow-hidden border-2 border-transparent transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:border-accent/40 hover:shadow-2xl hover:shadow-accent/25 before:pointer-events-none before:absolute before:inset-0 before:-translate-x-[150%] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent before:transition-transform before:duration-1000 before:ease-out before:group-hover/card:translate-x-[150%]">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-xl font-headline group-hover:text-accent transition-colors">
                  <div className="p-2 rounded-lg bg-accent/10 group-hover:bg-accent group-hover:text-accent-foreground transition-all">
                    <HeartPulse className="h-6 w-6" />
                  </div>
                  Wellness Leave
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-base">
                  File for your annual 5-day Wellness Leave. No COC balance required for this request type.
                </CardDescription>
                <Button variant="link" className="p-0 mt-4 font-semibold text-accent group-hover:gap-3 transition-all">
                  Go to form <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/wan-coc" className="group">
            <Card className="group/card relative h-full overflow-hidden border-2 border-transparent transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/25 before:pointer-events-none before:absolute before:inset-0 before:-translate-x-[150%] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent before:transition-transform before:duration-1000 before:ease-out before:group-hover/card:translate-x-[150%]">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-xl font-headline group-hover:text-primary transition-colors">
                  <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                    <Globe className="h-6 w-6" />
                  </div>
                  File WAN/COC
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-base">
                  Register your rendered overtime hours. Earn credits to be used for future leave applications.
                </CardDescription>
                <Button variant="link" className="p-0 mt-4 font-semibold text-primary group-hover:gap-3 transition-all">
                  Go to form <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/work-from-home" className="group">
            <Card className="group/card relative h-full overflow-hidden border-2 border-transparent transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/25 before:pointer-events-none before:absolute before:inset-0 before:-translate-x-[150%] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent before:transition-transform before:duration-1000 before:ease-out before:group-hover/card:translate-x-[150%]">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-xl font-headline group-hover:text-primary transition-colors">
                  <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                    <Laptop className="h-6 w-6" />
                  </div>
                  Work From Home
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-base">
                  Submit and track your remote work assignments. Digital logs for off-site productivity.
                </CardDescription>
                <Button variant="link" className="p-0 mt-4 font-semibold text-primary group-hover:gap-3 transition-all">
                  Go to module <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/manage-cto-coc" className="group">
            <Card className="group/card relative h-full overflow-hidden border-2 border-transparent transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/25 before:pointer-events-none before:absolute before:inset-0 before:-translate-x-[150%] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent before:transition-transform before:duration-1000 before:ease-out before:group-hover/card:translate-x-[150%]">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-xl font-headline group-hover:text-primary transition-colors">
                  <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                    <BookUser className="h-6 w-6" />
                  </div>
                  Manage Records
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-base">
                  Admin portal for reviewing and approving filed requests. Restricted to Records Admin access.
                </CardDescription>
                <Button variant="link" className="p-0 mt-4 font-semibold text-primary group-hover:gap-3 transition-all">
                  Go to dashboard <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/settings" className="group">
            <Card className="group/card relative h-full overflow-hidden border-2 border-transparent transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:border-primary/40 hover:shadow-2xl hover:shadow-primary/25 before:pointer-events-none before:absolute before:inset-0 before:-translate-x-[150%] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent before:transition-transform before:duration-1000 before:ease-out before:group-hover/card:translate-x-[150%]">
              <CardHeader>
                <CardTitle className="flex items-center gap-3 text-xl font-headline group-hover:text-primary transition-colors">
                  <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                    <Settings className="h-6 w-6" />
                  </div>
                  System Setup
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-base">
                  Configure system limits, manage employee lists, and oversee application user accounts.
                </CardDescription>
                <Button variant="link" className="p-0 mt-4 font-semibold text-primary group-hover:gap-3 transition-all">
                  Go to settings <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </Link>
        </div>
      </main>
      <footer className="relative z-10 w-full text-center text-sm text-slate-300 py-8">
        <div className="flex flex-col items-center gap-1">
          <p>© 2026 Bulan Fish Port Complex</p>
          <a href="https://www.facebook.com/parakapeako" target="_blank" rel="noopener noreferrer" className="text-slate-300 hover:text-white transition-colors">
            {'{bug}'}
          </a>
        </div>
      </footer>
    </div>
  );
}
