import type { Metadata } from "next";
import { EquipmentHeader } from "@/components/equipment/equipment-header";
import { EquipmentRegister } from "@/components/equipment/equipment-register";

export const metadata: Metadata = { title: "Equipment" };

export default function EquipmentPage() {
  return (
    <>
      <EquipmentHeader />
      <EquipmentRegister />
    </>
  );
}
