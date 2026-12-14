import { useSyncExternalStore } from "react";
import { useInteractionCount } from "@/app/interactionLock";
import { updateService, type UpdateService } from "@/services/updates";

export function UpdatePrompt({
  service = updateService,
}: {
  service?: UpdateService;
}) {
  const state = useSyncExternalStore(service.subscribe, service.getState);
  const interactions = useInteractionCount();

  if (
    state.status !== "available" ||
    state.dismissed ||
    interactions > 0
  ) {
    return null;
  }

  return (
    <div className="update-banner" role="status">
      <span>
        Version {state.availableVersion} is ready. You are on {state.currentVersion}.
      </span>
      {state.error ? (
        <span className="update-banner__error" role="alert">
          {state.error}
        </span>
      ) : null}
      <div className="update-banner__actions">
        <button
          type="button"
          className="button button--small button--primary"
          onClick={() => {
            service.applyUpdate();
          }}
        >
          Update now
        </button>
        <button
          type="button"
          className="button button--small button--ghost"
          onClick={() => {
            service.dismiss();
          }}
        >
          Later
        </button>
      </div>
    </div>
  );
}
