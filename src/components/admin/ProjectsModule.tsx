import { useEffect, useState, type FormEvent } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { DbProject } from '../../types/marassi';
import { ConfirmModal, MediaPickerModal, type AuthFetchFn } from './AdminUi';

interface ProjectsModuleProps {
  authFetch: AuthFetchFn;
  canEdit: boolean;
  openCreateTrigger?: number;
  onDataChanged: () => Promise<void>;
}

function parseGallery(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function emptyProjectForm(): Partial<DbProject> {
  return {
    title: '',
    titleAr: '',
    clientName: '',
    location: '',
    locationAr: '',
    areaSqm: 0,
    bricksSupplied: '',
    completionDate: String(new Date().getFullYear()),
    coverImageUrl: '/images/interlock-pavers.jpg',
    galleryImages: '[]',
    description: '',
    descriptionAr: '',
    isPublished: true,
    sortOrder: 10,
  };
}

export function ProjectsModule({
  authFetch,
  canEdit,
  openCreateTrigger = 0,
  onDataChanged,
}: ProjectsModuleProps) {
  const [projects, setProjects] = useState<DbProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<DbProject> | null>(null);
  const [gallery, setGallery] = useState<string[]>([]);
  const [mediaTarget, setMediaTarget] = useState<'cover' | 'gallery' | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DbProject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProjects = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/projects');
      if (res.ok) {
        setProjects(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects().catch(() => {});
  }, []);

  useEffect(() => {
    if (openCreateTrigger > 0 && canEdit) {
      const form = emptyProjectForm();
      setEditing(form);
      setGallery([]);
    }
  }, [openCreateTrigger, canEdit]);

  const startEdit = (pr: DbProject) => {
    setErrorMsg('');
    setEditing(pr);
    setGallery(parseGallery(pr.galleryImages));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title?.trim()) {
      setErrorMsg('Project title (English) is required.');
      return;
    }
    setErrorMsg('');
    setSaving(true);
    try {
      const payload = {
        title: editing.title.trim(),
        titleAr: (editing.titleAr || editing.title).trim(),
        clientName: (editing.clientName || 'Commercial Client').trim(),
        location: (editing.location || 'Egypt').trim(),
        locationAr: (editing.locationAr || editing.location || 'مصر').trim(),
        areaSqm: Number(editing.areaSqm) || 0,
        bricksSupplied: (editing.bricksSupplied || '').trim(),
        completionDate: (editing.completionDate || String(new Date().getFullYear())).trim(),
        coverImageUrl: editing.coverImageUrl || '/images/interlock-pavers.jpg',
        galleryImages: JSON.stringify(gallery),
        description: (editing.description || '').trim(),
        descriptionAr: (editing.descriptionAr || '').trim(),
        isPublished: editing.isPublished !== false,
        sortOrder: Number(editing.sortOrder) || 0,
      };

      const res = await authFetch(
        editing.id ? `/api/admin/projects/${editing.id}` : '/api/admin/projects',
        {
          method: editing.id ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to save project.');
      }
      setEditing(null);
      await loadProjects();
      await onDataChanged();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (pr: DbProject) => {
    const res = await authFetch(`/api/admin/projects/${pr.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isPublished: !pr.isPublished }),
    });
    if (res.ok) {
      await loadProjects();
      await onDataChanged();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await authFetch(`/api/admin/projects/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setDeleteTarget(null);
        await loadProjects();
        await onDataChanged();
      }
    } finally {
      setDeleting(false);
    }
  };

  const filtered = projects.filter((pr) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      pr.title.toLowerCase().includes(q) ||
      pr.titleAr.toLowerCase().includes(q) ||
      pr.location.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Projects</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Showcase delivered supply projects with cover imagery, multi-image galleries, and display ordering.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setEditing(emptyProjectForm());
              setGallery([]);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0F2942] hover:bg-[#163A5C] text-white rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#C59B27]" />
            <span>Add Project</span>
          </button>
        )}
      </div>

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex items-center justify-between gap-4">
        <div className="text-xs text-slate-500">
          Total projects: <strong className="text-slate-900">{projects.length}</strong> (
          {projects.filter((p) => p.isPublished).length} published)
        </div>
        <div className="relative min-w-[230px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-[#0F2942]"
          />
        </div>
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
          Loading projects...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-1">
          <div className="text-sm font-medium text-slate-700">No projects found</div>
          <p className="text-xs text-slate-500">
            Add your completed construction supply projects to showcase them on the public site.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((pr) => {
            const extraCount = parseGallery(pr.galleryImages).length;
            return (
              <div
                key={pr.id}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-2xs flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[16/9] bg-slate-100 relative overflow-hidden">
                    <img
                      src={pr.coverImageUrl || '/images/interlock-pavers.jpg'}
                      alt={pr.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-medium tabular-nums">
                        Order #{pr.sortOrder}
                      </span>
                      {extraCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-medium">
                          +{extraCount} gallery
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>{pr.location}</span>
                      <span className="tabular-nums">{pr.completionDate}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{pr.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {pr.description}
                    </p>
                    <div className="text-[11px] font-medium text-[#0F2942] pt-1">
                      {pr.bricksSupplied}
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => handleTogglePublish(pr)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer disabled:cursor-default ${
                      pr.isPublished
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {pr.isPublished ? (
                      <>
                        <Eye className="w-3 h-3" />
                        <span>Published</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" />
                        <span>Draft</span>
                      </>
                    )}
                  </button>

                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(pr)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-200/60 rounded cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(pr)}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Drawer Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F2942]">
                {editing.id ? `Edit Project: ${editing.title}` : 'Add New Project'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-md">
                  {errorMsg}
                </div>
              )}

              {/* Cover Image */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-4">
                <img
                  src={editing.coverImageUrl || '/images/interlock-pavers.jpg'}
                  alt="Cover"
                  className="w-24 h-16 rounded object-cover border border-slate-200 bg-white"
                />
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-slate-700">Cover Image</div>
                  <button
                    type="button"
                    onClick={() => setMediaTarget('cover')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:border-[#0F2942] rounded-md cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#0F2942]" />
                    <span>Choose / Upload Cover</span>
                  </button>
                </div>
              </div>

              {/* Gallery Multi-Image */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Gallery Images ({gallery.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => setMediaTarget('gallery')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2942] hover:text-[#C59B27] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Gallery Image</span>
                  </button>
                </div>
                {gallery.length > 0 ? (
                  <div className="grid grid-cols-4 gap-2.5">
                    {gallery.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative aspect-[4/3] rounded border border-slate-200 overflow-hidden group"
                      >
                        <img src={url} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setGallery((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center opacity-90 hover:opacity-100 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 border border-dashed border-slate-300 rounded-md text-center text-[11px] text-slate-400">
                    Optional: attach additional site photos to the project gallery.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Project Title (EN) *
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.title || ''}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Project Title (AR)
                  </label>
                  <input
                    dir="rtl"
                    type="text"
                    value={editing.titleAr || ''}
                    onChange={(e) => setEditing({ ...editing, titleAr: e.target.value })}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Location (EN)
                  </label>
                  <input
                    type="text"
                    value={editing.location || ''}
                    onChange={(e) => setEditing({ ...editing, location: e.target.value })}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Location (AR)
                  </label>
                  <input
                    dir="rtl"
                    type="text"
                    value={editing.locationAr || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, locationAr: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Client / Developer
                  </label>
                  <input
                    type="text"
                    value={editing.clientName || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, clientName: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Completion Date / Year
                  </label>
                  <input
                    type="text"
                    value={editing.completionDate || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, completionDate: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Area Supplied (m²)
                  </label>
                  <input
                    type="number"
                    value={editing.areaSqm ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, areaSqm: Number(e.target.value) })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Supplied Volume Badge
                  </label>
                  <input
                    type="text"
                    value={editing.bricksSupplied || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, bricksSupplied: e.target.value })
                    }
                    placeholder="e.g. 42,000 m² Interlock & Kerbs"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={editing.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditing({ ...editing, sortOrder: Number(e.target.value) })
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editing.isPublished !== false}
                      onChange={(e) =>
                        setEditing({ ...editing, isPublished: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    <span className="text-xs font-medium text-slate-700">
                      Publish on public website
                    </span>
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Description (EN)
                </label>
                <textarea
                  rows={2}
                  value={editing.description || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, description: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Description (AR)
                </label>
                <textarea
                  dir="rtl"
                  rows={2}
                  value={editing.descriptionAr || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, descriptionAr: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs outline-none focus:border-[#0F2942]"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#163A5C] rounded-md disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MediaPickerModal
        open={mediaTarget !== null}
        defaultFolder="Projects"
        authFetch={authFetch}
        onSelect={(url) => {
          if (mediaTarget === 'cover') {
            setEditing((prev) => (prev ? { ...prev, coverImageUrl: url } : prev));
          } else if (mediaTarget === 'gallery') {
            setGallery((prev) => (prev.includes(url) ? prev : [...prev, url]));
          }
          setMediaTarget(null);
        }}
        onClose={() => setMediaTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Project"
        message={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete Project"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
