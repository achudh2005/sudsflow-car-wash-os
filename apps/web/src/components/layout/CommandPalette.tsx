import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal, Input } from '../carwash/ui';
import { useAuthStore } from '../../stores/useAuthStore';
import { useThemeStore } from '../../stores/useThemeStore';

interface CommandItem {
  label: string;
  section: string;
  action: () => void;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { setMode, outdoorMode, setOutdoorMode } = useThemeStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const commands: CommandItem[] = [
    { label: 'Public Website (Home)', section: 'Public', action: () => navigate('/') },
    { label: 'About SudsFlow & Achudh Shaji', section: 'Public', action: () => navigate('/about') },
    { label: 'Car Wash Design System (/design)', section: 'Design', action: () => navigate('/design') },
    ...(user?.roleSlug === 'owner' || user?.roleSlug === 'manager'
      ? [
          { label: 'Owner Dashboard', section: 'Owner', action: () => navigate('/owner') },
          { label: 'Employees & Permissions', section: 'Owner', action: () => navigate('/owner/employees') },
          { label: 'Audit Logs (Immutable)', section: 'Owner', action: () => navigate('/owner/audit') },
          { label: 'Business Settings & 2FA', section: 'Owner', action: () => navigate('/owner/settings') },
        ]
      : []),
    ...(user
      ? [{ label: 'Staff Mobile Dashboard', section: 'Staff', action: () => navigate('/staff') }]
      : [{ label: 'Studio Login', section: 'Auth', action: () => navigate('/login') }]),
    { label: 'Switch to Light Theme', section: 'Theme', action: () => { setOutdoorMode(false); setMode('light'); } },
    { label: 'Switch to Dark Studio Theme', section: 'Theme', action: () => { setOutdoorMode(false); setMode('dark'); } },
    { label: `Toggle Outdoor Mode (${outdoorMode ? 'On' : 'Off'})`, section: 'Theme', action: () => setOutdoorMode(!outdoorMode) },
  ];

  const filtered = commands.filter((c) =>
    c.label.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Quick Command (Ctrl/Cmd + K)">
      <div className="space-y-4">
        <Input
          placeholder="Type a page or action..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <div className="max-h-72 overflow-y-auto divide-y divide-[var(--sf-border)]">
          {filtered.map((cmd) => (
            <button
              key={cmd.label}
              type="button"
              onClick={() => {
                cmd.action();
                setOpen(false);
                setQuery('');
              }}
              className="w-full text-left px-3 py-3 hover:bg-[var(--sf-aqua-glow)]/40 rounded-xl flex items-center justify-between transition cursor-pointer"
            >
              <span className="text-sm font-medium">{cmd.label}</span>
              <span className="text-xs text-[var(--sf-text-muted)]">{cmd.section}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="text-sm text-[var(--sf-text-muted)] py-6 text-center">
              No matching commands.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
