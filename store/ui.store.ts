import { create } from "zustand";

/** What a new purchase order starts with when it's opened from a stock row, an alert or a supplier. */
export interface PurchaseOrderPrefill {
  supplierId?: string;
  itemId?: string;
  deliverToId?: string;
  quantity?: number;
}

/** What a transfer starts with when it's opened to send a material request. */
export interface TransferPrefill {
  itemId?: string;
  fromId?: string;
  toId?: string;
  quantity?: number;
  /** The approved request it sends. */
  materialRequestId?: string;
}

/** What a material request starts with when it's opened from a project. */
export interface MaterialRequestPrefill {
  projectId?: string;
  itemId?: string;
}

/**
 * Interface state that more than one part of the tree needs. The command
 * palette lives in the app shell, but the top bar's search box, the ⌘K
 * shortcut and the dashboard's New button all open it. The new purchase
 * order drawer is the same: the Inventory page, its stock rows, the
 * dashboard's Reorder and the palette all open it.
 *
 * Server data never goes here; that's TanStack Query's job. This is only for
 * state that exists nowhere but the screen.
 */
interface UiState {
  commandOpen: boolean;
  /** What the palette opens with already typed in ("New" from a New button). */
  commandQuery: string;
  openCommand: (query?: string) => void;
  setCommandOpen: (open: boolean) => void;

  purchaseOrderOpen: boolean;
  purchaseOrderPrefill: PurchaseOrderPrefill;
  openPurchaseOrder: (prefill?: PurchaseOrderPrefill) => void;
  setPurchaseOrderOpen: (open: boolean) => void;

  transferOpen: boolean;
  transferPrefill: TransferPrefill;
  openTransfer: (prefill?: TransferPrefill) => void;
  setTransferOpen: (open: boolean) => void;

  materialRequestOpen: boolean;
  materialRequestPrefill: MaterialRequestPrefill;
  openMaterialRequest: (prefill?: MaterialRequestPrefill) => void;
  setMaterialRequestOpen: (open: boolean) => void;

  /** The new project drawer: Projects & sites and the palette open it. */
  newProjectOpen: boolean;
  setNewProjectOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  commandOpen: false,
  commandQuery: "",
  openCommand: (query = "") => set({ commandOpen: true, commandQuery: query }),
  setCommandOpen: (open) => set({ commandOpen: open }),

  purchaseOrderOpen: false,
  purchaseOrderPrefill: {},
  openPurchaseOrder: (prefill = {}) =>
    set({ purchaseOrderOpen: true, purchaseOrderPrefill: prefill }),
  setPurchaseOrderOpen: (open) => set({ purchaseOrderOpen: open }),

  transferOpen: false,
  transferPrefill: {},
  openTransfer: (prefill = {}) => set({ transferOpen: true, transferPrefill: prefill }),
  setTransferOpen: (open) => set({ transferOpen: open }),

  materialRequestOpen: false,
  materialRequestPrefill: {},
  openMaterialRequest: (prefill = {}) =>
    set({ materialRequestOpen: true, materialRequestPrefill: prefill }),
  setMaterialRequestOpen: (open) => set({ materialRequestOpen: open }),

  newProjectOpen: false,
  setNewProjectOpen: (open) => set({ newProjectOpen: open }),
}));
