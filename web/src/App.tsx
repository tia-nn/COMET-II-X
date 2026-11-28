import styles from "./App.module.css";

// 画面の土台。パネルは docs/design/frontend.md 4.2 節の components/ に足していく。
export function App() {
  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <span className={styles.title}>COMET II/X</span>
        <span className={styles.subtitle}>シミュレータ</span>
      </header>
    </div>
  );
}
