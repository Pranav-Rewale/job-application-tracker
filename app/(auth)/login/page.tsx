import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyToken } from '@/lib/auth'
import AuthForm from '@/components/AuthForm'

export const metadata = {
  title: 'Sign in — Job Application Tracker',
}

export default async function LoginPage() {
  // Redirect to /board if a valid session already exists
  const cookieStore = await cookies()
  const token = cookieStore.get('session_token')?.value
  if (token) {
    const payload = await verifyToken(token)
    if (payload) redirect('/board')
  }

  return <AuthForm mode="login" />
}
