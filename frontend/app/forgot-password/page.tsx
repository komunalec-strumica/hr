import { AuthCard } from "@/components/AuthCard"
import { COMPANY_DOMAIN } from "@/lib/auth-email"

const STR = {
  mk: {
    intro: "Внесете ја вашата е-пошта и ќе ви испратиме линк за нова лозинка.",
    email: "Е-пошта",
    submit: "Испрати линк",
    sent: "Ако постои сметка со оваа адреса, испративме линк за нова лозинка. Проверете ја е-поштата.",
    back: "Назад кон најава",
    backHref: "/login",
    errors: {
      domain: `Дозволени се само @${COMPANY_DOMAIN} адреси.`,
      rate_limit: "Премногу обиди во краток период. Почекајте и обидете се повторно.",
      failed: "Линкот не можеше да се испрати. Обидете се повторно.",
    },
  },
  en: {
    intro: "Enter your email and we'll send you a link to set a new password.",
    email: "Email",
    submit: "Send link",
    sent: "If an account with this address exists, we've sent a link to set a new password. Check your email.",
    back: "Back to sign in",
    backHref: "/login?lang=en",
    errors: {
      domain: `Only @${COMPANY_DOMAIN} addresses are allowed.`,
      rate_limit: "Too many attempts in a short time. Wait and try again.",
      failed: "The link could not be sent. Please try again.",
    },
  },
}

interface PageProps {
  searchParams: Promise<{ error?: string; lang?: string; sent?: string }>
}

export default async function ForgotPasswordPage({ searchParams }: PageProps) {
  const params = await searchParams
  const lang = params.lang === "en" ? "en" : "mk"
  const s = STR[lang]
  const error = params.error ? s.errors[params.error as keyof typeof s.errors] : undefined

  return (
    <AuthCard lang={lang}>
      {params.sent ? (
        <p className="login-note" role="status">{s.sent}</p>
      ) : (
        <form method="post" action="/auth/forgot-password">
          <input type="hidden" name="lang" value={lang} />
          <p className="login-note">{s.intro}</p>
          <label htmlFor="email">{s.email}</label>
          <input id="email" name="email" type="text" required autoComplete="username" autoCapitalize="none" spellCheck={false} lang="en" placeholder="ime.prezime" />
          {error && <p className="login-error" role="alert">{error}</p>}
          <button type="submit">{s.submit}</button>
        </form>
      )}

      <a className="login-lang" href={s.backHref}>{s.back}</a>
    </AuthCard>
  )
}
