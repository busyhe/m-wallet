import { NavBar } from '@/components/nav-bar'

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-lg mx-auto min-h-screen relative">
      <main className="pb-32">{children}</main>
      <NavBar />
    </div>
  )
}
