import Image from 'next/image';
import styles from './DubaiHeroBackdrop.module.css';

export function DubaiHeroBackdrop() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <link rel="preload" as="image" href="/hero/cloud-cover.webp" media="(prefers-reduced-motion: no-preference)" />
      <Image
        src="/hero/palm-jumeirah-aerial.webp"
        alt=""
        fill
        preload
        className={styles.city}
      />
      <div className={styles.clouds} />
    </div>
  );
}
