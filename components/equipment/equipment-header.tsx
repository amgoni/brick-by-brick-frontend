"use client";

import { Plus, Wrench } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { AddEquipmentSheet } from "@/components/equipment/add-equipment-sheet";
import { LogMaintenanceDialog } from "@/components/equipment/equipment-forms";
import { BrowserOnly } from "@/components/ui/browser-only";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { useUrlParam } from "@/hooks/use-url-param";

export function EquipmentHeader() {
  const [adding, setAdding] = useState(false);
  const [logging, setLogging] = useState(false);
  // The page stays mounted when it's left; the dialogs shouldn't be open on return.
  useLayoutEffect(
    () => () => {
      setAdding(false);
      setLogging(false);
    },
    [],
  );

  return (
    <>
      <PageHeader
        title="Equipment"
        description="Owned and hired plant across every site: where it is, who runs it and when it's due a service."
        actions={
          <>
            <Button onClick={() => setLogging(true)}>
              <Wrench />
              Log maintenance
            </Button>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus />
              Add equipment
            </Button>
          </>
        }
      />
      <AddEquipmentSheet open={adding} onOpenChange={setAdding} />
      {/* Starts on the machine that's open, which is in the URL (read in the browser). */}
      <BrowserOnly fallback={null}>
        <SelectedMaintenance open={logging} onOpenChange={setLogging} />
      </BrowserOnly>
    </>
  );
}

function SelectedMaintenance(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [selectedId] = useUrlParam("equipment");
  return <LogMaintenanceDialog {...props} equipmentId={selectedId} />;
}
