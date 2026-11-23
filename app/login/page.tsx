const ERRORS: Record<string, string> = {
  "not-allowed": "That Google account isn't allowed. Sign in with your own account.",
  state: "The sign-in expired. Try again.",
  google: "Google sign-in failed. Try again.",
  client: "Google rejected the app's keys: check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel.",
  redirect: "Google rejected the return address: APP_URL in Vercel must match the redirect URI in Google Cloud.",
  grant: "Google says the sign-in code was already used or expired. Try again.",
  key: "ENCRYPTION_KEY or SESSION_SECRET in Vercel isn't valid: paste it again from the key page.",
  db: "The app can't reach its database: check DATABASE_URL in Vercel.",
};
const errorText = (e: string) => e.startsWith("env-") ? `${e.slice(4)} is missing in Vercel's environment variables.` : ERRORS[e] ?? "Sign-in failed.";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center gap-6 text-center">
      <img src="/icons/icon-192.png" alt="" width={72} height={72} className="rounded-2xl" />
      <div>
        <h1 className="text-2xl font-semibold">Coach</h1>
        <p className="muted mt-1">London 2027, sub-2:45</p>
      </div>
      {error && <p className="text-bad text-sm">{errorText(error)}</p>}
      <a href="/api/auth/login" className="rounded-xl bg-accent px-6 py-3 font-medium text-white">Sign in with Google</a>
      <p className="muted max-w-xs text-xs">Google also asks for read-only access to your calendars, so the coach can see Runna and your plans.</p>
    </div>
  );
}
