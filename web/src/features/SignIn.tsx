import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Undo2 } from "lucide-react";
import { api, keys, type SessionInfo } from "../lib/api";
import { showOriginalSite } from "../lib/host";
import { Button, Logo, Notice } from "../ui/kit";

/** Shown whenever FBS says nobody is signed in. What you were doing stays in the address bar. */
export function SignIn({ session }: { session: SessionInfo }) {
  const client = useQueryClient();
  const recheck = useMutation({
    mutationFn: () => api.session(true),
    onSuccess: (data) => client.setQueryData(keys.session, data),
  });
  const stillOut = recheck.isSuccess && !recheck.data.signedIn;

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
          <li>Sign in there as usual, including the two-step prompt.</li>
          <li>
            The board comes back when FBS reloads, unless Open automatically is off in the toolbar menu. Either way,
            choose Open FBS Remix at the bottom of the page to bring it back.
          </li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={<Undo2 className="size-4" />} onClick={showOriginalSite}>
            Show the original FBS site
          </Button>
          <Button icon={<RefreshCw className="size-4" />} busy={recheck.isPending} onClick={() => recheck.mutate()}>
            I have signed in
          </Button>
        </div>
      </section>

      {stillOut ? (
        <Notice tone="warn">Still not signed in. {recheck.data.message}</Notice>
      ) : (
        session.message && !recheck.isPending && <p className="text-[13px] text-ink-3">{session.message}</p>
      )}
      {recheck.isError && <Notice tone="danger">{recheck.error.message}</Notice>}
    </main>
  );
}
