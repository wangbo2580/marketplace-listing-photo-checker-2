"use client";

// The header's account area, at its right end. The signed-out header shows
// the Google sign-in link (data-shipsite-google-login, the control the
// platform's session probe looks for); once /api/auth/me answers with a
// signed-in account it shows the email, the plan's remaining monthly visual
// checks and a sign-out button. The sign-in link renders immediately — while
// the session check is still in flight too — so the prerendered HTML carries
// the control and a signed-out visit never sees a flash of a signed-in
// state. A signed-in visitor sees their own account area the moment the
// session check answers.

import { useEffect, useState } from "react";

type Account = {
  email: string;
  name?: string;
  tier: string;
  visual_checks: { per_month: number; used_this_month: number; remaining: number };
};

/** undefined: the session check is still in flight; null: signed out. */
let accountState: Account | null | undefined;

const listeners = new Set<(a: Account | null | undefined) => void>();

function setAccount(next: Account | null | undefined) {
  accountState = next;
  for (const listener of listeners) listener(next);
}

async function fetchAccount() {
  try {
    const res = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (!res.ok) {
      setAccount(null);
      return;
    }
    const data = (await res.json()) as { account: Account | null };
    setAccount(data.account ?? null);
  } catch {
    setAccount(null);
  }
}

export function AccountArea() {
  const [account, setLocal] = useState<Account | null | undefined>(accountState);

  useEffect(() => {
    listeners.add(setLocal);
    if (accountState === undefined) void fetchAccount();
    return () => {
      listeners.delete(setLocal);
    };
  }, []);

  if (account) {
    return <SignedIn account={account} />;
  }

  // Signed out, or the session check is still in flight: show the sign-in
  // link (this is also what the prerendered HTML exports, so the control is
  // present before any client JavaScript runs).
  return (
    <a className="signin" href="/api/auth/google/start" target="_top" aria-label="Sign in with Google" data-shipsite-google-login="true">
      Sign in
    </a>
  );
}

function SignedIn({ account }: { account: Account }) {
  async function signOut() {
    setAccount(null);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {
      /* the session is dropped locally either way */
    }
    window.location.assign("/");
  }

  return (
    <div className="navaccount" data-shipsite-plan={account.tier}>
      <span className="navaccount-email">{account.email}</span>
      <span className="navaccount-meter">
        {account.visual_checks.remaining} of {account.visual_checks.per_month} visual checks left this month
      </span>
      <button type="button" className="navsignout" onClick={signOut}>
        Sign out
      </button>
    </div>
  );
}

export default AccountArea;
