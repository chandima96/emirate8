'use client';

import Image from 'next/image';
import { motion, type Variants } from 'framer-motion';
import { useState, type CSSProperties } from 'react';
import styles from './MarketFooter.module.css';

// Horizontal cuts follow gaps between rooftops in the 2172px-wide photograph.
const WIDTH = 2172;
const EDGES = [
  0, 160, 210, 310, 366, 454, 529, 630, 710, 789, 887, 987, 1074,
  1193, 1291, 1358, 1422, 1515, 1613, 1683, 1758, 1838, 1927, 2009, 2083, WIDTH,
];

const buildings: Variants = {
  hidden: { y: '48%', opacity: 0 },
  visible: { y: '0%', opacity: 1, transition: { duration: 0.65, ease: [0.18, 0.68, 0.25, 1] } },
};

export function FooterSkyline() {
  const [imageSrc, setImageSrc] = useState('');
  const [finished, setFinished] = useState(false);
  const showGroups = Boolean(imageSrc) && !finished;

  return (
    <div className={styles.skyline} aria-hidden="true">
      <div className={styles.panorama} data-stagger={showGroups || undefined}>
        <Image
          src="/images/dubai-footer-skyline.webp"
          alt=""
          width={WIDTH}
          height={392}
          sizes="(max-width: 46rem) 46rem, 100vw"
          className={styles.skylinePhoto}
          onLoad={(event) => setImageSrc(event.currentTarget.currentSrc)}
        />
        {showGroups && (
          <motion.div
            className={styles.buildingGroups}
            style={{ '--skyline-photo': `url("${imageSrc}")` } as CSSProperties}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.12 }}
            variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
            onAnimationComplete={(state) => {
              if (state === 'visible') setFinished(true);
            }}
          >
            {EDGES.slice(0, -1).map((left, index) => {
              const width = EDGES[index + 1] - left;
              return (
                <motion.span
                  key={left}
                  className={styles.buildings}
                  variants={buildings}
                  style={{ flexGrow: width, backgroundPositionX: `${(100 * left) / (WIDTH - width)}%` }}
                />
              );
            })}
          </motion.div>
        )}
      </div>
    </div>
  );
}
