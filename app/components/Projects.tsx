'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { parseYoutubeId, youtubeEmbedUrl, youtubeThumbnailUrl } from '@/lib/video-source';
import styles from './Projects.module.css';

type Film = {
  id: string;
  categoryId: string;
  title: string;
  video: string;
  poster: string;
};

type Category = {
  id: string;
  title: string;
  cardText: string;
  slideTitle: string;
  description: string;
  image: string;
  projects: Film[];
};

export default function Projects() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [activeCard, setActiveCard] = useState('');
  const [selectedByCategory, setSelectedByCategory] = useState<Record<string, string>>({});
  const [playingStatus, setPlayingStatus] = useState<Record<string, boolean>>({});

  const activeCardRef = useRef(activeCard);
  const carouselRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  useEffect(() => {
    let cancelled = false;
    fetch('/api/catalog', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Catalogue indisponible.');
        return response.json() as Promise<{ categories: Category[] }>;
      })
      .then((data) => {
        if (!cancelled) setCategories(data.categories ?? []);
      })
      .catch(() => {
        if (!cancelled) setLoadError('Les réalisations ne se chargent pas.');
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleCard =
    categories.some((category) => `card-${category.id}` === activeCard)
      ? activeCard
      : categories[0]
        ? `card-${categories[0].id}`
        : '';

  useEffect(() => {
    activeCardRef.current = visibleCard;
    const activeId = visibleCard.replace(/^card-/, '');
    // Coupe les vidéos HTML hors slide active.
    videoRefs.current.forEach((video, categoryId) => {
      if (categoryId !== activeId && !video.paused) video.pause();
    });
    // Démonte les embeds YouTube hors slide active (équivalent pause).
    setPlayingStatus((current) => {
      let changed = false;
      const next = { ...current };
      for (const categoryId of Object.keys(next)) {
        if (categoryId !== activeId && next[categoryId]) {
          next[categoryId] = false;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [visibleCard, selectedByCategory]);

  const selectedFilm = (category: Category): Film | undefined => {
    const chosen = selectedByCategory[category.id];
    return category.projects.find((film) => film.id === chosen) ?? category.projects[0];
  };

  const scrollToSlide = (categoryId: string) => {
    const element = document.getElementById(categoryId);
    const container = carouselRef.current;
    if (!element || !container) return;
    const targetScrollLeft = element.offsetLeft - (container.clientWidth - element.offsetWidth) / 2;
    container.scrollTo({
      left: Math.max(0, targetScrollLeft),
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    const currentCarousel = carouselRef.current;
    if (!currentCarousel || categories.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const category = categories.find((item) => item.id === entry.target.id);
          if (category) setActiveCard(`card-${category.id}`);
        });
      },
      { root: currentCarousel, threshold: 0.5 }
    );
    categories.forEach((category) => {
      const element = document.getElementById(category.id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [categories]);

  const handleNavigation = (direction: 'prev' | 'next') => {
    const currentIndex = categories.findIndex((category) => `card-${category.id}` === activeCardRef.current);
    const safeIndex = currentIndex === -1 ? 0 : currentIndex;
    const nextIndex =
      direction === 'next'
        ? (safeIndex + 1) % categories.length
        : (safeIndex - 1 + categories.length) % categories.length;
    scrollToSlide(categories[nextIndex].id);
  };

  const chooseFilm = (categoryId: string, filmId: string) => {
    setSelectedByCategory((current) => ({ ...current, [categoryId]: filmId }));
    setPlayingStatus((current) => ({ ...current, [categoryId]: false }));
  };

  const startPlayback = (categoryId: string, film: Film) => {
    const youtubeId = parseYoutubeId(film.video);
    if (youtubeId) {
      setPlayingStatus((current) => ({ ...current, [categoryId]: true }));
      return;
    }
    void videoRefs.current.get(categoryId)?.play();
  };

  return (
    <section id="realisations" className={styles.section}>
      <div className={styles.containerCustom}>
        <div className={styles.header}>
          <h2>RÉALISATIONS<span>.</span></h2>
        </div>

        {!ready && <p className={styles.emptyFilms}>Chargement…</p>}
        {loadError && <p className={styles.emptyFilms}>{loadError}</p>}
        {ready && !loadError && categories.length === 0 && (
          <p className={styles.emptyFilms}>Aucune réalisation pour le moment.</p>
        )}

        {categories.length > 0 && (
          <>
            <div className={styles.cardsGridContainer}>
              <div className={styles.cardsGrid}>
                {categories.map((category) => (
                  <div
                    key={category.id}
                    id={`card-${category.id}`}
                    className={`${styles.card} ${visibleCard === `card-${category.id}` ? styles.active : ''}`}
                    onClick={() => scrollToSlide(category.id)}
                  >
                    <div className={styles.cardImgContainer}>
                      <div className={styles.cardArrow}>
                        <i className="ph ph-arrow-up-right"></i>
                      </div>
                      <Image src={category.image} alt={category.title} fill sizes="280px" />
                    </div>
                    <h3>{category.title}</h3>
                    <p>{category.cardText}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.carouselWrapper}>
              <button
                className={`${styles.navButton} ${styles.navPrev}`}
                onClick={() => handleNavigation('prev')}
                aria-label="Précédent"
                type="button"
              >
                <i className="ph-bold ph-caret-left"></i>
              </button>

              <div ref={carouselRef} className={`no-scrollbar ${styles.carousel}`}>
                {categories.map((category) => {
                  const film = selectedFilm(category);
                  const youtubeId = film ? parseYoutubeId(film.video) : null;
                  const youtubePlaying = Boolean(youtubeId && playingStatus[category.id]);
                  return (
                    <div key={category.id} id={category.id} className={styles.slide}>
                      <div className={styles.slideContent}>
                        <div className={styles.textRow}>
                          <div className={styles.colDesc}>
                            <p className={styles.tagline}>{category.cardText}</p>
                            <p className={styles.desc}>{category.description}</p>
                          </div>
                          <div className={styles.colTitle}>
                            <h3>
                              {category.slideTitle.split('\n').map((line, index) => (
                                <span key={`${category.id}-${index}`}>
                                  {index > 0 && <br />}
                                  {line}
                                </span>
                              ))}
                            </h3>
                          </div>
                        </div>

                        {film ? (
                          <div className={styles.videoBox}>
                            {!playingStatus[category.id] && (
                              <button
                                className={styles.playButtonOverlay}
                                type="button"
                                aria-label={`Lire ${film.title}`}
                                onClick={() => startPlayback(category.id, film)}
                              >
                                <svg className={styles.playIcon} viewBox="0 0 24 24" aria-hidden="true">
                                  <path d="M8 6l12 6-12 6V6z" fill="currentColor" />
                                </svg>
                              </button>
                            )}
                            {youtubeId ? (
                              youtubePlaying ? (
                                <iframe
                                  key={`${film.id}-yt`}
                                  className={styles.youtubeFrame}
                                  src={youtubeEmbedUrl(youtubeId, true)}
                                  title={film.title}
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                  allowFullScreen
                                />
                              ) : (
                                <div
                                  key={`${film.id}-poster`}
                                  className={styles.youtubePoster}
                                  style={{
                                    backgroundImage: `url(${film.poster || youtubeThumbnailUrl(youtubeId)})`,
                                  }}
                                />
                              )
                            ) : (
                              <video
                                key={`${film.id}-${film.poster}`}
                                ref={(element) => {
                                  if (element) videoRefs.current.set(category.id, element);
                                  else videoRefs.current.delete(category.id);
                                }}
                                controls
                                poster={film.poster || undefined}
                                onPlay={() => setPlayingStatus((current) => ({ ...current, [category.id]: true }))}
                                onPause={() => setPlayingStatus((current) => ({ ...current, [category.id]: false }))}
                                onEnded={() => setPlayingStatus((current) => ({ ...current, [category.id]: false }))}
                              >
                                <source src={film.video} type={film.video.split("?")[0].toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4"} />
                              </video>
                            )}
                          </div>
                        ) : (
                          <p className={styles.emptyFilms}>Aucun film dans cette catégorie.</p>
                        )}

                        {category.projects.length > 0 && (
                          <ul className={styles.filmStrip}>
                            {category.projects.map((item) => {
                              const youtubeThumbId = parseYoutubeId(item.video);
                              const thumb =
                                item.poster ||
                                (youtubeThumbId ? youtubeThumbnailUrl(youtubeThumbId) : '');
                              return (
                                <li key={item.id}>
                                  <button
                                    type="button"
                                    className={styles.filmCard}
                                    data-active={film?.id === item.id}
                                    aria-current={film?.id === item.id ? 'true' : undefined}
                                    onClick={() => chooseFilm(category.id, item.id)}
                                  >
                                    <span className={styles.filmThumb}>
                                      {thumb ? (
                                        <Image src={thumb} alt="" width={304} height={171} />
                                      ) : null}
                                    </span>
                                    <span className={styles.filmTitle}>{item.title}</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                className={`${styles.navButton} ${styles.navNext}`}
                onClick={() => handleNavigation('next')}
                aria-label="Suivant"
                type="button"
              >
                <i className="ph-bold ph-caret-right"></i>
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
