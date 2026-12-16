import type { AddonStatus } from "@/features/disparos/rules";

export type DisparoAppointmentOption = {
  id: string;
  clientName: string;
  whenLabel: string;
  service: string;
  phone: string | null;
};

export type DisparoClientOption = {
  id: string;
  name: string;
  phone: string | null;
};

export type MasterAddonState = {
  schemaReady: boolean;
  status: AddonStatus | null;
  requestedAt: string | null;
  activatedAt: string | null;
  canceledAt: string | null;
};
