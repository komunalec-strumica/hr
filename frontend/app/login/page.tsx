import { redirect } from "next/navigation"
import { AuthCard } from "@/components/AuthCard"
import { COMPANY_DOMAIN } from "@/lib/auth-email"
import { createSystemClient } from "@/lib/supabase/system-server"

const STR = {
  mk: {
    email: "Е-пошта",
    password: "Лозинка",
    submit: "Најави се",
    forgot: "Ја заборавивте лозинката?",
    forgotHref: "/forgot-password",
    switchLabel: "English",
    switchHref: "/login?lang=en",
    errors: {
      invalid: "Погрешна е-пошта или лозинка.",
      domain: `Дозволени се само @${COMPANY_DOMAIN} адреси.`,
      no_access: "Вашата сметка нема пристап до оваа апликација.",
      rate_limit: "Премногу обиди во краток период. Почекајте и обидете се повторно.",
      failed: "Неуспешна најава. Обидете се повторно.",
    },
  },
  en: {
    email: "Email",
    password: "Password",
    submit: "Sign in",
    forgot: "Forgot your password?",
    forgotHref: "/forgot-password?lang=en",
    switchLabel: "Македонски",
    switchHref: "/login",
    errors: {
      invalid: "Wrong email or password.",
      domain: `Only @${COMPANY_DOMAIN} addresses are allowed.`,
      no_access: "Your account has no access to this application.",
      rate_limit: "Too many attempts in a short time. Wait and try again.",
      failed: "Sign-in failed. Please try again.",
    },
  },
}

interface PageProps {
  searchParams: Promise<{ error?: string; lang?: string }>
}

export default async function LoginPage({ searchParams }: PageProps) {
  const params = await searchParams

  const supabase = await createSystemClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) redirect("/attendance")

  const lang = params.lang === "en" ? "en" : "mk"
  const s = STR[lang]
  const error = params.error ? s.errors[params.error as keyof typeof s.errors] : undefined

  return (
    <AuthCard lang={lang}>
      <form method="post" action="/auth/login">
        <input type="hidden" name="lang" value={lang} />
        <label htmlFor="email">{s.email}</label>
        <input id="email" name="email" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} lang="en" placeholder="ime.prezime" />
        <label htmlFor="password">{s.password}</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" />
        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit">{s.submit}</button>
      </form>

      <a className="login-lang" href={s.forgotHref}>{s.forgot}</a>
      <a className="login-lang" href={s.switchHref}>{s.switchLabel}</a>
    </AuthCard>
  )
}
