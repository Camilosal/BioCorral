import type { Metadata } from "next";
import OfflineRecovery from "@/components/OfflineRecovery";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Trabajar sin conexión · BioCorral",
  robots: { index: false, follow: false },
};

export default function OfflineRecoveryPage() {
  return <OfflineRecovery />;
}
