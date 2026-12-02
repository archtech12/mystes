import { create } from "zustand";

export type Theme = "light" | "dark" | "system";

export interface BusinessProfile {
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  email?: string;
  taxNumber?: string;
  receiptHeaderNote?: string;
  receiptFooterNote?: string;
}

export interface PrinterSettings {
  paperWidth: "80mm" | "58mm";
  autoPrintOnCheckout: boolean;
  printCopies: number;
}

const defaultBusinessProfile: BusinessProfile = {
  shopName: "STES SMART TRADE ENTERPRISE",
  shopAddress: "Shop 14, Commercial District, Main Market",
  shopPhone: "+234 800 000 0000",
  email: "contact@smarttrade.ng",
  taxNumber: "RC-1849204",
  receiptHeaderNote: "*** OFFICIAL SALES RECEIPT ***",
  receiptFooterNote: "Thank you for your patronage! Goods sold in good condition are not returnable.",
};

const defaultPrinterSettings: PrinterSettings = {
  paperWidth: "80mm",
  autoPrintOnCheckout: true,
  printCopies: 1,
};

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

interface AppState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  currentUser: { id: number; username: string; full_name: string; role: string; is_owner: boolean } | null;
  setCurrentUser: (user: { id: number; username: string; full_name: string; role: string; is_owner: boolean } | null) => void;
  licenceStatus: import("./api").LicenceStatus | null;
  setLicenceStatus: (status: import("./api").LicenceStatus | null) => void;
  businessProfile: BusinessProfile;
  setBusinessProfile: (profile: Partial<BusinessProfile>) => void;
  printerSettings: PrinterSettings;
  setPrinterSettings: (settings: Partial<PrinterSettings>) => void;
}

export const useAppStore = create<AppState>((set) => ({
  theme: (localStorage.getItem("stes-theme") as Theme) || "dark",
  setTheme: (theme) => {
    localStorage.setItem("stes-theme", theme);
    set({ theme });
  },
  commandOpen: false,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  currentUser: null,
  setCurrentUser: (currentUser) => set({ currentUser }),
  licenceStatus: null,
  setLicenceStatus: (licenceStatus) => set({ licenceStatus }),
  businessProfile: loadStored<BusinessProfile>("stes-business-profile", defaultBusinessProfile),
  setBusinessProfile: (partial) => {
    set((state) => {
      const updated = { ...state.businessProfile, ...partial };
      localStorage.setItem("stes-business-profile", JSON.stringify(updated));
      return { businessProfile: updated };
    });
  },
  printerSettings: loadStored<PrinterSettings>("stes-printer-settings", defaultPrinterSettings),
  setPrinterSettings: (partial) => {
    set((state) => {
      const updated = { ...state.printerSettings, ...partial };
      localStorage.setItem("stes-printer-settings", JSON.stringify(updated));
      return { printerSettings: updated };
    });
  },
}));
