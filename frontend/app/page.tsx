import { Logo } from '@/components/biosign/logo'
import { LoginCard } from '@/components/biosign/login-card'
import { ThemeToggle } from '@/components/biosign/theme-toggle'

export default function LoginPage() {
  return (
    <main className="bg-login-wash flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="relative grid w-full max-w-6xl overflow-hidden rounded-[2rem] border border-border bg-card/60 shadow-soft lg:grid-cols-[1.15fr_1fr]">
        <ThemeToggle className="absolute right-4 top-4 z-10" />

        <section className="flex flex-col gap-6 p-6 pb-0 sm:p-10 sm:pb-0">
          <div>
            <Logo />
            <p className="mt-1 text-sm text-muted-foreground">
              Smart Attendance, Secure &amp; Seamless
            </p>
          </div>
          <div>
            <h1 className="text-4xl font-extrabold leading-tight text-balance sm:text-5xl">
              Welcome to
              <br />
              BioSign
            </h1>
            <p className="mt-3 max-w-xs text-pretty leading-relaxed text-muted-foreground">
              AI-powered attendance management with face and gesture verification.
            </p>
          </div>
          <div className="mt-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/login-lavender.png"
              alt="A teacher helping a student at a laptop"
              className="only-lavender mx-auto w-full max-w-lg rounded-t-3xl"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/login-eucalyptus.png"
              alt="Two students walking to class"
              className="only-eucalyptus mx-auto w-full max-w-lg rounded-t-3xl"
            />
          </div>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-10">
          <LoginCard />
        </section>
      </div>
    </main>
  )
}
