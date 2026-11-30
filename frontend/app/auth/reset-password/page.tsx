import { AuthCard } from "@/components/AuthCard"

const STR = {
  mk: {
    password: "Нова лозинка",
    hint: "Најмалку 8 знаци.",
    confirm: "Потврдете ја лозинката",
    submit: "Зачувај лозинка",
    invalid: "Линкот е неважечки или веќе искористен.",
    requestNew: "Побарајте нов линк",
    requestNewHref: "/forgot-password",
    errors: {
      too_short: "Лозинката мора да има најмалку 8 знаци.",
      differ: "Лозинките не се совпаѓаат.",
      same_password: "Новата лозинка мора да се разликува од старата.",
      weak_password: "Лозинката е преслаба. Изберете посилна.",
      failed: "Лозинката не можеше да се зачува. Обидете се повторно.",
    },
  },
  en: {
    password: "New password",
    hint: "At least 8 characters.",
    confirm: "Confirm the password",
    submit: "Save password",
    invalid: "This link is invalid or has already been used.",
    requestNew: "Request a new link",
    requestNewHref: "/forgot-password?lang=en",
    errors: {
      too_short: "The password must have at least 8 characters.",
      differ: "The passwords don't match.",
      same_password: "The new password must be different from the old one.",
      weak_password: "This password is too weak. Choose a stronger one.",
      failed: "The password could not be saved. Please try again.",
    },
  },
}

interface PageProps {
  searchParams: Promise<{ token_hash?: string; verified?: string; error?: string; lang?: string }>
}

export default async function ResetPasswordPage({ searchParams }: PageProps) {
  const params = await searchParams
  const lang = params.lang === "en" ? "en" : "mk"
  const s = STR[lang]

  // The form never touches the token. It is spent when the form is sent, so mail
  // scanners that open links can't burn it.
  if (params.error === "link" || (!params.token_hash && !params.verified)) {
    return (
      <AuthCard lang={lang}>
        <p className="login-error" role="alert">{s.invalid}</p>
        <a className="login-lang" href={s.requestNewHref}>{s.requestNew}</a>
      </AuthCard>
    )
  }

  const error = params.error ? s.errors[params.error as keyof typeof s.errors] : undefined

  return (
    <AuthCard lang={lang}>
      <form method="post" action="/auth/set-password">
        <input type="hidden" name="lang" value={lang} />
        {params.token_hash && <input type="hidden" name="token_hash" value={params.token_hash} />}
        <label htmlFor="password">{s.password}</label>
        <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" lang="en" />
        <label htmlFor="confirm">{s.confirm}</label>
        <input id="confirm" name="confirm" type="password" required autoComplete="new-password" lang="en" />
        <p className="login-note">{s.hint}</p>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit">{s.submit}</button>
      </form>
    </AuthCard>
  )
}
