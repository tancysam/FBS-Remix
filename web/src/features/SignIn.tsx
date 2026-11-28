import { RefreshCw, Undo2 } from "lucide-react";
import { type SessionInfo } from "../lib/api";
import { refreshPage, showOriginalSite } from "../lib/host";
import { Button, Logo } from "../ui/kit";

/** Shown whenever FBS says nobody is signed in. What you were doing stays in the address bar. */
export function SignIn({ session }: { session: SessionInfo }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-5 py-12">
      <Logo className="size-12" />
      <div>
        <h1 className="text-xl font-semibold">Sign in to SMU FBS</h1>
        <p className="mt-1 text-ink-2">
          This board books through your own FBS account. Your password is never typed here; you sign in on SMU's own page.
        </p>
      </div>

      <section className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-5">
        <ol className="list-decimal space-y-1.5 pl-5 text-ink-2">
          <li>Show the original FBS site. It is this same page, underneath the board.</li>
          <li>
            Sign in there as usual, including the two-step prompt. If FBS already shows you as signed in, log out
            there and sign in again.
          </li>
          <li>
            The board comes back when FBS reloads, unless Open automatically is off in the toolbar menu. Either way,
            choose Open FBS Remix at the bottom of the page to bring it back.
          </li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={<Undo2 className="size-4" />} onClick={showOriginalSite}>
            Show the original FBS site
          </Button>
          <Button icon={<RefreshCw className="size-4" />} onClick={refreshPage}>
            I have signed in
          </Button>
        </div>
      </section>

      {session.message && <p className="text-[13px] text-ink-3">{session.message}</p>}
    </main>
  );
}
