import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { instanceSettingsApi } from "@/api/instanceSettings";
import { queryKeys } from "@/lib/queryKeys";

/**
 * Route guard for the Workflows UI (spec 004). Requires both `enableCases` and
 * `enableWorkflowVersions`. Shows a clear disabled state on direct navigation
 * instead of silently failing.
 */
export function WorkflowsExperimentalGate({ children }: { children: ReactNode }) {
  const { data: experimentalSettings, isFetched } = useQuery({
    queryKey: queryKeys.instance.experimentalSettings,
    queryFn: () => instanceSettingsApi.getExperimental(),
  });

  if (!isFetched) return null;
  if (
    experimentalSettings?.enableCases !== true ||
    experimentalSettings?.enableWorkflowVersions !== true
  ) {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-2 px-6 py-16 text-center">
        <h1 className="text-base font-semibold text-foreground">Workflows is turned off</h1>
        <p className="text-sm text-muted-foreground">
          Turn on both Cases and Workflow versions in Experimental settings to use Workflows.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
