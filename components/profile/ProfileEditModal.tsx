"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { apiRequest } from "@/lib/client/api";
import { roleLabel } from "@/lib/domain/user";
import type { SessionUser } from "@/lib/types";

interface ProfileEditModalProps {
  open: boolean;
  user: SessionUser;
  onClose: () => void;
  onSaved: () => void;
}

export function ProfileEditModal({
  open,
  user,
  onClose,
  onSaved,
}: ProfileEditModalProps) {
  const { toast } = useToast();
  const [firstName, setFirstName] = useState(user.first_name);
  const [lastName, setLastName] = useState(user.last_name);
  const [groupName, setGroupName] = useState(user.group_name ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFirstName(user.first_name);
    setLastName(user.last_name);
    setGroupName(user.group_name ?? "");
    setError(null);
  }, [open, user]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const first = firstName.trim();
    const last = lastName.trim();
    const group = groupName.trim();
    if (!first || !last) {
      setError("Укажите имя и фамилию.");
      return;
    }
    if (user.role === "student" && !group) {
      setError("Для студента укажите группу.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload =
        user.role === "admin"
          ? { first_name: first, last_name: last }
          : {
              first_name: first,
              last_name: last,
              role: user.role,
              group_name: user.role === "student" ? group : null,
            };
      await apiRequest<SessionUser>("/api/users/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      toast({ title: "Профиль обновлён", tone: "success" });
      onSaved();
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Не удалось сохранить профиль.",
      );
    } finally {
      setSaving(false);
    }
  };

  const roleIsFixed = user.role === "admin" || user.role === "teacher";
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      labelledBy="profile-edit-title"
      className="max-w-[480px]"
    >
      <form onSubmit={(event) => void submit(event)} className="p-5 sm:p-6">
        <p className="eyebrow">
          <Icon name="edit" size={13} />
          Профиль
        </p>
        <h2
          id="profile-edit-title"
          className="mt-1.5 font-display text-[26px] font-bold leading-tight text-ink"
        >
          Редактировать профиль
        </h2>
        <p className="mt-2 text-[12px] leading-5 text-muted">
          Роль: {roleLabel(user.role)}.{" "}
          {roleIsFixed
            ? "Она не меняется в профиле."
            : "Роль выбирается при первом входе."}
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-edit-first" className="field-label">
              Имя
            </label>
            <input
              id="profile-edit-first"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              maxLength={80}
              autoComplete="given-name"
              className="field-input"
              required
            />
          </div>
          <div>
            <label htmlFor="profile-edit-last" className="field-label">
              Фамилия
            </label>
            <input
              id="profile-edit-last"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              maxLength={80}
              autoComplete="family-name"
              className="field-input"
              required
            />
          </div>
          {user.role === "student" && (
            <div className="sm:col-span-2">
              <label htmlFor="profile-edit-group" className="field-label">
                Группа
              </label>
              <input
                id="profile-edit-group"
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                maxLength={40}
                autoComplete="off"
                placeholder="Например, ИС-21"
                className="field-input"
                required
              />
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red/25 bg-red-soft px-3 py-2.5 text-[12px] leading-5 text-red"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn-outline"
          >
            Отмена
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? <Spinner size={16} /> : <Icon name="check" size={16} />}
            Сохранить
          </button>
        </div>
      </form>
    </Modal>
  );
}
