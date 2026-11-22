import { RefreshCw } from "lucide-react";
import { type ComponentType, useEffect, useState } from "react";
import { Button, Notice } from "../../ui/kit";
import { FloorMap } from "./FloorMap";
import type { Floor, Space } from "./floors";

type PlanProps = { floor: Floor; selected?: string; onSelect: (space: Space) => void; className?: string };

/**
 * The 3D plan (FloorScene, scene.ts and three.js) is a file of its own, loaded the first time the Map page
 * opens, so the board starts without it. Once asked for, it is kept for the rest of the visit.
 */
let scene: Promise<ComponentType<PlanProps>> | undefined;
const loadScene = () =>
  (scene ??= import("./FloorScene").then(
    (m) => m.FloorScene,
    (error: unknown) => {
      scene = undefined; // so the next visit to the page tries again
      throw error;
    },
  ));

/**
 * The floor plan on the Map page. The flat plan shows straight away, with the same rooms and the same
 * choosing, and the 3D plan takes its place once its code has arrived. If that code cannot be loaded, which
 * happens when the extension was updated while this tab was open, the flat plan stays and says how to get it back.
 */
export function Plan(props: PlanProps) {
  const [Scene, setScene] = useState<ComponentType<PlanProps>>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let on = true;
    loadScene().then(
      (component) => on && setScene(() => component),
      (error: unknown) => {
        console.error("FBS Remix could not load the 3D map", error);
        if (on) setFailed(true);
      },
    );
    return () => {
      on = false;
    };
  }, []);

  if (Scene) return <Scene {...props} />;
  return (
    <div className="flex flex-col gap-3">
      {failed && (
        <Notice
          tone="warn"
          title="The 3D map did not load"
          action={
            <Button size="sm" icon={<RefreshCw className="size-3.5" />} onClick={() => window.parent.location.reload()}>
              Reload the page
            </Button>
          }
        >
          FBS Remix may have been updated while this tab was open. The flat plan below still works.
        </Notice>
      )}
      <FloorMap {...props} />
    </div>
  );
}
