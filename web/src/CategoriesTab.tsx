import { FormEvent, useState } from 'react';
import { AdminPriorityCategory, adminPriorityCategories, createPriorityCategory, updatePriorityCategory } from './api';
import { LoadStatus, useLoad, useSave } from './admin-shared';
import { ErrorMessage, Notice } from './Message';

/** DS-010 (D-026), tab Categorii: the priority categories staff can give a ticket at the console. */
export function CategoriesTab() {
  const { state, refresh, retry } = useLoad(adminPriorityCategories);
  const rows = useSave();
  const [editing, setEditing] = useState<string | null>(null);

  if (state.kind !== 'ready') return <LoadStatus state={state} loadingText="Se încarcă categoriile…" onRetry={retry} />;

  async function save(id: string, change: Parameters<typeof updatePriorityCategory>[1]) {
    if (await rows.run(() => updatePriorityCategory(id, change))) {
      setEditing(null);
      await refresh();
    }
  }

  function edit(id: string | null) {
    rows.setError(null);
    setEditing(id);
  }

  return (
    <>
      <p className="subtitle">
        Bonurile dintr-o categorie activă sunt chemate printre cele normale, după regula de intercalare. Personalul alege categoria la
        consolă.
      </p>
      {state.data.length === 0 && <Notice text="Nu există nicio categorie. Fără categorii, la consolă se poate marca doar Urgență." />}
      {rows.error && editing === null && <ErrorMessage text={rows.error} />}
      {state.data.length > 0 && (
        <ul className="admin-list">
          {state.data.map((category) =>
            editing === category.id ? (
              <li key={category.id} className="admin-row">
                <RenameCategory
                  category={category}
                  saving={rows.saving}
                  error={rows.error}
                  onSave={(name) => save(category.id, { name })}
                  onCancel={() => edit(null)}
                />
              </li>
            ) : (
              <CategoryRow
                key={category.id}
                category={category}
                disabled={rows.saving}
                onEdit={() => edit(category.id)}
                onToggle={() => save(category.id, { active: !category.active })}
              />
            ),
          )}
        </ul>
      )}
      <AddCategory onAdded={refresh} />
    </>
  );
}

interface CategoryRowProps {
  category: AdminPriorityCategory;
  disabled: boolean;
  onEdit: () => void;
  onToggle: () => void;
}

function CategoryRow({ category, disabled, onEdit, onToggle }: CategoryRowProps) {
  return (
    <li className="admin-row">
      <div>
        <p className="row-name">{category.name}</p>
        <p className="row-detail">
          <strong>{category.active ? 'Activă' : 'Inactivă'}</strong>
        </p>
      </div>
      <div className="row-actions">
        <button className="button button-secondary" type="button" disabled={disabled} onClick={onEdit}>
          Redenumește
        </button>
        <button className="button button-secondary" type="button" disabled={disabled} onClick={onToggle}>
          {category.active ? 'Dezactivează' : 'Activează'}
        </button>
      </div>
    </li>
  );
}

interface RenameCategoryProps {
  category: AdminPriorityCategory;
  saving: boolean;
  error: string | null;
  onSave: (name: string) => void;
  onCancel: () => void;
}

function RenameCategory({ category, saving, error, onSave, onCancel }: RenameCategoryProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(String(new FormData(event.currentTarget).get('name') ?? '').trim());
  }

  return (
    <form className="row-edit" aria-label={`Redenumește ${category.name}`} onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label htmlFor={`category-${category.id}`}>Nume</label>
        <input id={`category-${category.id}`} name="name" defaultValue={category.name} />
      </div>
      {error && <ErrorMessage text={error} />}
      <div className="actions">
        <button className="button" type="submit" disabled={saving}>
          {saving ? 'Se salvează…' : 'Salvează'}
        </button>
        <button className="button button-secondary" type="button" disabled={saving} onClick={onCancel}>
          Renunță
        </button>
      </div>
    </form>
  );
}

function AddCategory({ onAdded }: { onAdded: () => Promise<void> }) {
  const adding = useSave();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const name = String(new FormData(formElement).get('name') ?? '').trim();
    if (await adding.run(() => createPriorityCategory(name))) {
      formElement.reset();
      await onAdded();
    }
  }

  return (
    <form className="add-form" onSubmit={handleSubmit} noValidate aria-busy={adding.saving}>
      <h2>Adaugă o categorie</h2>
      {adding.error && <ErrorMessage text={adding.error} />}
      <div className="field">
        <label htmlFor="new-category-name">Nume</label>
        <input id="new-category-name" name="name" />
      </div>
      <button className="button" type="submit" disabled={adding.saving}>
        {adding.saving ? 'Se adaugă…' : 'Adaugă categoria'}
      </button>
    </form>
  );
}
