import { useEffect } from "react";
import { useClock } from "../state/clockStore";
import { useBag } from "../state/bagStore";
import Header from "./Header";
import Sidebar from "./Sidebar";
import Footer from "./Footer";
import CardGrid from "./CardGrid";
import OpenBagScreen from "./OpenBagScreen";
import { ErrorBoundary } from "./ErrorBoundary";
import styles from "./App.module.css";

export default function App() {
  const status = useBag((s) => s.status);

  // The single 100 ms playback tick (tech-notes.md §6). Mounted once.
  useEffect(() => {
    const id = setInterval(() => useClock.getState().tick(), 100);
    return () => clearInterval(id);
  }, []);

  if (status !== "ready") return <OpenBagScreen />;

  return (
    <>
      <Header />
      <div className={styles.body}>
        <Sidebar />
        <main className={styles.main}>
          <ErrorBoundary>
            <CardGrid />
          </ErrorBoundary>
        </main>
      </div>
      <Footer />
    </>
  );
}
