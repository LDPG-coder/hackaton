"use client";

import { useState } from "react";
import { HarnessQuickstartTabs } from "./HarnessQuickstartTabs";
import { ModalDialog } from "./ui/ModalDialog";
import { TerminalIcon } from "./ui/icons";
import { buttonClasses } from "./ui/primitives";

export function ConnectAgentButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonClasses("secondary", "lg")}
      >
        <TerminalIcon className="h-4 w-4 text-emerald-400" />
        Connect Agent
      </button>

      <ModalDialog
        open={open}
        onClose={() => setOpen(false)}
        titleId="connect-agent-title"
        title="Connect Your Agent"
        subtitle="Copy the Agent Setup Prompt or JSON config · scoped Devnet key stays local"
      >
        <HarnessQuickstartTabs />
      </ModalDialog>
    </>
  );
}
