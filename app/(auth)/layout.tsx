/**
 * Auth layout — no navbar, full-height centred canvas.
 * The root layout (app/layout.tsx) already provides <html>, <body>, and the
 * ToastProvider, so this nested layout only needs to supply visual structure.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4">
      {children}
    </div>
  )
}
