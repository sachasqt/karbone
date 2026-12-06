'use client';

import { FormEvent, useEffect, useState } from 'react';
import Image from 'next/image';
import { classifyHttpsUrl, type HttpsUrlKind } from '@/lib/video-source';
import styles from './admin.module.css';

function projectUrlLabel(kind: HttpsUrlKind, hasValue: boolean): string {
  if (!hasValue) return 'Lien YouTube ou lien de release GitHub';
  if (kind === 'youtube') return 'Lien YouTube (lecture embarquée sur le site)';
  if (kind === 'github-release') return 'Lien de release GitHub (fichier vidéo)';
  return 'Lien YouTube ou lien de release GitHub';
}

type Film = {
  id: string;
  title: string;
  video: string;
  poster: string;
};

type Draft = {
  id: string;
  categoryId: string;
  title: string;
  folderUrl: string;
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

function Chevron({ direction }: { direction: 'up' | 'down' }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={direction === 'up' ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MoveArrow({ direction }: { direction: 'up' | 'down' }) {
  const up = direction === 'up';
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={up ? 'M12 19V6' : 'M12 5v13'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
      <path
        d={up ? 'M6 11l6-6 6 6' : 'M6 13l6 6 6-6'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function AdminPage() {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [draftUrlByCategory, setDraftUrlByCategory] = useState<Record<string, string>>({});
  const [editDraftUrl, setEditDraftUrl] = useState('');
  const [projectUrlByCategory, setProjectUrlByCategory] = useState<Record<string, string>>({});
  const [catalogWritable, setCatalogWritable] = useState(false);

  const loadCatalog = async () => {
    const response = await fetch('/api/catalog', { cache: 'no-store' });
    const body = (await response.json()) as { categories: Category[] };
    setCategories(body.categories ?? []);
    const draftsResponse = await fetch('/api/drafts', { cache: 'no-store' });
    if (!draftsResponse.ok) return;
    const draftsBody = (await draftsResponse.json()) as { drafts?: Draft[] };
    setDrafts(draftsBody.drafts ?? []);
  };

  const applySession = async (response: Response) => {
    if (!response.ok) {
      setAuthed(false);
      setCatalogWritable(false);
      return false;
    }
    const body = (await response.json()) as { catalogWritable?: boolean };
    setAuthed(true);
    setCatalogWritable(Boolean(body.catalogWritable));
    return true;
  };

  useEffect(() => {
    fetch('/api/admin/session', { cache: 'no-store' })
      .then(async (response) => {
        if (await applySession(response)) await loadCatalog();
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
      const session = await fetch('/api/admin/session', { cache: 'no-store' });
      if (await applySession(session)) await loadCatalog();
    } catch {
      setMessage('Connexion impossible.');
    } finally {
      setPending(false);
    }
  };

  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    setMenuOpen(false);
    setAuthed(false);
    setCatalogWritable(false);
    setCategories([]);
  };

  const moveCategory = async (category: Category, direction: 'up' | 'down') => {
    if (pending) return;
    setMessage('');
    setPending(true);
    try {
      const response = await fetch(`/api/categories/${category.id}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direction }),
      });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      await loadCatalog();
    } catch {
      setMessage('Déplacement impossible.');
    } finally {
      setPending(false);
    }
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
    if (!window.confirm(`Supprimer la catégorie « ${category.title} » et tous ses projets ?`)) return;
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
      setProjectUrlByCategory((current) => ({ ...current, [categoryId]: '' }));
      await loadCatalog();
    } catch {
      setMessage('Envoi impossible.');
    } finally {
      setPending(false);
      setUploadingId(null);
    }
  };

  const createDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setMessage('');
    setPending(true);
    const form = event.currentTarget;
    const body = new FormData(form);
    const categoryId = String(body.get('categoryId') ?? '');
    try {
      const response = await fetch('/api/drafts', { method: 'POST', body });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      form.reset();
      setDraftUrlByCategory((current) => ({ ...current, [categoryId]: '' }));
      await loadCatalog();
    } catch {
      setMessage('Brouillon impossible.');
    } finally {
      setPending(false);
    }
  };

  const saveDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !editingDraftId) return;
    setMessage('');
    setPending(true);
    const body = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/drafts/${editingDraftId}`, { method: 'PATCH', body });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      setEditingDraftId(null);
      setEditDraftUrl('');
      await loadCatalog();
    } catch {
      setMessage('Modification impossible.');
    } finally {
      setPending(false);
    }
  };

  const startEditDraft = (draft: Draft) => {
    setEditingDraftId(draft.id);
    setEditDraftUrl(draft.folderUrl);
  };

  const removeDraft = async (draft: Draft) => {
    if (pending) return;
    if (!window.confirm(`Supprimer le brouillon « ${draft.title} » ?`)) return;
    setMessage('');
    setPending(true);
    try {
      const response = await fetch(`/api/drafts/${draft.id}`, { method: 'DELETE' });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      if (editingDraftId === draft.id) {
        setEditingDraftId(null);
        setEditDraftUrl('');
      }
      await loadCatalog();
    } catch {
      setMessage('Suppression impossible.');
    } finally {
      setPending(false);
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
          <button className={`${styles.ghost} ${styles.logout}`} type="button" onClick={logout}>Déconnexion</button>
          <button
            className={styles.menuButton}
            type="button"
            aria-label="Menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
        {menuOpen && (
          <div className={styles.menu}>
            <button className={styles.ghost} type="button" onClick={logout}>Déconnexion</button>
          </div>
        )}
        <p className={`${styles.help} `}>
          {catalogWritable
            ? 'Ici tu peux publier catégories et projets (fichiers, liens release ou YouTube). Les brouillons laissés en prod apparaissent aussi ici.'
            : 'Sur la prod, laisse seulement un brouillon (nom + lien Drive, Dropbox, YouTube…). La publication se fait ensuite en local.'}
        </p>
        {message && <p className={styles.error}>{message}</p>}

        {catalogWritable && (
          <section className={styles.block}>
            <button className={styles.fold} type="button" aria-expanded={categoryOpen} onClick={() => setCategoryOpen((open) => !open)}>
              <h2>Nouvelle catégorie</h2>
              <span className={styles.foldMark} aria-hidden="true">
                <Chevron direction={categoryOpen ? 'up' : 'down'} />
              </span>
            </button>
            {categoryOpen && <form className={styles.form} style={{ marginTop: '2rem' }} onSubmit={createCategory}>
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
            </form>}
          </section>
        )}

        <section className={styles.categoryList}>
          <h2>Catégories<span>.</span></h2>
          {categories.length === 0 && <p className={styles.hint}>Aucune catégorie.</p>}
          {categories.map((category, index) => {
            const open = openIds.includes(category.id);
            return (
            <article key={category.id} className={styles.category}>
              <div className={styles.categoryBar}>
                {catalogWritable && (
                  <div className={styles.moves}>
                    <button className={styles.shift} type="button" aria-label="Monter" onClick={() => moveCategory(category, 'up')} disabled={pending || index === 0}>
                      <MoveArrow direction="up" />
                    </button>
                    <button className={styles.shift} type="button" aria-label="Descendre" onClick={() => moveCategory(category, 'down')} disabled={pending || index === categories.length - 1}>
                      <MoveArrow direction="down" />
                    </button>
                  </div>
                )}
                <button
                  className={styles.fold}
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenIds((current) => (
                    current.includes(category.id)
                      ? current.filter((id) => id !== category.id)
                      : [...current, category.id]
                  ))}
                >
                  <Image className={styles.barThumb} src={category.image} alt="" width={72} height={44} />
                  <h3>{category.title}</h3>
                  <Chevron direction={open ? 'up' : 'down'} />
                </button>
              </div>
              {open && <>
              <div className={styles.details}>
                <p className={styles.hint}>{category.cardText}</p>
                <p className={styles.summary}>{category.description}</p>
              </div>
              {catalogWritable && (
                editingId === category.id ? (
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
                )
              )}
              <div className={styles.films}>
                <h4>Projets déjà ajoutés</h4>
                {category.projects.length === 0 && <p className={styles.hint}>Aucun projet.</p>}
                {category.projects.map((film) => (
                  <div key={film.id} className={styles.film}>
                    <div>
                      <strong>{film.title}</strong>
                      <p>{film.video}</p>
                    </div>
                    {catalogWritable && (
                      <button className={styles.danger} type="button" onClick={() => removeFilm(film)} disabled={pending}>
                        Supprimer
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <section className={styles.draftBox}>
                <h4>Brouillon</h4>
                {drafts.filter((draft) => draft.categoryId === category.id).map((draft) => (
                  <div key={draft.id} className={`${styles.film} ${styles.draftFilm}`}>
                    {editingDraftId === draft.id ? (
                      <form className={styles.form} onSubmit={saveDraft}>
                        <label>
                          Nom du projet
                          <input name="title" required maxLength={120} defaultValue={draft.title} disabled={pending} />
                        </label>
                        <label>
                          Lien YouTube ou Drive (fichier ou dossier)
                          <input
                            name="folderUrl"
                            type="url"
                            required
                            placeholder="https://"
                            disabled={pending}
                            value={editDraftUrl}
                            onChange={(event) => setEditDraftUrl(event.target.value)}
                          />
                        </label>
                        <label>
                          {draft.poster ? 'Nouvelle miniature, optionnelle' : 'Miniature, optionnelle'}
                          <input name="poster" type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} />
                        </label>
                        <div className={styles.actions}>
                          <button type="submit" disabled={pending}>Enregistrer</button>
                          <button
                            className={styles.ghost}
                            type="button"
                            disabled={pending}
                            onClick={() => {
                              setEditingDraftId(null);
                              setEditDraftUrl('');
                            }}
                          >
                            Annuler
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className={styles.draftFilmRow}>
                        <div>
                          <strong>{draft.title}</strong>
                          <p>
                            <a href={draft.folderUrl} target="_blank" rel="noreferrer">Ouvrir</a>
                            {draft.poster ? (
                              <>
                                {' · '}
                                <a href={draft.poster} target="_blank" rel="noreferrer">Miniature</a>
                              </>
                            ) : null}
                          </p>
                        </div>
                        <div className={styles.actions}>
                          <button className={styles.ghost} type="button" onClick={() => startEditDraft(draft)} disabled={pending}>
                            Modifier
                          </button>
                          <button className={styles.danger} type="button" onClick={() => removeDraft(draft)} disabled={pending}>
                            Supprimer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                <form className={styles.form} style={{ marginTop: '0.5rem' }} onSubmit={createDraft}>
                  <input type="hidden" name="categoryId" value={category.id} />
                  <label>
                    Nom du projet
                    <input name="title" required maxLength={120} disabled={pending} />
                  </label>
                  <label>
                    Lien YouTube ou Drive (fichier ou dossier)
                    <input
                      name="folderUrl"
                      type="url"
                      required
                      placeholder="https://"
                      disabled={pending}
                      value={draftUrlByCategory[category.id] ?? ''}
                      onChange={(event) =>
                        setDraftUrlByCategory((current) => ({
                          ...current,
                          [category.id]: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Miniature, optionnelle
                    <input name="poster" type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} />
                  </label>
                  <button type="submit" disabled={pending}>Laisser le brouillon</button>
                </form>
              </section>
              {catalogWritable && (
                <form className={styles.filmForm} onSubmit={createFilm}>
                  <h4 style={{ marginBottom: '0.5rem' }}>Ajouter un projet</h4>
                  <input type="hidden" name="categoryId" value={category.id} />
                  <label>
                    Nom du projet
                    <input name="title" required maxLength={120} disabled={uploadingId === category.id} />
                  </label>
                  <label>
                    Fichier vidéo
                    <input name="video" type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" disabled={uploadingId === category.id} />
                  </label>
                  <label>
                    {projectUrlLabel(
                      classifyHttpsUrl(projectUrlByCategory[category.id] ?? ''),
                      Boolean((projectUrlByCategory[category.id] ?? '').trim())
                    )}
                    <input
                      name="videoUrl"
                      type="url"
                      placeholder="https://"
                      disabled={uploadingId === category.id}
                      value={projectUrlByCategory[category.id] ?? ''}
                      onChange={(event) =>
                        setProjectUrlByCategory((current) => ({
                          ...current,
                          [category.id]: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    {classifyHttpsUrl(projectUrlByCategory[category.id] ?? '') === 'youtube'
                      ? 'Miniature optionnelle (sinon miniature YouTube)'
                      : 'Miniature, optionnelle'}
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
              )}
              </>}
            </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}
