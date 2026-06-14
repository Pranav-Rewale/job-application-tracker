import { redirect } from 'next/navigation'

/**
 * Root page — redirect to /board.
 * The proxy handles auth; unauthenticated users will be bounced to /login.
 */
export default function RootPage() {
  redirect('/board')
}
