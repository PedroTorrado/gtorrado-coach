const ERRORS: Record<string, string> = {
  "not-allowed": "That Google account isn't allowed. Sign in with your own account.",
  state: "The sign-in expired. Try again.",
  google: "Google sign-in failed. Try again.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center gap-6 text-center">
      <img src="/icons/icon-192.png" alt="" width={72} height={72} className="rounded-2xl" />
      <div>
        <h1 className="text-2xl font-semibold">Coach</h1>
        <p className="muted mt-1">London 2027, sub-2:45</p>
      </div>
      {error && <p className="text-bad text-sm">{ERRORS[error] ?? "Sign-in failed."}</p>}
      <a href="/api/auth/login" className="rounded-xl bg-accent px-6 py-3 font-medium text-white">Sign in with Google</a>
      <p className="muted max-w-xs text-xs">Google also asks for read-only access to your calendars, so the coach can see Runna and your plans.</p>
    </div>
  );
}
