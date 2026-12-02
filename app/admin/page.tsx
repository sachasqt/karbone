'use client';

import { FormEvent, useEffect, useState } from 'react';
import Image from 'next/image';
import styles from './admin.module.css';

type Film = {
  id: string;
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

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error || 'Action impossible.';
  } catch {
    return 'Action impossible.';
  }
}

export default function AdminPage() {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadCatalog = async () => {
    const response = await fetch('/api/catalog', { cache: 'no-store' });
    const body = (await response.json()) as { categories: Category[] };
    setCategories(body.categories ?? []);
  };

  useEffect(() => {
    fetch('/api/admin/session', { cache: 'no-store' })
      .then((response) => {
        setAuthed(response.ok);
        if (response.ok) return loadCatalog();
      })
      .finally(() => setReady(true));
  }, []);

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setMessage('');
    setPending(true);
    try {
      const password = String(new FormData(event.currentTarget).get('password') ?? '');
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      setAuthed(true);
      await loadCatalog();
    } catch {
      setMessage('Connexion impossible.');
    } finally {
      setPending(false);
    }
  };

  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    setAuthed(false);
    setCategories([]);
  };

  const createCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setMessage('');
    setPending(true);
    const form = event.currentTarget;
    try {
      const response = await fetch('/api/categories', { method: 'POST', body: new FormData(form) });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      form.reset();
      await loadCatalog();
    } catch {
      setMessage('Création impossible.');
    } finally {
      setPending(false);
    }
  };

  const saveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setMessage('');
    setPending(true);
    const form = event.currentTarget;
    const categoryId = String(new FormData(form).get('categoryId') ?? '');
    try {
      const response = await fetch(`/api/categories/${categoryId}`, { method: 'PATCH', body: new FormData(form) });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      setEditingId(null);
      await loadCatalog();
    } catch {
      setMessage('Enregistrement impossible.');
    } finally {
      setPending(false);
    }
  };

  const removeCategory = async (category: Category) => {
    if (pending) return;
    if (!window.confirm(`Supprimer la catégorie « ${category.title} » et tous ses films ?`)) return;
    setMessage('');
    setPending(true);
    try {
      const response = await fetch(`/api/categories/${category.id}`, { method: 'DELETE' });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      await loadCatalog();
    } catch {
      setMessage('Suppression impossible.');
    } finally {
      setPending(false);
    }
  };

  const createFilm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setMessage('');
    const form = event.currentTarget;
    const body = new FormData(form);
    const categoryId = String(body.get('categoryId') ?? '');
    setPending(true);
    setUploadingId(categoryId);
    try {
      const response = await fetch('/api/projects', { method: 'POST', body });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      form.reset();
      await loadCatalog();
    } catch {
      setMessage('Envoi impossible.');
    } finally {
      setPending(false);
      setUploadingId(null);
    }
  };

  const removeFilm = async (film: Film) => {
    if (pending) return;
    if (!window.confirm(`Supprimer le film « ${film.title} » ?`)) return;
    setMessage('');
    setPending(true);
    try {
      const response = await fetch(`/api/projects/${film.id}`, { method: 'DELETE' });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      await loadCatalog();
    } catch {
      setMessage('Suppression impossible.');
    } finally {
      setPending(false);
    }
  };

  if (!ready) {
    return (
      <main className={styles.page}>
        <p className={styles.hint}>Chargement…</p>
      </main>
    );
  }

  if (!authed) {
    return (
      <main className={styles.page}>
        <div className={styles.wrap}>
          <h1>Admin<span>.</span></h1>
          <form className={`${styles.card} ${styles.form}`} onSubmit={login}>
            <label>
              Mot de passe
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            {message && <p className={styles.error}>{message}</p>}
            <button type="submit" disabled={pending}>Entrer</button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <div className={styles.top}>
          <h1>Réalisations<span>.</span></h1>
          <button className={styles.ghost} type="button" onClick={logout}>Sortir</button>
        </div>
        <p className={styles.hint}>Les changements apparaissent sur l’accueil après un refresh.</p>
        {message && <p className={styles.error}>{message}</p>}

        <section className={styles.block}>
          <h2>Nouvelle catégorie<span>.</span></h2>
          <form className={styles.form} onSubmit={createCategory}>
            <label>
              Nom
              <input name="title" required maxLength={80} placeholder="Documentaire" />
            </label>
            <label>
              Texte de la carte
              <input name="cardText" required maxLength={280} />
            </label>
            <label>
              Titre du slide
              <textarea name="slideTitle" maxLength={80} rows={2} placeholder="Optionnel. Sinon, le nom est repris." />
            </label>
            <label>
              Description
              <textarea name="description" required maxLength={2000} />
            </label>
            <label>
              Image
              <input name="image" type="file" accept="image/jpeg,image/png,image/webp" required />
            </label>
            <button type="submit" disabled={pending}>Créer la catégorie</button>
          </form>
        </section>

        <section className={styles.categoryList}>
          <h2>Catégories<span>.</span></h2>
          {categories.length === 0 && <p className={styles.hint}>Aucune catégorie.</p>}
          {categories.map((category) => (
            <article key={category.id} className={styles.category}>
              <div className={styles.head}>
                <div>
                  <p className={styles.kicker}>Catégorie</p>
                  <h3>{category.title}</h3>
                  <p className={styles.hint}>{category.cardText}</p>
                  <p className={styles.summary}>{category.description}</p>
                </div>
                <Image className={styles.thumb} src={category.image} alt={category.title} width={120} height={72} />
              </div>
              {editingId === category.id ? (
                <form className={styles.form} onSubmit={saveCategory}>
                  <input type="hidden" name="categoryId" value={category.id} />
                  <label>
                    Nom
                    <input name="title" required maxLength={80} defaultValue={category.title} />
                  </label>
                  <label>
                    Texte de la carte
                    <input name="cardText" required maxLength={280} defaultValue={category.cardText} />
                  </label>
                  <label>
                    Titre du slide
                    <textarea name="slideTitle" maxLength={80} rows={2} defaultValue={category.slideTitle} />
                  </label>
                  <label>
                    Description
                    <textarea name="description" required maxLength={2000} defaultValue={category.description} />
                  </label>
                  <label>
                    Nouvelle image, optionnelle
                    <input name="image" type="file" accept="image/jpeg,image/png,image/webp" />
                  </label>
                  <div className={styles.actions}>
                    <button type="submit" disabled={pending}>Enregistrer</button>
                    <button className={styles.ghost} type="button" onClick={() => setEditingId(null)} disabled={pending}>
                      Annuler
                    </button>
                  </div>
                </form>
              ) : (
                <div className={styles.actions}>
                  <button className={styles.ghost} type="button" onClick={() => setEditingId(category.id)} disabled={pending}>
                    Modifier
                  </button>
                  <button className={styles.danger} type="button" onClick={() => removeCategory(category)} disabled={pending}>
                    Supprimer la catégorie
                  </button>
                </div>
              )}
              <div className={styles.films}>
                <h4>Films déjà ajoutés</h4>
                {category.projects.length === 0 && <p className={styles.hint}>Aucun film.</p>}
                {category.projects.map((film) => (
                  <div key={film.id} className={styles.film}>
                    <div>
                      <strong>{film.title}</strong>
                      <p>{film.video}</p>
                    </div>
                    <button className={styles.danger} type="button" onClick={() => removeFilm(film)} disabled={pending}>
                      Supprimer
                    </button>
                  </div>
                ))}
              </div>
              <form className={styles.filmForm} onSubmit={createFilm}>
                <h4>Ajouter un film</h4>
                <input type="hidden" name="categoryId" value={category.id} />
                <label>
                  Nom du film
                  <input name="title" required maxLength={120} disabled={uploadingId === category.id} />
                </label>
                <label>
                  Fichier vidéo
                  <input name="video" type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" disabled={uploadingId === category.id} />
                </label>
                <label>
                  Ou lien de release
                  <input name="videoUrl" type="url" placeholder="https://" disabled={uploadingId === category.id} />
                </label>
                <label>
                  Affiche, optionnelle
                  <input name="poster" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingId === category.id} />
                </label>
                <button
                  type="submit"
                  disabled={pending}
                  className={uploadingId === category.id ? styles.busy : undefined}
                  aria-busy={uploadingId === category.id}
                >
                  {uploadingId === category.id ? 'Envoi en cours…' : 'Ajouter le film'}
                </button>
              </form>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
