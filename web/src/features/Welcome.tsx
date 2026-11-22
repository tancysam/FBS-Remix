import { Globe, Play } from "lucide-react";
import { demoUrl, IS_DEMO } from "../lib/host";
import { useStored } from "../lib/store";
import { Button, Dialog, Logo } from "../ui/kit";
import { GitHubMark, REPO } from "./limits/AccountChip";

const SITE = "https://fbs-remix.tancysam.dev";

/** A note shown the first time the board opens, and never again once closed. */
export function Welcome() {
  const [seen, setSeen] = useStored("fbs.welcomed", false);
  if (seen || IS_DEMO) return null; // the demo page is the demo, so it starts on the board
  const close = () => setSeen(true);
  const demo = demoUrl();
  return (
    <Dialog
      title="Welcome to FBS Remix"
      onClose={close}
      footer={
        <Button variant="brand" data-autofocus onClick={close}>
          Start booking
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-panel bg-brand-soft p-3">
          <Logo className="size-12 shrink-0" />
          <p className="font-medium text-ink">Every room's free slots on one board, so you can find a room and book it in one place.</p>
        </div>
        <p className="text-ink-2">New here? Try the demo to see how it works, with sample rooms and no account.</p>
        <div className="flex flex-wrap gap-2">
          <a href={SITE} target="_blank" rel="noreferrer" className="k-btn k-btn-secondary">
            <span className="k-btn-label">
              <Globe className="size-4 text-brand" aria-hidden />
              Website<span className="sr-only">, opens in a new tab</span>
            </span>
          </a>
          {demo && (
            <a href={demo} target="_blank" rel="noreferrer" className="k-btn k-btn-secondary">
              <span className="k-btn-label">
                <Play className="size-4 text-brand" aria-hidden />
                Demo<span className="sr-only">, opens in a new tab</span>
              </span>
            </a>
          )}
          <a href={REPO} target="_blank" rel="noreferrer" className="k-btn k-btn-secondary">
            <span className="k-btn-label">
              <GitHubMark />
              GitHub<span className="sr-only">, opens in a new tab</span>
            </span>
          </a>
        </div>
      </div>
    </Dialog>
  );
}
