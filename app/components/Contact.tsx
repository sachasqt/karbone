'use client';

import styles from './Contact.module.css';
import Image from 'next/image';
import { useSiteAssets } from '@/app/hooks/useSiteAssets';

export default function Contact() {
  const { siteAssets } = useSiteAssets();

  return (
    <section id="contact" className={styles.section}>
      <div className="container">
        <div className={styles.container}>
          <div className={styles.imgContainer}>
            <Image src={siteAssets.team} alt="Equipe" fill sizes="(max-width: 1200px) 90vw, 500px" />
          </div>
          <div className={styles.contactContainer}>
            <h2 className={styles.title}>
              Un projet ? <br /> <span>Discutons-en.</span>
            </h2>
            <a href="mailto:karboneproductions@gmail.com" className={styles.btn}>
              Nous contacter <i className="ph-bold ph-paper-plane-right"></i>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
